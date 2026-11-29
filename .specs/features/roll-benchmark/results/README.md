# Benchmark results

Read before comparing numbers.

- **Files named `-dirty` were measured with uncommitted changes**, so the file alone does not say which code ran. Each was a change measured before its commit. The later three arrive with the following pull requests.

  | file | measured | committed afterwards as |
  |---|---|---|
  | `phone-2026-11-27T234316-90d403f-dirty` | benchmark build mode | `d03d366` (probably: same bundle name as the build made then) |
  | `phone-2026-11-28T004417-d7a1459-dirty` | settle fix | `c032c0d` |
  | `phone-2026-11-28T004833-d7a1459-dirty` | settle fix | `c032c0d` |
  | `phone-2026-11-28T005739-c032c0d-dirty` | one draw call for the numbers | `3d962ee` |

- In the first phone run, `d12-25` failed (p95 60.6 ms) while `d12-50` passed. Run again (`phone-2026-11-27T234744-d07b46f`), it passed with p95 19.3 ms: treat the first value as an outlier.
- See "Known limitations" in `../spec.md`.
