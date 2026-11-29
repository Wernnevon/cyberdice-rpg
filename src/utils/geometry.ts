import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DieSpec } from '../types/dice';
import type { Theme } from './themes.ts';

type Sides = DieSpec['sides'];
type Role = DieSpec['role'];

export type Label = { position: THREE.Vector3; quaternion: THREE.Quaternion; text: string; size: number };

/** Every different number of a die, laid out as a grid in one texture. */
export type Atlas = { texts: string[]; cols: number; rows: number };

export type DieDef = {
  geometry: THREE.BufferGeometry;
  hull: Float32Array; // collider points
  edges: THREE.EdgesGeometry; // black ink outline
  /** Directions read against world up: face normals, or vertex dirs for d4. */
  readouts: { dir: THREE.Vector3; value: number }[];
  labels: Label[];
  /** All the labels as one geometry, so a die's numbers cost a single draw call. */
  labelGeometry: THREE.BufferGeometry;
  atlas: Atlas;
};

const SIZE = 0.7;
// ponytail: number size per die on the 3D faces (1 = original). d4 (3 numbers per face) and
// d10/d100 (narrow kite faces) need more than the rest to stay readable on a phone.
const LABEL_SCALE: Record<Sides, number> = { 4: 1.25, 6: 0.7, 8: 0.7, 10: 1.25, 12: 0.7, 20: 0.7 };

function d10Geometry(r: number) {
  // Pentagonal trapezohedron; apex height h keeps kites planar: h = a(1+cos36)/(1-cos36)
  const a = 0.1 * r;
  const c = Math.cos(Math.PI / 5);
  const h = (a * (1 + c)) / (1 - c);
  const ring = Array.from({ length: 10 }, (_, i) => {
    const t = (i * Math.PI) / 5;
    return new THREE.Vector3(r * Math.cos(t), i % 2 ? -a : a, r * Math.sin(t));
  });
  const top = new THREE.Vector3(0, h, 0);
  const bot = new THREE.Vector3(0, -h, 0);
  const tris: THREE.Vector3[] = [];
  const R = (i: number) => ring[i % 10];
  for (let k = 0; k < 5; k++) {
    const i = 2 * k;
    tris.push(top, R(i), R(i + 1), top, R(i + 1), R(i + 2));
    tris.push(bot, R(i + 1), R(i + 2), bot, R(i + 2), R(i + 3));
  }
  // fix winding so every triangle faces outward (shape is convex around origin)
  for (let i = 0; i < tris.length; i += 3) {
    const [p, q, s] = tris.slice(i, i + 3);
    const n = new THREE.Vector3().subVectors(q, p).cross(new THREE.Vector3().subVectors(s, p));
    if (n.dot(p.clone().add(q).add(s)) < 0) [tris[i + 1], tris[i + 2]] = [s, q];
  }
  const g = new THREE.BufferGeometry().setFromPoints(tris);
  g.computeVertexNormals();
  return g;
}

function baseGeometry(sides: Sides): THREE.BufferGeometry {
  switch (sides) {
    case 4: return new THREE.TetrahedronGeometry(SIZE * 1.2);
    case 6: return new THREE.BoxGeometry(SIZE * 1.15, SIZE * 1.15, SIZE * 1.15);
    case 8: return new THREE.OctahedronGeometry(SIZE);
    case 10: return d10Geometry(SIZE);
    case 12: return new THREE.DodecahedronGeometry(SIZE * 0.95);
    case 20: return new THREE.IcosahedronGeometry(SIZE);
  }
}

/** Group triangles into planar faces by normal. */
function faces(g: THREE.BufferGeometry) {
  const pos = g.getAttribute('position');
  const list: { normal: THREE.Vector3; verts: THREE.Vector3[]; indices: number[] }[] = [];
  const v = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < pos.count; i += 3) {
    v.forEach((p, j) => p.fromBufferAttribute(pos, i + j));
    const n = new THREE.Vector3().subVectors(v[1], v[0]).cross(new THREE.Vector3().subVectors(v[2], v[0])).normalize();
    let f = list.find((g) => g.normal.dot(n) > 0.999);
    if (!f) list.push((f = { normal: n, verts: [], indices: [] }));
    f.indices.push(i, i + 1, i + 2);
    for (const p of v) if (!f.verts.some((q) => q.distanceTo(p) < 1e-4)) f.verts.push(p.clone());
  }
  return list.map((f) => ({
    ...f,
    center: f.verts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(f.verts.length),
  }));
}

/** Planar UVs, one face at a time: face center at (0.5, 0.5), farthest corner half a texture away. */
function faceUvs(g: THREE.BufferGeometry, list: ReturnType<typeof faces>) {
  const pos = g.getAttribute('position');
  const uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  const p = new THREE.Vector3();
  for (const f of list) {
    const y = f.verts[0].clone().sub(f.center).projectOnPlane(f.normal).normalize();
    const x = new THREE.Vector3().crossVectors(y, f.normal);
    // the margin keeps float rounding inside 0..1
    const span = 2.001 * Math.max(...f.verts.map((v) => v.distanceTo(f.center)));
    for (const i of f.indices) {
      p.fromBufferAttribute(pos, i).sub(f.center);
      uv.setXY(i, 0.5 + p.dot(x) / span, 0.5 + p.dot(y) / span);
    }
  }
  return uv;
}

/** Values 1..n, opposite faces summing to n+1 when the die has opposite faces. */
function assignValues(normals: THREE.Vector3[]) {
  const values: number[] = [];
  let next = 1;
  normals.forEach((n, i) => {
    if (values[i]) return;
    values[i] = next;
    const j = normals.findIndex((m, k) => !values[k] && m.dot(n) < -0.999);
    if (j >= 0) values[j] = normals.length + 1 - next;
    next++;
  });
  return values;
}

function orient(position: THREE.Vector3, normal: THREE.Vector3, toward: THREE.Vector3) {
  const z = normal.clone().normalize();
  const y = toward.clone().sub(position).projectOnPlane(z).normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return { position: position.clone().addScaledVector(z, 0.002), quaternion: q };
}

function fmt(value: number, sides: Sides, role: Role) {
  if (sides === 10) {
    const d = value % 10;
    return role === 'tens' ? `${d}0` : String(d);
  }
  return sides >= 6 && (value === 6 || value === 9) ? `${value}.` : String(value);
}

function labelAtlas(labels: Label[]): Atlas {
  const texts = [...new Set(labels.map((l) => l.text))];
  const cols = Math.ceil(Math.sqrt(texts.length));
  return { texts, cols, rows: Math.ceil(texts.length / cols) };
}

// Each text gets a CELL square with PAD transparent pixels around it: a shrunk (mipmapped) or tilted
// texture reads past the square's edge, and must find nothing there instead of a neighbor's number.
const CELL = 128;
const PAD = 16;
const SLOT = CELL + 2 * PAD;

export const atlasSize = ({ cols, rows }: Atlas) => ({ width: cols * SLOT, height: rows * SLOT });
/** Top-left pixel of the square of the `index`th text. */
const cellOrigin = (index: number, { cols }: Atlas) => ({ x: (index % cols) * SLOT + PAD, y: Math.floor(index / cols) * SLOT + PAD });

/** One quad per label, in label order, each with the uvs of its text's square. */
function mergeLabels(labels: Label[], atlas: Atlas) {
  const { width, height } = atlasSize(atlas);
  const quads = labels.map((l) => {
    const quad = new THREE.PlaneGeometry(l.size, l.size);
    quad.applyMatrix4(new THREE.Matrix4().compose(l.position, l.quaternion, new THREE.Vector3(1, 1, 1)));
    const { x, y } = cellOrigin(atlas.texts.indexOf(l.text), atlas);
    const uv = quad.getAttribute('uv');
    // canvas row 0 is the top of the texture, where v = 1
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * CELL) / width, 1 - (y + (1 - uv.getY(i)) * CELL) / height);
    return quad;
  });
  const merged = mergeGeometries(quads);
  quads.forEach((q) => q.dispose());
  return merged;
}

const cache = new Map<string, DieDef>();

export function getDie(sides: Sides, role?: Role): DieDef {
  const key = `${sides}${role ?? ''}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const base = baseGeometry(sides);
  const geometry = base.index ? base.toNonIndexed() : base;
  geometry.computeVertexNormals();
  const fs = faces(geometry);
  geometry.setAttribute('uv', faceUvs(geometry, fs));
  const labels: Label[] = [];
  let readouts: DieDef['readouts'];

  if (sides === 4) {
    // d4 reads the vertex pointing up; each face shows the number of its three corners
    const verts = fs.flatMap((f) => f.verts).filter((p, i, all) => all.findIndex((q) => q.distanceTo(p) < 1e-4) === i);
    readouts = verts.map((p, i) => ({ dir: p.clone().normalize(), value: i + 1 }));
    for (const f of fs) {
      for (const p of f.verts) {
        const value = verts.findIndex((q) => q.distanceTo(p) < 1e-4) + 1;
        const at = f.center.clone().lerp(p, 0.5);
        labels.push({ ...orient(at, f.normal, p), text: String(value), size: SIZE * 0.45 * LABEL_SCALE[4] });
      }
    }
  } else {
    const values = assignValues(fs.map((f) => f.normal));
    readouts = fs.map((f, i) => ({ dir: f.normal, value: values[i] }));
    fs.forEach((f, i) => {
      const inradius = Math.min(...f.verts.map((p) => p.distanceTo(f.center)));
      // d10 kites: shift label toward the wide end and point text at the apex
      const far = f.verts.reduce((a, b) => (b.distanceTo(f.center) > a.distanceTo(f.center) ? b : a));
      const at = sides === 10 ? f.center.clone().lerp(far, -0.15) : f.center;
      labels.push({ ...orient(at, f.normal, sides === 10 ? far : f.verts[0]), text: fmt(values[i], sides, role), size: inradius * (sides === 10 ? 1.1 : 1.3) * LABEL_SCALE[sides] });
    });
  }

  const atlas = labelAtlas(labels);
  const def: DieDef = {
    geometry,
    hull: geometry.getAttribute('position').array as Float32Array,
    edges: new THREE.EdgesGeometry(geometry, 20),
    readouts,
    labels,
    labelGeometry: mergeLabels(labels, atlas),
    atlas,
  };
  cache.set(key, def);
  return def;
}

/** Uniformly random orientation as [x, y, z, w] (Shoemake). Random Euler angles would be biased. */
export function randomQuaternion(random: () => number): [number, number, number, number] {
  const u = random();
  const a = 2 * Math.PI * random();
  const b = 2 * Math.PI * random();
  const r = Math.sqrt(1 - u);
  const s = Math.sqrt(u);
  return [r * Math.sin(a), r * Math.cos(a), s * Math.sin(b), s * Math.cos(b)];
}

const UP = new THREE.Vector3(0, 1, 0);

/** Which value faces up for a body rotation; `tilt` is cos(angle) to vertical (1 = flat). */
export function readValue(def: DieDef, rotation: THREE.QuaternionLike) {
  const q = new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w);
  let best = { value: 0, tilt: -Infinity };
  for (const r of def.readouts) {
    const tilt = r.dir.clone().applyQuaternion(q).dot(UP);
    if (tilt > best.tilt) best = { value: r.value, tilt };
  }
  return best;
}

type LabelEntry = { tex: THREE.CanvasTexture; atlas: Atlas; theme: Theme };
const textures = new Map<string, LabelEntry>();
const requestedFonts = new Set<string>();

export function drawAtlas(c: HTMLCanvasElement, atlas: Atlas, theme: Theme) {
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  atlas.texts.forEach((text, i) => {
    ctx.save();
    const { x, y } = cellOrigin(i, atlas);
    ctx.translate(x, y);
    // a wide glyph must not spill into the margin
    ctx.beginPath();
    ctx.rect(0, 0, CELL, CELL);
    ctx.clip();
    ctx.font = `${text.length > 2 ? 54 : 76}px '${theme.font}', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = theme.label.outline;
    ctx.strokeText(text, 64, 66);
    ctx.fillStyle = theme.label.fill;
    ctx.fillText(text, 64, 66);
    // thickens thin serif glyphs: some bundled fonts, like Cinzel, only come in 400
    ctx.lineWidth = 3;
    ctx.strokeStyle = theme.label.fill;
    ctx.strokeText(text, 64, 66);
    ctx.restore();
  });
}

// Canvas text doesn't wait for web fonts: redraw the labels using a font once it arrives.
function requestFont(font: string) {
  if (requestedFonts.has(font)) return;
  requestedFonts.add(font);
  document.fonts?.load(`76px '${font}'`).then(
    () => {
      for (const { tex, atlas, theme } of textures.values()) {
        if (theme.font !== font) continue;
        drawAtlas(tex.image as HTMLCanvasElement, atlas, theme);
        tex.needsUpdate = true;
      }
    },
    () => requestedFonts.delete(font), // failed load: ask again with the next new label
  );
}

export function labelTexture(atlas: Atlas, theme: Theme) {
  const key = `${theme.id}:${atlas.texts.join()}`;
  let entry = textures.get(key);
  if (!entry) {
    const c = document.createElement('canvas');
    Object.assign(c, atlasSize(atlas));
    drawAtlas(c, atlas, theme);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; // without it dark fills render lifted
    tex.anisotropy = 4;
    textures.set(key, (entry = { tex, atlas, theme }));
    requestFont(theme.font);
  }
  return entry.tex;
}
