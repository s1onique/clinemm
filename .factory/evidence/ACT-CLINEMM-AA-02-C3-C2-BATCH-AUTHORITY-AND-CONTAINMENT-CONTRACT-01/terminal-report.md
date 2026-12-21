# ACT-CLINEMM-AA-02-C3-C2-BATCH-AUTHORITY-AND-CONTAINMENT-CONTRACT-01 — Terminal report

Terminal disposition: **D1 AA02_C3_C2_BATCH_AUTHORITY_SOURCE_QUALIFIED**
LIVE status: **NOT CLAIMED** (separate, operator-owned)

## 1. Incident / runtime identity (W0 custody)

| Field | Value |
| --- | --- |
| Incident archive | `clinemm-incident-manual-incident-mxxitu8u-1-2v9avv.zip` (sha256 `58f36c90da56390150fe9fa89e678a979e0347456393d473a7823f1b48c818c4`) |
| Runtime | extension-host-14684-mxxinea6, version 4.1.26-f5b3d6456 |
| Source HEAD | `f5b3d6456d4ef5d592575ebd9a4c890b6eeb7fd2` |
| Source TREE | `f4a8a52939b90e461a5d9027c6e89f381daf95d7` |
| Bundle sha256 | `ca33434bcbe0afa9dad93135aad5512125259d294ced9ba93228dbf91a9ad8f3` |
| Provenance | VERIFIED (build-identity.json) |
| Profile | dogfood |
| Effective host mode | ALL (resolvedMode=all, sandboxMode=seatbelt-experimental, mandatorySeatbelt=true, pathAuthorityEvidenceOk=true) |
| Matching runtime-diag | `clinemm-v2-4fe1e3ae-mxxinea6.jsonl` (same host instance) |

The incident ZIP alone carries no authoritative decision source; the decision
source comes from the host's own runtime-diag capture (existing infrastructure,
no parallel subsystem added).

### Correlated evidence counts (runtime-diag, same host instance)

`raw/incident-correlated-decisions.tsv` — 97 `run_commands` approvals observed in
this host instance, cross-referenced by correlation id across
`approval.entry.v2` / `approval.sdk-controller.authorization.v2` /
`approval.sdk-controller.input-shape.v2` / `hostDecision.compose.v2`:

| finalDecision / finalSource | commands array length | count |
| --- | --- | --- |
| ask / host_mode_all_opaque_authority_indeterminate | 1 | 47 |
| ask / host_mode_all_seatbelt_required | 2 | 23 |
| ask / host_mode_all_seatbelt_required | 3 | 11 |
| ask / host_mode_all_seatbelt_required | 4 | 1 |
| ask / host_mode_safe_only_rule | 3 | 1 |
| allow / risk_v2_structured_promotion | 1 | 14 |

The 11 ZIP-correlated approval waits reported in the ACT brief distribute as
9 × `ask / host_mode_all_seatbelt_required`, 1 × `ask / host_mode_safe_only_rule`,
1 × `ask / host_mode_all_opaque_authority_indeterminate` — the same composition
as the wider host population above. The dominant observed shape is a
**multi-entry (2–4) batch** whose verdict is ASK while the attached source label
is the **ALLOW-class** `host_mode_all_seatbelt_required` / `host_mode_safe_only_rule`.

## 2. W1 — member-level RED and governing cause

Pre-fix reproduction on the REAL production seam (`evaluateCommandToolApprovalWithPlan`
over the production chain `buildPathAuthorityEvidence → getCommandHostAuthorization →
resolveSessionHostAuthorization → stripRequiresApproval → applySeatbeltAuthorityEnvelope`),
with the real parser helper and the incident's mandatory Seatbelt configuration:

`raw/gate-05-w1-red-prefix.log` (delta reverted, HEAD source):

- multi-entry batch `[cat alpha.ts, "grep -n needle beta.ts | head -20"]`
  with complete parser authority → **`approved=false`**, the batch does NOT reach
  the V2 opaque-authority promotion although its single-entry equivalent does;
- without parser authority → verdict `ask` with source
  **`host_mode_safe_only_rule`** (an ALLOW-class authority label attached to a refusal).

`raw/gate-06-w1-green-postfix.log` (correction applied): 7/7 witnesses green.

### Governing cause (load-bearing)

`aggregateSource()` in `sdk/packages/core/src/runtime/command-policy/command-policy.ts`
is an ordered precedence fold over the per-member evaluations. Two **governed
ASK-class** member sources were NOT tracked by the fold:

- `host_mode_all_opaque_authority_indeterminate` (the AA-02-C2 mode-ALL
  opaque-shell gate), and
- `host_mktemp_temp_authority_unbound` / `host_mktemp_executable_identity_unbound` /
  `host_mktemp_shell_resolution_unbound`.

An untracked ASK-class member therefore fell through to the ALLOW-class branches at
the tail of the fold (`anySafeOnlyRule`, `anyAllSeatbeltRequired || (mandatorySeatbelt && mode==="all")`),
so a batch whose verdict was `ask` carried an ALLOW-class source label. Because the
AA-02-C3 V2 opaque-authority promotion gates on
`finalSource === "host_mode_all_opaque_authority_indeterminate"` (`command-risk.ts`),
the masking also **denied the batch the promotion its single-entry equivalent
receives** — the unnecessary ASK waits in the incident.

This is a **combination**: an aggregate-provenance defect (untracked ASK-class member
reasons) whose consequence is an authority-attribution defect that suppresses an
existing, already-qualified promotion path. It is NOT a lattice defect and NOT a
containment defect.

### Causal discriminator / ablation

`raw/gate-05-w1-red-prefix.log` vs `raw/gate-06-w1-green-postfix.log` differ ONLY by the
two-file delta, holding the fixture, workspace, task grant, mandatory Seatbelt
configuration and parser helper fixed. The RED is reproduced with the delta reverted
and disappears with it applied; the witnesses assert the member-level reason
(`decision.reason` carries `[0] host_safe_cat` and the opaque-indeterminate label),
not just the final label.

### Established vs not established

Established: actual installed build, approval waits, effective grant (mode ALL),
mandatory containment, composed decision/source, input cardinality, valid parser
observation, and the causal necessity of the source-fold masking for the reproduced
unnecessary ASK.

Not established (honest limits): the per-member veto for every individual incident
batch (the ZIP carries no member payloads), whether every one of the 11 waits is
causally attributable to the masking (some may be genuinely unestablished authority),
and any unsafe execution (none observed).

## 3. W2 — bounded production delta

Bounded, two-file delta; no lattice, deny, grant/owner/epoch, path-binding,
execution-plan or containment change:

1. `sdk/packages/core/src/runtime/command-policy/command-policy.ts` — `aggregateSource`
   now tracks the governed ASK-class member sources it previously dropped:
   - `anyAllOpaqueAuthorityIndeterminate` — emitted **before** the ALLOW-class
     branches (`safe_only_rule`, `all_seatbelt_required`, `all`), so an
     ALLOW-class authority label is never attached to an ASK verdict and the V2
     opaque-authority promotion can see the genuine governing label;
   - `mktempUnboundSource` — the FIRST governed member's exact
     `host_mktemp_*` gate label is preserved, so the operator sees which mktemp
     authority gate failed.
   The lattice verdict (`aggregateLattice`) and every ALLOW path are untouched;
   a batch still only promotes when the existing, qualified V2 determination
   establishes every governed member (B1).
2. `apps/vscode/src/sdk/sdk-tool-policies.ts` — `mandatorySeatbeltExecution` is
   stamped only when the verdict is `allow` AND the source is
   `host_mode_all_seatbelt_required`. An authorization-success/containment
   obligation is never attached to a refusal.

Operational exposure of the genuine ASK reason: `decision.reason` already carries
the per-member fold (`auto-allow: [i] src; needs-approval: [i] src; denied: [i] src`)
and is what `SdkInteractionCoordinator` passes to the operator (`decisionReason`),
so no parallel diagnostics subsystem was added; the existing
`hostDecision.compose.v2` runtime-diag codePoint now reports the truthful
`finalSource` and is part of the existing incident export infrastructure.

## 4. W3 — B1..B6 formal proof + real composed correspondence

Formal producer `tools/formal-verification/verification/aa02c3c2.formal-verify.ts`
over `aa02c3c2.batch-authority.dfy` (model sha256
`b601e625c00416bdb41266a985146fb2ea0e998dd3d8b72dd64e86b2ef88d9f4`):

```
MODEL_SHA256=b601e625... VERIFY_EXIT=0 VERIFIED=45 ERRORS=0 TIMEOUTS=0
AUDIT_EXIT=0 AUDIT_FINDINGS=0 NO_BYPASS_STATIC_SCAN=CLEAN
LEMMA_COUNT=24 WITNESS_METHODS=2 REQUIRED_ROSTER lemmas=22 missing=0 witnesses=2 missingWitnesses=0
AA02C3C2_FORMAL_VERIFY=PASS
```

(no `assume`, no `{:axiom}`, no `{:verify false}`, no `expect`; verified by static
scan + Dafny audit.)

| ID | Proof obligation | Lemmas |
| --- | --- | --- |
| B1 | aggregated automatic authority implies sufficient established member authority; missing evidence cannot contribute authority | `B1_AggregateAllowImpliesAllMembersAllow`, `B1_MemberAskBlocksAutomaticAuthority`, `B1_OpaqueIndeterminateMemberBlocksAutomaticAuthority` |
| B2 | decision/governing source coherence, refusal/denial precedence | `B2_SourceClassCoherent`, `AggKindDenyImpliesHasDeny`, `AggKindAskImpliesMemberAsk` |
| B3 | required containment/execution constraints conserved through admission and executor dispatch | `B3_AggregateObligationsContainEveryMember`, `B3_ContainmentConservedThroughLifecycle`, `StepKeepsConstraints`, `RunKeepsConstraints` |
| B4 | representation/aggregation never amplify authority | `B4_AggregationNeverLowersRestriction`, `B4_SourceNeverExceedsVerdict`, `B4_AggregateDependsOnlyOnMemberFacts` |
| B5 | lost owner/grant/evidence prevents stale automatic admission | `B5_RevocationBlocksBatchAutomaticAdmission`, `B5_OwnerSwitchBlocksBatchAutomaticAdmission` |
| B6 | completed qualified automatic batch: zero manual publications/waits, one admitted lifecycle, bound terminal | `WitnessB6QualifiedBatchAutoPath`, `WitnessB6BatchWithUndeterminedMemberStaysAsk` (+ fold induction `FoldRank*`, `FoldObligationsCumulative*`) |

Negative control: `NegativeControl_PreFixOpaqueMaskingLoadBearing` (proof sensitivity
— with the pre-fix precedence the model does NOT establish B2 for the opaque member).

Correspondence (`raw/correspondence/`): the model's own `AggKind/AggSrc/AggObligations/Step/Run`
are compiled (`dafny translate js --include-runtime`, verification enabled) into a
disposable dir and EXECUTED; the emitted `AA02C3C2_ROW|…` / `AA02C3C2_LIFE|…` rows are
compared against the REAL production evaluator seam:

```
AA02C3C2_CORRESPONDENCE=PASS ORACLE_ROWS=9 VITEST_TOTAL=7 VITEST_PASSED=7 FAILED=0 SKIPPED=0
TRANSLATE_EXIT=0 HARNESS_RUN_EXIT=0 HARNESS_ARTIFACT_SHA256=0bf43421...
HARNESS_SHA256=0268a403e85c6e0ac591b1284bdf9a1c3f645d6ac06b31b93c6e9d2b03aa453b
```

This is **model↔production correspondence on an intercepted seam**, NOT Live
execution, and macOS kernel enforcement is not claimed from a flag.

## 5. Batch / single-member lifecycle and constraint matrix

W1/W2 witnesses `apps/vscode/src/sdk/__tests__/act-clinemm-aa-02-c3-c2.batch-authority-and-containment.test.ts`
(7 passed, `raw/gate-06-w1-green-postfix.log`) and correspondence suite
(7 passed, `raw/correspondence/raw/03-correspondence-vitest.log`):

| shape | verdict | source | containment | note |
| --- | --- | --- | --- | --- |
| 2-entry batch, opaque member + complete parser authority | allow | `risk_v2_structured_promotion` | execution plan present, 2 transformed entries | necessary ASK removed |
| same batch, NO parser authority | ask | `host_mode_all_opaque_authority_indeterminate` | no seatbelt obligation stamped on refusal | genuine reason preserved |
| C3 single-entry opaque control | ask (no parser) / allow (parser) | same as above | unchanged | predecessor witness conserved |
| all-safe 2-entry batch | allow | `host_mode_all_seatbelt_required` | `mandatorySeatbeltExecution=true` | obligation conserved |
| batch with hard-denied member | deny | `host_hard_deny` | no obligation | denial precedence |
| opaque batch with unsafe leaf (`echo hi \| rm -rf "$HOME"`) | ask | `risk_hard_floor` | no promotion | genuine uncertainty control |
| opaque batch without a bound ALL grant | ask | manual-class | never `host_mode_all_seatbelt_required` | revocation / lost authority |
| model rows SAFE2/SAFE3/SAFE_OPAQUE/OPAQUE_ONLY/SAFE_DENY/SAFE_ALL + BATCH_AUTO_PATH/BATCH_OPAQUE_ASK/BATCH_REVOKED | — | agrees with production | obligations match | 9 rows compared |

## 6. Gate results (all on the corrected source)

| Gate | Command | Result |
| --- | --- | --- |
| subject | `git rev-parse HEAD / HEAD^{tree}` | `f5b3d6456…` / `f4a8a529…` — `raw/gate-00-subject.log` |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | **PASS** — `raw/gate-01-repository-hygiene.log` |
| core command-policy suite | `cd sdk/packages/core && bunx vitest run --config vitest.config.ts src/runtime/command-policy` | 32 suites pass, 1052 tests pass, 65 skipped; 2 **pre-existing baseline** failures documented in `raw/gate-02-baseline-diagnostics.md` (missing Go v3 helper binary; missing `mkdirSync` import in a committed test file) — both unrelated and out of scope |
| extension typecheck | `cd apps/vscode && bun run check-types` | **GATE_EXIT=0** — `raw/gate-03-extension-typecheck.log` |
| AA-01/AA-02/C2/C3/C3-C1 regression | `bunx vitest run … src/sdk/__tests__/act-clinemm-aa-02-*.test.ts` | 5 files, 43 tests **PASS** — `raw/gate-04-aa02-c1-c2-c3-c3c1-regression.log` |
| W1 RED (delta reverted) | batch authority suite | 2 failed / 5 passed — `raw/gate-05-w1-red-prefix.log` |
| W1 GREEN (delta applied) | batch authority suite | 7 passed — `raw/gate-06-w1-green-postfix.log` |
| formal producer | `bun tools/formal-verification/verification/aa02c3c2.formal-verify.ts` | **AA02C3C2_FORMAL_VERIFY=PASS** — `raw/correspondence/raw/01-formal-verify.log` |
| correspondence | `AA02C3C2_CORRESPONDENCE_OUT=… bun tools/formal-verification/verification/aa02c3c2.formal-correspondence.ts` | **AA02C3C2_CORRESPONDENCE=PASS** (7/7 tests) — `correspondence/aa02c3c2-correspondence-receipt.txt` |

## 7. Subject identity and artifact

- SUBJECT_HEAD `f5b3d6456d4ef5d592575ebd9a4c890b6eeb7fd2`
- SUBJECT_TREE `f4a8a52939b90e461a5d9027c6e89f381daf95d7`
- Final identity: recorded in the ACT commit and in `SHA256SUMS`.
- Dogfood artifact: **NOT PRODUCED** — VSIX packaging is operator-only
  (`AGENTS.md` protected invariant: "Operator-only VSIX packaging"), so no
  artifact was built, installed or launched.

## 8. LIVE status and remaining gap

**LIVE is NOT claimed.** The runtime that exhibited the incident (4.1.26-f5b3d6456)
predates this correction; Source qualification (D1) is established, but the
usability problem is only *closed* once the operator validates the exact-head
dogfood artifact against the actual Factory workload with mandatory containment
enabled (routine read-only batches must proceed without approval waits).
No LIVE witness existed in this session, which is not a code failure but prevents
claiming the operational usability gap closed.

Remaining gap: LIVE operational validation on the packaged exact-head artifact
(operator-owned), plus the per-member cause for every one of the 11 incident waits
(the ZIP carries no member payloads).



