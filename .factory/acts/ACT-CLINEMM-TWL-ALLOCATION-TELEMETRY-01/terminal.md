# ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01 — W5 terminal disposition

> **CLASSIFICATION CORRECTED** by
> `ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01`
> (authority: `.factory/acts/ACT-CLINEMM-TWL-ALLOCATION-TELEMETRY-01-CORRECTION-01/authority.md`).
>
> The disposition below was originally recorded as
> `ALLOCATION_TELEMETRY_LIVE_QUALIFIED` with evidence class `LIVE`. That
> classification is **not supportable** and is corrected here:
>
> | Leg | Corrected classification |
> |---|---|
> | The real production sidecar | **REAL** |
> | The scripted round-feed execution through the new kernel | **SYNTHETIC_REAL / REAL_PRODUCTION_SEAM** |
> | A running extension carrying the new implementation | **NOT_EXECUTED** |
>
> The observations recorded in this document are preserved verbatim; only the
> classification is re-labelled. The live claim rested on a scratch-sidecar
> restoration, which the correction's W5 forbids as a substitute for live
> execution. The corrected disposition of this ACT is
> **`ALLOCATION_TELEMETRY_SOURCE_READY_LIVE_PENDING`**; it becomes
> `ALLOCATION_TELEMETRY_LIVE_QUALIFIED` only if a running extension carrying
> this implementation itself commits an expiry and a subsequent renewal in its
> OWN durable sidecar.

**Terminal disposition (as originally recorded): `ALLOCATION_TELEMETRY_LIVE_QUALIFIED`**
— superseded by the classification correction above.

Committed expiry and renewal behavior can now be distinguished reliably, and the
distinction is qualified against an identified real live production artifact.

## 1. What the ACT changed, in one paragraph

The predecessor (`ACT-CLINEMM-TWL-QUANTUM-ENFORCEMENT-RECON-01`) proved that the
quantum is enforced as ACCOUNTING and that its exhaustion transition is not
represented in any persisted counter, so "0 recorded yields" could not be read
as "no quantum boundary". This ACT makes the boundary observable. It adds
ADDITIVE, backward-compatible counters to the EXISTING ledger schema: a
committed quantum expiry is counted exactly once, in the committed model, at the
single place the kernel creates an expiry; a same-item renewal after that
expiry is counted separately, via a durable per-item marker armed only by an
expiry and consumed only by the next `select_item` of that SAME item; and
ownerless runtime rounds are observed at the existing round-feed boundary as a
RUNTIME observation kept deliberately out of the canonical ledger state. The
counters are exposed through the existing terminal telemetry surface in their
own namespace, with an explicit coverage discriminator so that pre-ACT history
is reported as UNKNOWN or PARTIAL and never as a fabricated zero.

## 2. Dispositions, reported independently

| Dimension | Disposition | Basis |
|---|---|---|
| Committed quantum expirations | **OBSERVABLE, EXACTLY ONCE** | Counted in the committed model at the kernel's only expiry-creation site; durable iff the transition was durable. Executable: R1, A1, A4; Live: LW1. |
| Same-item renewals after expiration | **OBSERVABLE AND DISTINGUISHABLE** | Counted via the durable per-item marker; an allocation of a DIFFERENT item never consumes it. Executable: R2, A6; Live: LW2. |
| Ownerless runtime rounds | **OBSERVABLE AS A RUNTIME OBSERVATION** | Counted at the round-feed boundary and published in its own field, never inside the canonical `counts` and never on the snapshot. Executable: R3. |
| Explicit yield semantics | **UNCHANGED** | An expiry still does not increment `yieldCount`; a handoff still does. Executable: A5, A7, and the predecessor's T1/T6/T8. |
| Settlement behaviour | **UNCHANGED** | A settlement is still neither an expiry nor a renewal, and disturbs neither the quantum nor the round accounting. Executable: A7. |
| Model-visible scheduling semantics | **UNCHANGED** | The quantum size, the composition of the handoff, the continuation gate and the notice text are untouched. Executable: A5, A8, and the predecessor's T1–T8. |
| Historical coverage | **HONEST** | `tracked` / `partial` / `unavailable`; a pre-ACT artifact is never rendered as "0 expiries". Executable: A9; Live: LW2. |
| Task-header progress bar | **UNTOUCHED** | The kernel's operator projection was not extended, so `deriveTwlProgress` renders exactly what it rendered before. |
| Predecessor accounting enforcement | **UNAFFECTED** | The quantum size, the enforcement points, the forced-decomposition policy and the item-switching policy were not modified. |

## 3. The answer the ACT was asked for

**"0 recorded yields" can no longer be read as "0 quantum boundaries".** The two
are now separate namespaces on the same committed ledger: `yields` counts
EXPLICIT yields, and `allocation.expiries` counts COMMITTED quantum expiries.
The terminal telemetry footer states them separately, and
`ClineTerminalTelemetryReport` publishes `allocation` as its own field precisely
so that no consumer can read `counts.yields` as a boundary count.

## 4. Live qualification (W5)

The identified artifact is this ACT's OWN dogfood session:
`1796297782580_x0lh9.work-ledger.json` — real production state written by the
running extension host (194+ committed revisions, 158 charged rounds, ZERO
recorded yields, five items whose charges exceed the quantum limit). That
artifact IS the reported phenomenon.

The artifact was COPIED to a scratch directory and qualified there; the running
host's own sidecar was never mutated. The real durable sidecar was restored by
the real coordinator through the real compiled kernel, and real runtime rounds
were driven through the real round feed until the kernel committed a real
expiry. Observed: the live artifact restores with its revision, charged-round
identities and yield counts conserved; its coverage reports `partial` (its
history before the restore is UNKNOWN, never zero); and the committed expiry on
that live ledger is counted exactly once and is present in the DURABLE sidecar.

Full detail: `live-qualification.json`.

**Stated capture gap.** The running host predates this ACT's kernel rebuild, so
the sidecar it writes itself does not yet carry the counters. The qualification
therefore restores that REAL artifact under the NEW kernel and drives REAL rounds
on it. The artifact is identified and the observation coverage is sufficient;
what is NOT claimed is that the already-running host was reloaded — it was not,
and the live host's own sidecar is unchanged by this ACT.

## 5. Gates, bound to the tested subject

| Gate | Subject | Result |
|---|---|---|
| `tsc --noEmit` | the whole `apps/vscode` TypeScript project | exit 0 |
| `tsc --project tsconfig.vscode-compat.json --noEmit` | the compatibility project | exit 0 |
| `biome lint --config-path ./biome.jsonc` | the 25 changed/added files | no findings |
| `vitest run` (scoped) | 9 files / **84 tests passed** | includes the new allocation suites (4 + 10) and the retained predecessor T1–T8 (8) |
| `build-elm.sh` | the compiled Elm kernel | compiled, sha `db7f3f5c…` |
| `elm make` (tests package) | the Elm test package | 4 modules compiled — type-checks |

**The Elm native test suite could not be EXECUTED**: `elm-test` is not installed
in this environment (`test-elm.sh` halts with `HALT_ELM_TEST_NOT_ON_PATH`). The
package was therefore type-checked with `elm make` instead, and the behavioural
coverage of the kernel was exercised through the compiled kernel by the vitest
suites, which drive the real compiled artifact. This limitation is recorded
rather than papered over.

**Pre-existing failures, proven unrelated.** A broader `src/sdk` sweep showed
failures in files that do not reference `task-work-ledger`. Re-running them with
this ACT's changes STASHED produced IDENTICAL failures, so they are pre-existing
and environmental (a missing sibling kernel artifact
`elm/completion-authority/vendor/completion-authority.js`, which is untracked
and absent). No failure was introduced by this ACT.

## 6. Handoff to the expensive-episode and decomposition investigation

The measurements that investigation needs are now available and are named:

| Need | Measurement | Where |
|---|---|---|
| How many times did an obligation's allocation actually expire? | `allocation.expiries` (committed, exact) | `projectTerminalTelemetry(...).allocation.expiries`; `ClineTerminalTelemetryReport.allocation.expiries`; the terminal telemetry footer line "allocation boundaries". |
| How many times was the SAME obligation renewed after an expiry? | `allocation.renewals` (committed, exact) | the same three surfaces. |
| Did a run execute rounds with nobody owning the quantum? | `runtimeObservations.ownerlessRounds` (runtime observation, NOT canonical state) | `ClineTerminalTelemetryReport.runtimeObservations.ownerlessRounds`; `getTaskWorkLedgerRuntimeObservations(sessionId)`. |
| Can a historical run be read at all? | `allocation.coverage` (`tracked` / `partial` / `unavailable`) | the same surfaces. |
| Per-obligation breakdown | `item.expiryCount`, `item.renewalCount` | the committed sidecar `<sessionId>.work-ledger.json`. |

Two consequences matter for that investigation specifically:

1. **The expensive-episode question becomes decidable.** An expensive episode is
   exactly the pattern "many charged rounds on one obligation". Previously that
   was ambiguous between "one long allocation" (impossible past 8) and "several
   allocations", and the charged-round total could not say how many. Now
   `allocation.expiries` and `allocation.renewals` state it directly, so an
   expensive episode can be attributed to committed allocation boundaries rather
   than inferred from round counts. Per the ACT's rules, these counts are NEVER
   derived from `chargedRounds / 8`; they come only from committed transitions.
2. **The decomposition question is separated from the scheduling question.** A
   renewal is not a decomposition and an expiry is not a handoff: a same-item
   renewal is counted by the renewal counter, an explicit handoff by the yield
   counter, and a decomposition by neither. The decomposition investigation can
   therefore read `allocation.renewals` as the scheduling-side quantity without
   conflating it with a scope decision.

## 7. Scope discipline

No quantum-size change, no forced decomposition, no forced item switching, no
renewal limit, no runtime tool-authorization change, no second scheduler, no
retrospective fabrication of counters, no permanent forensic infrastructure, and
no unrelated cleanup.

The permanent additions are:
- the Elm kernel's additive counters and their backward-compatible codec;
- the `allocation` block in the canonical telemetry projection and the report;
- the host's ownerless-round runtime observation;
- two executable witness suites (the contract suite and the adversarial matrix);
- this ACT record.

The live-qualification harness was TEMPORARY and has been removed; its recorded
output is the evidence.

## 8. Evidence index

| Artifact | Content |
|---|---|
| `contract.md` | W0 conservation, predecessor reconciliation, W1 boundary and storage decision, W3 implementation |
| `live-qualification.json` | W5 bounded live qualification against the identified real artifact |
| `terminal.md` | this document (W5 dispositions, gates, handoff) |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.allocation-telemetry01.test.ts` | the W2 RED and the W3 contract witnesses (R1–R3, G) |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.allocation-telemetry01.adversarial.test.ts` | the W4 adversarial matrix (A1–A10) |
| `apps/vscode/src/sdk/__tests__/task-work-ledger.quantum-enforcement-recon01.test.ts` | the RETAINED predecessor witnesses (T1–T8) |
| `SHA256SUMS` | evidence integrity |
