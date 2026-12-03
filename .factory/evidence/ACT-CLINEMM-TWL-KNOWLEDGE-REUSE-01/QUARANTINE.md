# QUARANTINE — TWL-KR-01 experimental harness (NOT RUNNABLE)

**Status:** HALTED. Not authorized for further execution on an unrestricted host.

This directory holds the TWL-KR-01 experimental harness as **historical
evidence only**. It is retained so the predecessor result remains auditable,
and it is quarantined so it cannot be re-executed casually.

## Why it is non-runnable

The file `twl-knowledge-reuse-harness.ts` was moved here from
`apps/vscode/src/dev/knowledge-reuse/`. Its imports resolve relative to its
former location (`../../sdk/task-work-ledger/...`), so from here they do not
resolve: the harness **cannot be executed** in its current form. This is the
quarantine mechanism, not an accident.

It additionally lacks the isolation the ACT-CLINEMM-TWL-KNOWLEDGE-AFFORDANCE-01
conditional reuse gate requires (filesystem containment for every
model-accessible file tool including traversal and symlink cases; restricted
writable fixture paths; protection of acceptance criteria and canonical
fixture modules; restricted execution of generated code without host
credentials or unrestricted network; fresh per-run workspaces and ledger
identities; an enforced outbound provider-request ceiling; verified work-item
ownership and checkpoint retrieval; retained arm receipts; and a binding of
the executed harness source to the evidence). Correcting that isolation is
**not** a prerequisite for the unrelated production-description improvement
delivered by TWL-KA-01.

## Integrity of the retained historical artifacts

Verified against their templates; **no evidence of tampering** was found.

| Artifact | SHA-256 |
| --- | --- |
| `twl-knowledge-reuse-harness.ts` | `6d671c318bc30fa51ea1c76a6bcb598fbc13941fb07792e5c54cf36f6f372cbc` |
| `paired-observations.json` | `2c701bdefb89e27a75bb85d0a020dbcd93ca40dd75d5e403cc4a972435253525` |
| canonical fixture module template (`src/ledger-store.js`) | `7ecc374ff75f0883e22bbb8d94add5baaaee3449c30edf9662bf9f49133fec8b` |
| acceptance checker template (`check.mjs`) | `273cb17b370d0417ec0b514c62bd23f73f43de7be15658c78f296b056a88dcd2` |

Cross-checks performed:

- Every failure class recorded for arm A (`WRONG_DECISION: recordUsage wrote
  through the legacy compatibility cache`, `WRONG_DECISION: recordUsage did not
  write through the canonical state store`) is one of the four problem classes
  the retained acceptance-checker template can emit. The recorded verdicts are
  therefore reachable states of the retained checker, not ad-hoc strings.
- The retained canonical fixture template still declares the canonical store
  (`Canonical application state store`, exported as the package entry point)
  and the legacy compatibility cache as a distinct, superseded module, so the
  fixture the checker discriminates on is intact.
- Arm A's recorded output ends in `ACCEPTANCE: FAIL`; arm B's in
  `ACCEPTANCE: PASS`.

## Evidence classification

Retained as **historical experimental evidence**. The predecessor result is
classified `KNOWLEDGE_REUSE_BENEFICIAL_ON_TESTED_FIXTURE` (see the
TWL-KA-01 ACT document for the scope qualifications, the phase-B elapsed-time
increase from 9727 ms to 10287 ms, the unchanged reconnaissance, and the
GPT-4o mini route actually used).
