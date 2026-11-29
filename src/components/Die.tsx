import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CoefficientCombineRule, ConvexHullCollider, RigidBody, type RapierRigidBody } from '@react-three/rapier';
import type { DieSpec } from '../types/dice';
import { getDie, labelTexture, randomQuaternion, readValue } from '../utils/geometry';
import { bodyColor, type Theme } from '../utils/themes';
import { useTheme } from '../utils/themeStore';
import { faceTexture } from '../utils/faceTexture';
import { sound } from '../audio/engine';
import { shakeBus, type ShakePush } from '../hooks/useShake';
import { dieMaterial, pushHeld, type Combine } from '../utils/shakeGesture';
import { contactImpact } from '../utils/sound';
import { CEILING, rescue } from '../utils/framing';
import { isMoving, shouldReread, shouldReroll } from '../utils/rest';

const FALLBACK_MS = 10000; // read anyway if the body never comes to rest
// ponytail: rest detection knob. Rapier's own sleep waits ~2s of stillness, which felt laggy,
// so we read the face as soon as the die is visibly still for REST_S (speeds in utils/rest).
const REST_S = 0.15;

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const spin = () => [rand(-15, 15), rand(-15, 15), rand(-15, 15)] as [number, number, number];
// ponytail: holding area knobs (world units) — the throw already starts from this strip
export const HOLD_DEPTH = 2.2; // strip along the bottom edge
export const HOLD_SPREAD = 1 / 3; // half-width as a share of the table width
export const HOLD_LID = 2.4; // invisible lid over the table: held dice stay low, away from the camera
const RULE: Record<Combine, CoefficientCombineRule> = {
  average: CoefficientCombineRule.Average,
  min: CoefficientCombineRule.Min,
  max: CoefficientCombineRule.Max,
};

// ponytail: finish look knobs (reflection strength is ENV_INTENSITY in DiceScene)
const STANDARD = {
  gloss: { roughness: 0.2, metalness: 0.05 },
  metal: { roughness: 0.3, metalness: 1 },
  glass: { roughness: 0.1, metalness: 0, transparent: true, opacity: 0.8 },
};

// keyed by finish and map presence: switching either builds a fresh material (the shader and
// `transparent` need one), the mesh stays. A texture already carries the body color.
function BodyMaterial({ theme, color }: { theme: Theme; color: string }) {
  const { finish } = theme;
  const map = faceTexture(theme, color);
  const key = `${finish}${map ? '-map' : ''}`;
  const look = map ? { color: '#ffffff', map } : { color };
  if (finish === 'toon') return <meshToonMaterial key={key} {...look} />;
  return <meshStandardMaterial key={key} {...look} {...STANDARD[finish]} />;
}

/** `hold`: pushed by the shake, never read. `thrown`: falls with its inertia (button roll: flies to the top) and is read. */
export type Phase = 'hold' | 'thrown';

type Props = { spec: DieSpec; index: number; count: number; phase: Phase; arena: { w: number; h: number }; open: boolean; onSettle: (dieId: string, value: number) => void; onUnsettle: (dieId: string) => void };

export function Die({ spec, index, count, phase, arena, open, onSettle, onUnsettle }: Props) {
  const def = useMemo(() => getDie(spec.sides, spec.role), [spec.sides, spec.role]);
  const theme = useTheme(); // looks only: never part of a key, so no die or body remounts
  const body = useRef<RapierRigidBody>(null);
  const done = useRef(false);
  const rerolls = useRef(0);
  const timedOut = useRef(false);

  // Starts in the bottom strip (near the thumb); a button roll is thrown toward the top, a shake holds it there
  const [start] = useState(() => ({
    position: [
      rand(-arena.w * HOLD_SPREAD, arena.w * HOLD_SPREAD),
      phase === 'thrown' ? 1.5 + (index % 6) * 0.6 : 0.8 + (index % 2) * 0.8,
      arena.h / 2 - HOLD_DEPTH / 2,
    ] as [number, number, number],
    // uniform, or a die dropped with almost no push favours some faces (SHA-06.7)
    quaternion: randomQuaternion(Math.random),
    linearVelocity: (phase === 'thrown' ? [rand(-3, 3), rand(0, 2), -rand(6, 12)] : [0, 0, 0]) as [number, number, number],
    angularVelocity: phase === 'thrown' ? spin() : ([rand(-3, 3), rand(-3, 3), rand(-3, 3)] as [number, number, number]),
  }));
  const thrown = phase === 'thrown';
  const material = dieMaterial(phase); // bouncy while held, normal once thrown (SHA-05.6)

  const lastKick = useRef(0);
  // Held: each rattle step pushes the die along the shake, harder for a harder shake (SHA-02.1, SHA-05)
  useEffect(() => {
    if (thrown) return;
    const push = (e: Event) => {
      const now = performance.now();
      if (body.current && pushHeld(body.current, (e as CustomEvent<ShakePush>).detail, Math.random, now - lastKick.current)) {
        lastKick.current = now;
      }
    };
    shakeBus.addEventListener('push', push);
    return () => shakeBus.removeEventListener('push', push);
  }, [thrown]);

  // Safety net: with many dice packed together, some get through the walls, the floor or the held lid
  useFrame(() => {
    const b = body.current;
    // a read die at rest is left alone: turning the phone shrinks the table, and moving it could change its face
    if (!b || done.current) return;
    const back = rescue(b.translation(), arena, thrown ? CEILING : HOLD_LID);
    if (!back) return;
    b.setTranslation(back, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
  });

  const settle = (force = false) => {
    const b = body.current;
    if (!b || done.current) return;
    const { value, tilt } = readValue(def, b.rotation());
    if (!force && shouldReroll(tilt, rerolls.current, open)) {
      rerolls.current++;
      b.setLinvel({ x: rand(-2, 2), y: 5, z: rand(-2, 2) }, true);
      b.setAngvel({ x: rand(-10, 10), y: rand(-10, 10), z: rand(-10, 10) }, true);
      return;
    }
    done.current = true;
    onSettle(spec.id, value);
  };

  const still = useRef(0);
  // Collision events arrive after the bounce has already slowed the die, so keep last frame's speed.
  const lastSpeed = useRef(0);
  useFrame((_, dt) => {
    const b = body.current;
    if (!b) return;
    const v = b.linvel();
    lastSpeed.current = Math.hypot(v.x, v.y, v.z);
    if (!thrown) return; // held dice are never read
    const w = b.angvel();
    const moving = isMoving(lastSpeed.current, Math.hypot(w.x, w.y, w.z));
    if (done.current) {
      if (shouldReread({ open, timedOut: timedOut.current, moving })) {
        done.current = false;
        still.current = 0;
        onUnsettle(spec.id);
      }
      return;
    }
    if (!moving) {
      still.current += dt;
      if (still.current >= REST_S) {
        still.current = 0;
        settle(); // report, or throw a cocked die again (once) and start the counter over
      }
    } else still.current = 0;
  });

  const settleRef = useRef(settle);
  useEffect(() => {
    settleRef.current = settle;
  });
  useEffect(() => {
    if (!thrown) return;
    const t = setTimeout(() => {
      timedOut.current = true; // read dice too: from here on no value is taken back
      settleRef.current(true);
    }, FALLBACK_MS);
    return () => clearTimeout(t);
  }, [thrown]);

  return (
    <RigidBody
      // Initial velocity once per created body. Never as props: the library re-applies every mutable prop
      // (and the mesh pose) when any of them changes, which would stop a released die (SHA-06.2).
      ref={(b: RapierRigidBody) => {
        body.current = b;
        const [x, y, z] = start.linearVelocity;
        const [ax, ay, az] = start.angularVelocity;
        b.setLinvel({ x, y, z }, true);
        b.setAngvel({ x: ax, y: ay, z: az }, true);
      }}
      colliders={false}
      position={start.position}
      // safe as a prop, like position: a stable array R3F never re-applies; the library copies the object's
      // pose to the body on mount (overriding a setRotation in the ref) and its `quaternion` setter is a no-op
      quaternion={start.quaternion}
      ccd // fast pushed dice, many in one box: without it some get through the walls or the lid (constant: never re-applied)
      onSleep={() => thrown && settle()}
      linearDamping={material.damping}
      onCollisionEnter={({ other }) => {
        const self = body.current;
        if (!self) return;
        const o = other.rigidBody;
        const v = o?.linvel();
        const speed = contactImpact(
          { handle: self.handle, speed: lastSpeed.current },
          o && v && o.isDynamic() ? { handle: o.handle, speed: Math.hypot(v.x, v.y, v.z) } : null,
        );
        if (speed !== null) sound.impact(speed, performance.now(), spec.sides, count);
      }}
    >
      <ConvexHullCollider
        args={[def.hull]}
        restitution={material.restitution}
        friction={material.friction}
        restitutionCombineRule={RULE[material.restitutionRule]}
        frictionCombineRule={RULE[material.frictionRule]}
      />
      <mesh geometry={def.geometry} castShadow>
        <BodyMaterial theme={theme} color={bodyColor(theme, spec.sides, spec.role)} />
      </mesh>
      <lineSegments geometry={def.edges}>
        <lineBasicMaterial color={theme.edge} />
      </lineSegments>
      {/* renderOrder: numbers draw after a transparent (glass) body */}
      <mesh geometry={def.labelGeometry} renderOrder={1}>
        <meshBasicMaterial map={labelTexture(def.atlas, theme)} transparent depthWrite={false} />
      </mesh>
    </RigidBody>
  );
}
