# ACT-CLINEMM-TWL-TAC-01-C4 — connected E01–E12 evidence matrix

Subject for every row: HEAD `644b428d60f5f39bd9079c4f2771112878448bb7`,
tree `6e5702ee9d0dddaabb742709d10b21eb203ee410`, clean tracked worktree.
Evidence class: **REAL_PRODUCTION_SEAM** (real handler/coordinator/attach/ledger/Elm
seam driven by vitest; not a live installed-extension or live-model trace).

Runner: `~/.bun/bin/bun run vitest run --config vitest.config.ts <files>` in
`apps/vscode` (base config), or the file's dedicated config where the base config
excludes it.

| E-ID | Executed witness(es) | Receipt (command job) | Observed outcome | Status |
| --- | --- | --- | --- | --- |
| E01 | `...r02.answer-delivery-journey.c4.test.ts` (exact objective "Explain the difference between HTTP status codes 200, 201 and 204."); `...r01a.producer-ingress.c4.test.ts` (ordinary fresh request) | cmd_my7wyhwf1t26tx2i (44/44), cmd_my7ww5m3e9xr9mw5 (11/11) | root-only ANSWER_DELIVERY root settles on the host-accepted nonempty answer occurrence with NO file ref and NO command; C10 completion gate HOLDS before settlement and is released by it (evidence precedes C10); terminal disposition `completed`; ordinary request commits NO automatic engineering spec | EXECUTED — plus the TWL-OFF incumbent control: `...e-matrix-gaps.connected.c4.test.ts` E01 (with the ledger carrier OFF there is no TWL binding and no TWL completion gate), cmd_my7x4v6hxammi1pv (3/3) |
| E02 | r01a producer-ingress; r01b-restore durable-restore | cmd_my7ww5m3e9xr9mw5, cmd_my7wxnits4qnie5a | ANSWER_ONLY / READ_ONLY / uninterpretable token never become an engineering grant; blank choice is ABSENT; no automatic engineering obligation committed | EXECUTED |
| E03 | r01a (READ_ONLY lane); r02 answer-occurrence-resolver (artifact vs answer disjointness; a real artifact inside the authorized root still resolves) | cmd_my7ww5m3e9xr9mw5, cmd_my7wyhwf1t26tx2i | READ_ONLY commits no engineering obligation; an accepted-answer reference never resolves as a filesystem artifact and vice versa | EXECUTED — plus `...e-matrix-gaps.connected.c4.test.ts` E03: a READ_ONLY repository inquiry commits NO automatic engineering obligation (`executable_verification` items = []) and an accepted-answer reference is REFUSED for a repository-fact claim (`attestation_evidence_unresolved`), cmd_my7x4v6hxammi1pv (3/3) |
| E04 | r01a producer-ingress (operator ENGINEERING + host authorization); `...twl-tac01-c2.task-applicability-ingress.c2.test.ts` (7); `task-work-ledger.vp01.verification-packs.test.ts` (27); `task-work-ledger.vp03.operator-authorized-pack.test.ts` (33) | cmd_my7ww5m3e9xr9mw5, cmd_my7x1bqpmhbozys4 | per-request ENGINEERING commits the dogfood default mandatory spec (`repository-hygiene`) + `executable_qualification_required`; an authorized pack yields exactly its approved singular/plural predicate identities with genuine executed receipts; unexecuted/modified oracle cannot qualify; COMPETING/CANCELLED/REPLAYED starts cannot transfer authority | EXECUTED |
| E05 | `...e-matrix-gaps.connected.c4.test.ts` E05 (explicit mandatory qualifier + no-command scope) | cmd_my7x4v6hxammi1pv (3/3) | the explicit mandatory qualifier `executable_qualification_required` is CONSERVED (the ANSWER_ONLY scope does not erase it); the TWL completion gate STILL HOLDS; no terminal `completed` disposition is committed — no verifier is launched by an answer and no completion is falsely qualified | EXECUTED |
| E06 | r01a (unknown token → UNESTABLISHED); r01b-restore (invalid/impossible record rejected); vp03 (pack trust/refusal: store inside workspace refused, digest mismatch refused, unauthorized workspace absent); completion-hold-dead-end01 W2.2 ablation (policy disabled) | cmd_my7ww5m3e9xr9mw5, cmd_my7wxnits4qnie5a, cmd_my7x1bqpmhbozys4, cmd_my7wyv6swvfjhqw4 | unknown state never grants engineering; untrusted pack confers nothing; digest substitution refused; explicit disable conserves the incumbent behaviour | EXECUTED |
| E07 | `...r02.answer-occurrence-resolver.c4.test.ts` (16); condition-guard (4); answer-evidence (4); answer-delivery-journey negatives (4) | cmd_my7wyhwf1t26tx2i; ablations cmd_my7wy47x3wv8rur4 (2F/19P), cmd_my7wybp2rmcri6of (4F/5P) | unaccepted/empty/superseded/foreign/ownerless/unidentified/malformed/throwing authority all refuse; an answer ref never discharges a prose non-typed condition, an artifact condition or an unresolved child; answer and file/command refs stay disjoint | EXECUTED |
| E08 | `task-work-ledger.completion-hold-dead-end01..05`; `task-work-ledger.verification-liveness01.correction01.seam.test.ts`; `task-work-ledger.twl-tac01-c1.r03.pause-reason.test.ts` | cmd_my7wyv6swvfjhqw4 (19/19), cmd_my7wz9snzfq0flgs (32 passed), cmd_my7wz18dg2ja8dx4 (44/44) | the applied dead-end stop commits the truthful host phase, dispatches NO unauthorized automatic resume, and a genuine completion still commits `completed`; the canonical cause `completion_hold_dead_end` / "Paused — completion blocked" is derived ONLY from the applied tuple (runtime-controlled-stop origin + `completion_gate` authority + `twl_completion_hold_dead_end:` prefix) | EXECUTED |
| E09 | pause-reason classifier (4); pause-occurrence-authority.opd01c1 (7); pause-terminal-application-authority.opd01c2 (12); pause-terminal-occurrence-propagation.opd01c3 (2); authoritative-pause-reason-projection.opd01 (8); execution-stagnation-reconnaissance-cause-conservation (10); opd01c9c1 reinit-activation-lifecycle (4); opd01c9c2c2 rh-resume-correspondence (4) | cmd_my7wz18dg2ja8dx4, cmd_my7wz9snzfq0flgs, cmd_my7wzvr5a5xdg08h | requested-only / wrong origin / wrong authority / missing / stale evidence stays `unavailable` (never inferred from prose); operator abort → `operator_interruption`; incumbent stagnation and reconnaissance-exhausted causes conserved; the receiver commits `Resumable` with the conserved cause at the same owner/generation/occurrence | EXECUTED |
| E10 | `mps04c3-i5-e10-paired-differential.test.ts` (5); `task-work-ledger.allocation-telemetry01.adversarial.test.ts` (11); `terminal-telemetry-bounded-discriminators.correction01.test.ts` (10); `mps04c5-w2-e09-restored-report.test.ts` (3) | cmd_my7x2wt90fqhm74d (29/29) | the paired telemetry differential does not change authority or outcome; allocation counters conserve committed state; a telemetry snapshot failure publishes UNAVAILABLE with NULL counts and preserves the runtime outcome | EXECUTED (optional telemetry non-interference; telemetry never authorizes) |
| E11 | `...r01b-owner.ownership.c4.test.ts` (7); `...r01b-restore.durable-restore.c4.test.ts` (13); opd01c9c1 (4); opd01c9c2c2 (4) | cmd_my7wwvxmluakyber, cmd_my7wxnits4qnie5a, cmd_my7wzvr5a5xdg08h | equal-valued distinct owners differ; ownerless/stale/foreign/repeated release is a no-op; valid owned cleanup conserved; env drift cannot re-decide a restore; missing/invalid/impossible/foreign record mints no grant; a genuine fresh task chooses its own scope and inherits no stale record | EXECUTED |
| E12 | `terminal-completion-publication01.tcpub01.test.ts` (13); `c9-c10-commit-driven-authority-publication01.c9c10cdap01.test.ts` (20); `terminal-telemetry-c4-completion-authority.c4.test.ts` (17) | cmd_my7x2nuincscn6vo (50/50) | publication is commit-driven: NO footer while the Elm authority holds or fails the completion, no footer while a prompt is pending; the accepted completion publishes exactly its own row; a stop/non-success is never stamped as a completion success | EXECUTED |

## Pre-existing failures observed in the wider cohort (not C4 regressions)

* `task-work-ledger.dev02b03.ordinary-product-journey.test.ts` — 5 failures under the
  default environment: the fixture selects a capability set and a mandate
  (`CLINEMM_TWL_LOCAL_QUALIFICATION`, `CLINEMM_TWL_EXECUTABLE_QUALIFICATION=1`) but
  supplies NO positive per-task scope, so the C1 applicability authority resolves
  `UNESTABLISHED` and commits no engineering obligation. The fixture was last touched
  `e32c0b9b6`/`e8bf3c293`, before C1 `c5e2f2e0e`. Classification probe: re-running with
  `CLINEMM_TWL_TASK_SCOPE=engineering` makes 6 of 7 pass (cmd_my7x21hazuxn27nx).
* The remaining 1 failure in that file (`refuses a selected set whose members the
  workspace does not carry`) is fixture-shaped: `HOME`/`CLINE_DIR` live inside the
  workspace root, so the operator authorization store resolves inside a workspace and
  is refused with `store_inside_workspace` before the expected refusal.
* `task-work-ledger.dev02c03.ordinary-completion.test.ts` — 1 failure, same stale
  applicability expectation.
* `opd01c4c1.composed-pause-diagnosis.host.test.ts` — 1 env-gated failure
  (`OPD01C4C1_PUBLICATION_ARTIFACT_PATH is required in produce phase`), unrelated to
  R03; its other 4 tests are skipped by the same produce gate.

## Gaps closed by the connected gap witness

`apps/vscode/src/sdk/__tests__/task-work-ledger.twl-tac01-c4.e-matrix-gaps.connected.c4.test.ts`
(3 tests, cmd_my7x4v6hxammi1pv) supplies the three E-IDs that had no dedicated
connected witness: E01's TWL-OFF incumbent control, E03's READ_ONLY repository
inquiry, and E05's explicit-mandatory-qualifier vs no-command conflict.
No E-ID remains unmapped on the committed subject.
