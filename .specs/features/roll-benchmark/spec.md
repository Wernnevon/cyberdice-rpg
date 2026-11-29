# Roll Benchmark Specification

**Approved**: 2026-11-27 - user: "Aprovo a spec"

## Problem Statement

Não se sabe como a rolagem se comporta com muitos dados em um celular fraco. Antes de corrigir gargalos, é preciso uma medição repetível, que sirva de linha de base e permita comparar antes e depois.

## Goals

- [ ] Linha de base dos 28 cenários no desktop com CPU reduzida e no celular do usuário
- [ ] Cada cenário classificado contra a meta de 30 fps (p95 do tempo de quadro)

## Out of Scope

| Feature | Reason |
| ------- | ------ |
| Identificar e corrigir gargalos | Etapa seguinte, a partir da linha de base |
| Mudar o limite de dados do app | Decidido à parte, após as correções (ver `dice-limit`: 40) |
| Benchmark no CI | Precisa de GPU real |
| Medir a rolagem por agitar | A física depois de lançada é a mesma; o sensor não é reproduzível |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | -------------- | --------- | ---------- |
| Onde medir | Chrome no desktop com CPU 4x e 6x, e o celular do usuário pela rede local | Escolha do usuário | y |
| Limite `MAX_BODIES` | Só o benchmark ignora; o app usa o próprio limite (era 30; 40 desde 2026-11-29, `dice-limit`) | Escolha do usuário | y |
| Comparar medições antigas e novas | Desde `dice-limit`, a mesa é 25% maior com mais de 15 dados, também no benchmark: medições de 25, 50 e 100 dados feitas antes não são comparáveis com as feitas depois | A câmera afastada muda o tamanho dos dados e o quanto se empilham | y |
| Meta de fluidez | p95 do tempo de quadro ≤ 33,4 ms (33,3 ms de 30 fps mais o arredondamento do vsync) | Usuário escolheu 30 fps estáveis | y |
| Tipos | d4, d6, d8, d10, d12, d20 sozinhos, mais um sortido | Usuário: todos os 6 tipos | y |
| O que conta como "um dado" | Um corpo físico; d100 (2 corpos d10) fica fora | O custo é por corpo, e o d10 já é medido | n |
| Sortido | Partes iguais dos 6 tipos; a sobra vai na ordem d4→d20 | Repetível, sem sorteio | n |
| Build medido | Build de produção em modo próprio (`bench`), fora do build normal | O modo dev distorce os números | n |
| Perfil desktop | Janela 360×800, devicePixelRatio 2, GPU ligada | Tamanho comum de celular de entrada | n |
| Tema e som | Tema padrão; som ligado como no uso real; outro tema por parâmetro `theme` na URL | Matriz de temas multiplicaria o tempo | n |
| Repetições | 1 aquecimento descartado e 3 rodadas por cenário; vale a mediana | A primeira rodada compila shaders; 3 rodadas filtram variação | n |
| Resultados do celular | A página mostra tabela e JSON selecionável para o usuário colar | Sem servidor para receber dados; a área de transferência exige HTTPS | n |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Medir a rolagem com muitos dados ⭐ MVP

**User Story**: Como dono do app, quero números por cenário para saber o que trava em um celular fraco.

**Acceptance Criteria**:

1. The benchmark SHALL run 28 scenarios: 10, 25, 50 and 100 dice for each of d4, d6, d8, d10, d12, d20 and mixed.
2. WHEN a mixed scenario is built THEN the benchmark SHALL split the count among d4, d6, d8, d10, d12 and d20 so that no two types differ by more than 1, giving the remainder to the types in that order.
3. WHEN a scenario has more dice than the app's limit THEN the benchmark SHALL spawn all of them.
4. The app outside the benchmark SHALL keep rejecting a notation with more physical dice than `MAX_BODIES` (40).
5. WHEN a scenario runs THEN the benchmark SHALL use the same die components, physics, scene and settle rules as an app roll.
6. WHEN a scenario runs THEN the benchmark SHALL discard 1 warm-up roll and record 3 rolls, each from launch until every die has a value.
7. WHEN a recorded roll ends THEN the benchmark SHALL report p50, p95 and worst frame time in ms, average fps, percentage of frames above 33.4 ms, roll duration, draw calls and triangles.
8. WHEN a recorded roll ends THEN the benchmark SHALL report how many dice were read only by the 10 s fallback.
9. WHEN the 3 rolls of a scenario end THEN the benchmark SHALL report the median of each metric across them.
10. IF the median p95 frame time of a scenario is above 33.4 ms THEN the benchmark SHALL mark the scenario as failed, otherwise as passed.
11. IF a roll has not ended 20 s after launch THEN the benchmark SHALL record it as timed out, mark the scenario as failed and continue with the next one.
12. IF the page is hidden during a recorded roll THEN the benchmark SHALL discard that roll and repeat it.

**Independent Test**: abrir a página de benchmark, iniciar e receber a tabela dos 28 cenários.

---

### P1: Rodar no desktop e no celular ⭐ MVP

**User Story**: Como dono do app, quero repetir a medição com um comando e também no meu aparelho, para comparar antes e depois.

**Acceptance Criteria**:

1. WHEN the user runs `npm run bench` THEN the system SHALL build the benchmark, run the 28 scenarios in Chrome with CPU throttling 4x and then 6x, and write one JSON and one Markdown table to `.specs/features/roll-benchmark/results/`.
2. IF Chrome reports a software renderer THEN `npm run bench` SHALL exit with a non-zero code and write no results.
3. WHEN the user runs `npm run bench:phone` THEN the system SHALL serve the benchmark build on the local network.
4. WHEN the user taps the start button on the benchmark page THEN the page SHALL run the scenarios, showing the current scenario and progress.
5. WHEN the run ends THEN the page SHALL show one row per scenario with its metrics and pass or fail, and the full JSON as selectable text.
6. The results SHALL include the date, git commit, user agent, GPU renderer, viewport size, devicePixelRatio, theme and CPU throttle (`none` on the phone).
7. The normal `npm run build` output SHALL contain no benchmark page or benchmark code.

**Independent Test**: `npm run bench` gera os arquivos; no celular, a tabela aparece ao fim.

---

## Edge Cases

- Cobertos acima: mais dados que o limite do app, rolagem que não termina, página em segundo plano, renderizador por software.
- Remaining implicit dimensions N/A for this scope: ferramenta local, sem login, sem dados persistidos no aparelho.

---

## Known limitations (found in the review of PR 7)

- **A quiet tail can hide stutter.** The frame percentiles cover the whole roll, up to the last die read. While one die waits for the 10 s fallback, the many calm frames at the end can pull p95 down, so a "pass" does not mean the start was smooth. Check the worst frame and the roll duration too. Changing the window changes AC 7 and AC 10 and breaks comparison with earlier results, so it needs its own change.
- **The desktop runner can record frames from a window the system stopped painting.** It does not detect this.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| -------------- | ----- | ----- | ------ |
| BEN-01 | P1: Medir a rolagem (critérios 1-12) | - | Pending |
| BEN-02 | P1: Desktop e celular (critérios 1-7) | - | Pending |

---

## Success Criteria

- [ ] Linha de base desktop (4x e 6x) salva, cobrindo os 28 cenários
- [ ] Linha de base do celular do usuário salva
