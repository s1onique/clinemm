# CHRP-01 — W4 qualification and evidence binding

**Item:** `chrp01-w4-qualification`

## Evidence bound to the actual committed subject

| Fact | Value |
| --- | --- |
| **Committed subject** | `83c774c677077a4660b74ca3328f31d513e20ec2` |
| Subject subject line | `ACT-CLINEMM-COMPLETION-HELD-RESULT-PROGRESS-01: settle the parked terminal obligation on canonical observation` |
| Parent commit (ENTRY_HEAD at W0) | `95a4a5516c71a0a31fac56e63e6061199fbd3dc2` |
| Working tree after the commit | clean (`git status --porcelain` → 0 lines) |
| Committed files | `apps/vscode/src/sdk/background-notify-coordinator.ts` (+79/−1), `apps/vscode/src/sdk/__tests__/completion-held-result-progress01.chrp01.test.ts` (new, 850 lines), and the five evidence files of this bundle |
| Pre-commit hook | ran (`biome check --write --staged`, gitleaks → `no leaks found`) |

The evidence bundle and the repair are in ONE commit, so the witnesses below
describe exactly the tree they were observed on. The suite was re-run against
the COMMITTED tree after the hook (`git status --porcelain` → 0 lines) and
still passes 7/7.

## Targeted regression tests (executed and observed)

| Suite | Command | Observed at the committed tree |
| --- | --- | --- |
| CHRP-01 witness suite | `vitest run --config vitest.config.ts src/sdk/__tests__/completion-held-result-progress01.chrp01.test.ts` | `Test Files 1 passed (1)` / `Tests 7 passed (7)` |
| BCB01 + BCB01-C2 + BCB01-C3 + BCB01-C4 + PCCA01 + BCCA | `vitest run …` (6 files) | `7 failed / 27 passed (34)` — IDENTICAL to the same suites run with the repair stashed |
| HTEC01 + observation-capacity-discriminators + BCNT01 + BCCOC01 + CCHSP01 + CCHSP02 + CCHSP03 + CCHSP04 | `vitest run …` (8 files) | `11 failed / 80 passed (91)` — IDENTICAL to the same suites run with the repair stashed |

The pre-existing failures are an ENVIRONMENT artifact of this sandbox, not a
regression: every one of them is
`SyntaxError: JSON Parse error: Unexpected identifier "Command"` produced by
`run_commands` returning `[Command exited with code 1]` — the host shell
cannot spawn a background child under the vitest worker in this environment.
Because each suite set was executed with AND without the repair (the repair
was `git stash`ed for the baseline run), the identical counts prove the
repair introduced no regression in any of them. The CHRP-01 harness avoids
the artifact entirely by driving the SAME production seam through the
established `CommandJobManager.spawnFactory` test seam.

## Typecheck (executed and observed)

`cd apps/vscode && bun run check-types`
(= `bun run protos && bunx tsc --noEmit && bun run check-types:compat && cd webview-ui && bunx tsc --noEmit`)
— **exit code 0**, no diagnostics.

## Packaging remains operator-owned

No artifact was built, staged, or published by this ACT. No `.vsix` was
produced, no extension directory was touched, and the installed artifact
(`s1onique.clinemm-4.1.26-95a4a5516`) is unchanged. Packaging stays an
operator action.

## Live qualification is deferred to ordinary dogfood

The live qualification of the repair happens during ordinary dogfood, on a
build produced by the operator from the committed subject
`83c774c677077a4660b74ca3328f31d513e20ec2`. This ACT deliberately does not
synthesise a live specimen: the causal question it asked ("why did completion
remain held after a delivered continuation?") is answered by EXECUTION at
the production seam, and the live dogfood pass re-confirms the same
behaviour end to end.

## Terminal disposition

**HELD_RESULT_CAUSE_ISOLATED** — the causal question is answered:

- The failure REPRODUCES at the real production completion authority
  (RED at `83c774c67`'s parent, GREEN at `83c774c67`).
- The first violated invariant is **INV-1**: the canonical observation of a
  terminal fact must SETTLE the obligation for the observed jobId in every
  representation class it can occupy. It was violated for the
  reserved-marker/held-notification class, because both observation drains
  were gated on the LIVE marker.
- The classification is **C**: the result was consumed (the observation
  executed and returned the terminal fact) but its held obligation survived.
- The repair routes that observation into the coordinator's EXISTING single
  authoritative settlement path; no new infrastructure, no unconditional
  completion release, no blind continuation loop, and no change to the TWL
  completion policy or the model reasoning policy.
