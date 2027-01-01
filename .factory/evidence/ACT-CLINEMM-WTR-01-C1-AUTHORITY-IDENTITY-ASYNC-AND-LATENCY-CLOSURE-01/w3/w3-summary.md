# W3 — Matched before/after latency campaign

ACT: `ACT-CLINEMM-WTR-01-C1-AUTHORITY-IDENTITY-ASYNC-AND-LATENCY-CLOSURE-01`

## Subjects

| subject | identity | how exercised |
| --- | --- | --- |
| A | historical pre-WTR source | NOT re-run. The WTR-01 causal observation (ordinary managed launch passed the extension-host lookup environment to the shell with no workspace toolchain projection; RED = exit 127 for Node) is preserved as HISTORICAL evidence and is compared on outcome/cardinality only. |
| B | `b98b06a2ce0ffe2a3f99d3aebde579028739fa73` (C1 entry = WTR-01 as delivered) | Isolated DETACHED worktree (`git worktree add --detach`), operator checkout and stashes untouched. Existing repo `node_modules` and `sdk/packages/*/node_modules` symlinked in (no install). |
| C | corrected working tree on `b98b06a2c` | Current workspace. |

## Effective context (identical for B and C)

- Fixtures: INERT shell shims (`node`, `bun`) — identities `v26.0.0-*FIXTURE`, `1.4.4-*FIXTURE` are SYNTHETIC. Nothing here is installed-tool execution (see W2 for the real installed identities).
- Reduced `PATH=/usr/bin:/bin`, `CLINEMM_EXPERIMENTAL_SANDBOX=off`.
- Timer: `performance.now()` (monotonic). n=5 cold, n=20 warm.
- Cold = one fresh canonical workspace root per sample.
- Harnesses: `w3/baseline.measure.test.ts` (run inside the worktree) and
  `apps/vscode/src/sdk/wtr01c1.w3.corrected.measure.test.ts`, structurally matched.
- Raw samples: `w3/baseline-b.json`, `w3/corrected-c.json`.

## Results

### 1. Cold resolution wall time (n=5)

| subject | samples (ms) | steady-state median | range (steady) |
| --- | --- | --- | --- |
| B | 895.20¹, 11.61, 10.82, 11.59, 12.72 | 11.60 ms | 10.82–12.72 |
| C | 433.28¹, 16.60, 13.61, 13.36, 14.49 | 14.05 ms | 13.36–16.60 |

¹ the first sample in each subject includes module warm-up; it is reported, not hidden.

C's cold path additionally performs the R1/R3/R4 work the baseline never did: sha256 identity of each declared executable, authority digest, confined facade creation, content-derived snapshot binding. That is ≈ +2.4 ms of steady-state cold cost.

### 2. Cardinality per context

| metric | B | C |
| --- | --- | --- |
| cold: resolutions / version probes per sample | 1 / 2 (all 5 samples) | 1 / 2 (all 5 samples) |
| warm resolver repeats (n=20) | 0 / 0 | 0 / 0 |
| warm real managed launches (n=20) | 0 / 0 | 0 / 0 |

Both subjects amortize: **stable warm launches add ZERO discovery/version probes.**

### 3. Warm actual managed launch / result elapsed time (n=20, real `CommandJobManager`, `node --version`)

| subject | median | range | nearest-rank p95 | outcomes |
| --- | --- | --- | --- | --- |
| B | 14.22 ms | 11.20–19.92 | 19.15 ms | 20 ok / 0 failed |
| C | 11.79 ms | 10.44–16.48 | 16.02 ms | 20 ok / 0 failed |

### 4. Host event-loop progress under the SAME bounded delayed probe (400 ms)

| subject | ticks during resolve (20 ms interval) |
| --- | --- |
| B | **0** — the synchronous probe blocks the host loop for the whole delay |
| C | **31** — the event loop keeps progressing while the async probe runs |

### 5. Warm resolver microbenchmark (subordinate, reported separately)

| subject | median | range | nearest-rank p95 |
| --- | --- | --- | --- |
| B | 0.101 ms | 0.079–0.304 | 0.223 ms |
| C | 0.217 ms | 0.178–0.663 | 0.650 ms |

### 6. Actual representative verification elapsed time

| subject | observation |
| --- | --- |
| C | Measured in W2 on the REAL installed toolchain through the corrected managed launch: `dafny verify --boogie /trace <existing model>` → `5 verified, 0 errors`, delegated solver `/nix/store/0zi7...-z3-4.16.0/bin/z3`; the witness run reported ≈ 2.2 s for that single verification. |
| B | **UNAVAILABLE, with reason.** The real installed Dafny/Z3/Node toolchain can only be admitted through the operator-authority contract that exists in C only. Exercising installed tools through B's declaration-as-authority path would ACTIVATE the known-defective selection, which the frozen protocol forbids. Not faked, not estimated. |

## Interpretation (honest)

- The metric the ACT makes load-bearing — **warm launches add zero probes** — holds in BOTH
  subjects; C1 does not regress it.
- C1's warm resolver repeat is ≈ 0.12 ms slower in absolute terms (0.101 → 0.217 ms median),
  which is negligible against the ≈ 12–14 ms managed launch and is the cost of the R4
  freshness revalidation the baseline did not perform.
- Warm managed-launch median is slightly LOWER in C (11.79 vs 14.22 ms). Both are within
  sample variability on a single host; **no material warm-path regression attributable to
  C1 is observed.**
- Cold wall time grows ≈ +2.4 ms (11.60 → 14.05 ms median) and buys R1 authority, R3 exact
  identity and R4 content-bound freshness. Cold and amortized cost are reported separately,
  as required.
- **No percentage improvement is claimed.** The load-bearing before/after difference is
  qualitative and measured: the event loop blocks in B (0 ticks) and progresses in C (31
  ticks) under the identical bounded delayed probe.

## Limitations

- Single host, n=5 cold / n=20 warm; no statistical claim beyond median/range/p95.
- Fixtures are inert shims — these are NOT installed-tool timings.
- The event-loop probe is a controlled delay; it demonstrates asynchronous responsiveness,
  not tool speed.
- Subject A was not re-run (historical evidence preserved, per the ACT).
- B's real-tool verification elapsed time is explicitly UNAVAILABLE (see §6).
