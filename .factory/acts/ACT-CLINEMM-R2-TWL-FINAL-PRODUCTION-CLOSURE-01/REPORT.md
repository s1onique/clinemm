# ACT-CLINEMM-R2-TWL-FINAL-PRODUCTION-CLOSURE-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
ENTRY_HEAD: `5a813cfea5717216565b6aac3183603710b4b5e0`
AUTHORITY: `LEDGER_AUTHORITATIVE`
EVIDENCE CLASS: `SYNTHETIC_REAL` / `REAL_PRODUCTION_SEAM` (not LIVE)
TERMINAL DISPOSITION: **CLOSED** — the assurance-authority defect is repaired and
the production lifecycle now reaches completion end-to-end, including real
compaction, interruption, disposal and a restore in a new host activation.

## 1. Entry state and conservation

The predecessor ACT (`…-SEMANTIC-COMPLETION-AND-LIFECYCLE-01`, ENTRY
`202ab03ca`) closed `PARTIAL_TWL_IMPLEMENTATION` because the production session
factory and the compaction boundary were not reachable from its harness. This
ACT preserves all predecessor witnesses (94 tests) and established repairs; the
Elm semantic-completion architecture (Verified vs Attested, stateless kernel,
coordinator, task-local persistence, single model-callable tool) is unchanged.

## 2. W1 — P0: host-owned assurance classification

### 2.1 The defect (reproduced, not assumed)

`ledger-tool.ts` read `assuranceRequirement` out of **model-originated item
specifications** and forwarded it into Elm, so the MODEL decided whether its own
obligation was host-verified or attestable.

`RUN-RECEIPT-W1-RED-GREEN.txt` drives the real model-callable tool against the
real compiled kernel:

| sequence | ENTRY_HEAD | repaired |
|---|---|---|
| machine-verifiable child + `assuranceRequirement=semantic_attestation` | committed `semantic_attestation` | `host_verification` |
| same, under `host_verification_only` | `semantic_attestation` (widened) | `host_verification` |
| legitimate semantic child | `host_verification` (unattestable: the model had to classify) | `semantic_attestation` (host-derived) |
| policy/verdict injection | assurance widened | unchanged |

4 of 8 controls are RED at ENTRY_HEAD and 8/8 are GREEN after the repair.

### 2.2 The repair (bounded, single trusted seam)

`host-verification.ts` gains `deriveEffectiveAssurance(item, policy, requested)`:

1. a machine-checkable authorized condition (`exists:` / `structure:` with a
   marker) is **always** `host_verification`;
2. a semantic claim is attestation-ELIGIBLE only under
   `semantic_attestation_authorized`;
3. an explicit `host_verification` request is honoured — a model request may
   STRENGTHEN, never weaken.

`coordinator.ts` applies it to **every** wire spec (`proposeBreakdown`,
`decompose`, and the initial `initialize` items) through `wireSpecForHost`, so
no caller — the tool, a future host surface, or a resumed session — can classify
an obligation. Elm continues to enforce the authoritative policy and the
committed assurance; no second reducer or semantic verifier was introduced.

`ledger-tool.ts` now documents and advertises the parameter as a
STRENGTHENING REQUEST in the model-facing schema (it was previously accepted but
hidden — an authority asymmetry the model could not reason about).

### 2.3 Conservation controls (W1.C)

Eight controls in `task-work-ledger.host-assurance-authority.test.ts`:
unsatisfied machine condition + requested semantic assurance; failed structure
predicate + unrelated evidence; legitimate machine verification; legitimate
semantic attestation (host asked first, then attested); explicit strict assurance
on a semantic item (remains strict, unattestable); unauthorized ledger-wide
attestation; policy/verdict/root-assurance injection (no state change, no host
receipt); machine condition verified stays verified and never becomes attested.


## 3. W2 — snapshot and proposal authority

`snapshotValid` now validates a v3 attestation record against the transition
contract it claims: non-empty identity, **identity uniqueness** in the
attestation namespace, item and condition binding, `createdRevision <=
attestation.revision <= snapshot.revision`, `1 <= requestRevision <=
attestation.revision`, non-empty completion account, non-empty evidence
references (elements non-empty strings), and a valid `limitations`
representation. v2 snapshots carry none of these fields and are validated on the
v2 shape only, so an ABSENT predecessor field stays distinguishable from a
MALFORMED explicitly supplied v3 field; v2 upgrade still never converts host
verification into attestation.

`RUN-RECEIPT-W2-SNAPSHOT-AUTHORITY.txt`: the malformed-field control is RED at
ENTRY_HEAD and GREEN after (6/6), proving the validations are load-bearing.

Stale engineering-revision handling at the serialized mutation boundary: a
proposal formed against a superseded engineering revision is refused as
`stale_proposal` and is never rebased; a mutation with no `expectedRevision` is
refused. No new schema version was introduced.

## 4. W3 — the real production session factory (reached)

Witness: `twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts`, run by
`vitest.config.c2-4-c-bridge.ts` (aliases for the real SDK classes).

REAL: `buildSessionConfig` (the seam `SdkController` uses: TWL attachment
decision, `beforeModel` scheduling composition, the ledger completion gate),
`DefaultRuntimeBuilder`, `SessionRuntime`, `AgentRuntime`, `LocalRuntimeHost`,
`FileSessionService`, the real `task_work_ledger` and `editor` tools, the real
completion gate, the compiled Elm kernel, the durable sidecar,
`compactSessionMessages` (the primitive the manual `/compact` coordinator
drives) and `feedTaskWorkLedgerRuntimeRound` (the production round charger).

SUBSTITUTED (authorized): the model transport (scripted) and the simulated user
approval decision. The scripted model obtains the engineering revision from the
ORDINARY information in its requests (the tool results it received), never from
an out-of-band coordinator mirror.

Findings while reaching the factory:
- `hooks.beforeModel` is honoured only through `localRuntime.hooks`
  (`splitCoreSessionConfig`), not through the start config's top-level `hooks`;
  the witness threads it exactly as the production host does.
- `LocalRuntimeHost.subscribeRuntimeEvents` is POINT-IN-TIME: it attaches to the
  sessions existing when it is called, so it must be installed after
  `startSession` (installing it earlier observes nothing).

## 5. W4 — the primary production lifecycle witness

One connected scenario over ONE durable task (25–33 real model turns):

1. ordinary engineering task started through the production session factory;
2. decomposition through actual SDK tool dispatch — the committed children are
   `impl = host_verification` and `docs = semantic_attestation`, both derived by
   the host (the W1 repair is load-bearing in the real session);
3. a real artifact produced by the real `editor` tool (not pre-created);
4. the eight-round quantum boundary crossed with obligations outstanding
   (13 real rounds charged, every identity unique);
5. the committed scheduling effect consumed in an ordinary model request (the
   injected ledger notice is observed by the model transport);
6. productive work continues from the conserved scope;
7. real compaction executed while obligations are outstanding;
8. compaction leaves the durable engineering record byte-identical (SHA-256
   compared before/after, on the sidecar and on the committed model);
9. execution interrupted through the production lifecycle and the binding
   disposed;
10. the same durable session restored in a NEW host activation
    (`restored === true`, same revision, same item states, same charged rounds);
11. the restored activation projects the current outstanding work from the
    committed ledger (`mandatoryOutstanding` non-empty, reconstructed from the
    durable snapshot — not from a transient notice); the model-visible
    outstanding-work information is observed in an actual model request earlier
    in the same scenario (step 5's injected ledger notice and the model's own
    `inspect` tool results);
12. new rounds charged after the restore without collisions and without
    duplicate charging (a replayed identity yields `quantumAdvanced: false`);
13. premature completion held while obligations are outstanding;
14. machine-verifiable obligations resolved through the authorized host
    predicate;
15. semantic obligations resolved through authorized model attestation;
16. the semantic root completed without operator withdrawal;
17. the real runtime reached `finishReason: "completed"`;
18. runtime status, committed ledger and durable sidecar agree
    (`terminal/completed`), with `verifiedCount = 1` and `attestedCount = 2` — an
    attestation is still not host verification.

`RUN-RECEIPT-W4-PRIMARY-WITNESS.txt` (2 witnesses, EXIT=0).

## 6. W5 — bounded lifecycle adversarial controls

Qualified by the predecessor witnesses (preserved) and re-exercised here:
repeated `execute()` refusal on a stale binding; stale events after successor
activation; disposal while a mutation is admitted (ambiguous → reconcile);
cancellation during asynchronous completion evaluation; terminal-tool
composition; required-but-unattached failure; initialized session resumed with
the opt-in removed (durable authority wins); truthful incomplete termination.
No new lifecycle state machine and no durable scheduling counter were
introduced; the revision-baseline scheme is retained.


## 7. W6 — qualification

| gate | result |
|---|---|
| TWL suites (10 files) | **108 tests passed**, 94 predecessor witnesses preserved (`RUN-RECEIPT-TWL-SUITES.txt`) |
| W1 RED/GREEN | 4 failed → 8 passed (`RUN-RECEIPT-W1-RED-GREEN.txt`) |
| W2 RED/GREEN | 1 failed → 6 passed (`RUN-RECEIPT-W2-SNAPSHOT-AUTHORITY.txt`) |
| production lifecycle witness | 2 passed, EXIT=0 (`RUN-RECEIPT-W4-PRIMARY-WITNESS.txt`) |
| typecheck (`tsc --noEmit`) | clean, EXIT=0 (`RUN-RECEIPT-TYPECHECK.txt`) |
| lint + format (biome, touched files) | clean, EXIT=0 (`RUN-RECEIPT-LINT.txt`, `RUN-RECEIPT-FORMAT.txt`) |
| Elm compilation | success, EXIT=0, kernel SHA-256 `9d714565b104ca982842152f548e45851778e4d1ecb070ca108b54de850688b5` (`RUN-RECEIPT-ELM-COMPILE.txt`) — identical to the predecessor ACT, confirming the Elm source is untouched by this ACT |
| elm-test | **UNAVAILABLE** — `scripts/test-elm.sh` fails on the duplicate `elm` binary ("Rename one of them"), exit 1 (`RUN-RECEIPT-ELM-TEST.txt`). The amended transitions are qualified through the REAL COMPILED KERNEL. |
| module size | no new implementation module; `coordinator.ts` 689→726 and `session-host.ts` 874 (both already over the 500-line policy at ENTRY_HEAD), `host-verification.ts` 297→348, `ledger-tool.ts` 467→481 (`RUN-RECEIPT-MODULE-SIZE.txt`) |

No unrelated full-suite sweep was run.

## 8. Explicit limitations

- No LIVE provider execution, no VSIX build, no GUI/extension-host run.
- The manual `/compact` COORDINATOR (`SdkCompactionCoordinator`) is not re-driven
  end-to-end here: the witness executes the same production compaction primitive
  it calls (`compactSessionMessages`) against the real session messages, and the
  coordinator's own suites remain the evidence for its phase/UI wrapper.
- `elm-test` unavailable (above); compiled-kernel qualification is the substitute.

## 9. W7 — exact-source evidence

Evidence is bound to the tested source tree, the compiled kernel digest, the
witness digest, the production-source digests and the execution receipts in this
directory. Test source alone is not registered as proof of execution: every
claim above is paired with a receipt that contains the command output and exit
status. The predecessor ACT's narrowed W6 scope is superseded by §7 here (the
production session factory and compaction boundary it excluded are now
qualified).
