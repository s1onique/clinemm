# Terminal report — ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1

DISPOSITION: **D1 — CONTAINMENT_RECOVERY_EVIDENCE_EXPORT_SOURCE_QUALIFIED**
PARENT_RUNTIME_CAUSAL_DISPOSITION = **D4_CAPTURE_INSUFFICIENT** (unchanged; C1 does not repair runtime)
LIVE_QUALIFICATION = **PENDING**

## Identities
- ACT_ID: ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01-C1; PARENT: ACT-CLINEMM-CONTAINMENT-RECOVERY-LIVENESS-01
- Code subject commit: `7618a2dca5723909eecb3024cabc2ed2383ce0da` / tree `d1abe27f2e2197c41569c5973a68d6f7e42dc9bc`
- W0 entry: `6fdf79b256420589226baeca2dcab74b7e2e8efa` / tree `4ec3be51ef9605507cb1987e678ab46453a858fa`
- Parent: ENTRY `4957fffb…` / SUBJECT `f15cd357c…` (evidence preserved untouched)
- Incident: `manual-incident-mxswzf0z-1-11cnke`, 81475 bytes, SHA-256 `044a8e62…1f4f`; subject session/task `1797592521942_ggade`, epoch 18, barrier `barrier-coord-1-1797592521942_ggade-1797592521942_ggade-18-17`
- Installed runtime fact (parent): 4.1.26-6bee5b8ae @ `6bee5b8ae` (not re-qualified here)

## F1–F4 summary
See `02-f1-f4-matrix.md`. All four deficits were demonstrated RED at parent HEAD
(`raw/w1-red-baseline.log`, 9 failed / 4 passed) and repaired with bounded changes; witness GREEN
13/13 (`raw/witness-green.log`). Every critical mutation/ablation (disconnect auto/manual sink,
erase provenance membership, unknown-as-empty, invert budget priority, suppress historical hold) is
rejected by executable oracles (`raw/ablation-*.log`, all exit 1).

## Q01–Q14
See `03-q-matrix.md`. All PASS with declared evidence classes (SYNTHETIC production-seam stimuli,
AUTHENTIC_HISTORICAL_REPLAY for F3 parent slice, incumbent suites for conserved behaviour).
Two incumbent failures are pre-existing and reproduced identically at parent HEAD (tel04-w2 1 fail;
TCRR01 controller 11 fail — stale test arg + proto-diff assertion); they are not caused by this delta
and are not waived. VTK-TOCA C4.C07 formal bridge substrate limitation remains parent-tracked;
no new Dafny theorem is required for a diagnostic-only delta. VTK-05 containment integration 22/22 PASS.

## Gates (subject `7618a2dca`)
- witness GREEN 13/13 exit 0
- incumbents AICE01/IEEF01/IEBC01: 9 files, 120/120 PASS exit 0
- incumbents containment (vtk05c4 22, cfpr01 17, clcr01 20, tcrr01 2): 61/61 PASS exit 0
- repository hygiene: PASS (19499 tracked paths, 0 ephemeral fixtures) exit 0
- extension typecheck (`tsc --noEmit`): PASS exit 0
- biome lint unavailable: binary requires `node` not on PATH (documented, not claimed)

## Budget accounting
See `05-budget-accounting.md`: `MAX_INCIDENT_BYTES` unchanged (2 MiB); `background_job_liveness_authority`
added to reservation-protected critical sources with bounded causal quota 16 (others reserved 1);
loss/truncation accounting preserved; deterministic selection witnessed.

## Production-semantics conservation
Diagnostic-only delta: no change to policy decisions, recovery attempts, five-second bounded
reconciliation, barrier predicates, receipt acceptance, authorization, TWL, scheduling, or UI phase.
Additive backward-compatible fields only: `AutomaticIncidentSummary.hold.blockingMembership` and
optional `AutomaticIncidentContainmentProvenance.blockingMembership`; manual timeline gains
`SESSION_SCOPED` records with `scope`. Observation has no authority.

## Remaining unknowns / limits
- LIVE qualification is pending: no live incident archive was captured by this ACT.
- Exact blocker membership of the historical incident remains unknown (as required; candidate job
  `cmd_mxswwusqasxganmb` remains INFERRED only, never used to reconstruct membership).
- Bounded causal quota is 16 records/source; lossy pressure beyond it is explicit
  (`incidentSnapshotTruncations`), never silent.
- Pre-existing failures noted above.

## Delivery
- Evidence-only commit follows the code subject (this directory); no predecessor evidence modified.
- Protected stashes intact (2: `daf01-wip`, `b2bf0c6c1` WIP). Tracked worktree clean.
- Push: NOT performed (no authorization established).

## Operator-only handoff (no packaging/install/GUI by agent)
1. Package the exact source at `7618a2dca5723909eecb3024cabc2ed2383ce0da` using the canonical repo
   packaging entry point (`apps/vscode`: `bun run package` / `bun run compile` pipeline per repo scripts;
   operator-only VSIX packaging).
2. Install, verify installed bundle provenance and feature profile (reconciliation sink armed by the
   dogfood/opt-in diagnostic profile; incident capture default).
3. Capture a real unresolved containment hold or qualifying recovery episode via normal workflow and
   verify the archive exposes: blocking member(s) or truthful identity gap; containment failure subtype
   and ownership/liveness evidence; recovery registration/attempts/terminal outcome or explicit reason;
   receipt publication/consumption and completion re-evaluation; phase authority and loss/scope limits.
4. Bind the archive to the installed build identity. No synthetic fixture substitutes for live
   qualification; parent runtime investigation reopens only with sufficient new live evidence.
