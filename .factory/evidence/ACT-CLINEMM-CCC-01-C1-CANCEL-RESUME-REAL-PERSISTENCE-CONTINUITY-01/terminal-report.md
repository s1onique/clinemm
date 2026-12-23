# ACT-CLINEMM-CCC-01-C1 — TERMINAL REPORT

ACT_ID: ACT-CLINEMM-CCC-01-C1-CANCEL-RESUME-REAL-PERSISTENCE-CONTINUITY-01
ENTRY_HEAD: `2f23cc22a31b7e014150f1603a24b5c268eb9622` / TREE `3307ec27868d30a1dd21d6f5f2671fa43e02acf5`
SUBJECT_HEAD (source commit): `4141b53856b91f35048523ba87c7308a972c6693` / TREE `eef42ba1d23c6234470329296fc9740dddbaf3db`
INCIDENT_BUILD_CUSTODY: incident build `4.1.26-2767b0f37`, source HEAD `2767b0f3797b2278df961dd3edd9eeefcbe8f62c`, tree `1709f3ccda1f3d06c13c1dfe2dce2ecab3a4b71a`, bundle SHA-256 `0d42c8f0e80aef5d59567e8d9f787037a52c5baa827327e5131fcef777163643` (operator-provided frozen anchor; `2767b0f37` is byte-identical to ENTRY_HEAD for `session-compaction.ts` / `compaction.ts` / `local-runtime-host.ts`; prior CCC-01 gate commit `c672df278` is an ancestor of the incident build). Historical anchor ≠ current source HEAD; no historical object rewritten.

REAL_INCIDENCE_VS_TEST_PROVENANCE
- REAL (operator-provided, NOT newly executed): frozen 2026-12-22 incident table (`incident-observation-table.md`): session `1797940764905_638h9`, manual incident `manual-incident-mxypy1d7-1-zo0pfh`, model deepseek-v4.1-flash; five completed successor compactions with measured reduced estimates 17,244 / 17,212 / 15,772 / 18,543 / 17,858 and one final unretained decision; the exact sidecar-rejection receipt was not retained in the incident trace.
- SYNTHETIC_REAL (newly executed, deterministic): every witness drives the REAL `FileSessionService`, `LocalRuntimeHost`, real compaction prepare-turn and real persistence writer over a disposable temp directory; the provider/summarizer is a deterministic double. No LIVE qualification, no paid provider run, no installation.
- Formal evidence: hand-authored Dafny kernel + executable harness + production correspondence (NOT a proof of the TypeScript implementation).

PRODUCTION_SEAM: vscode resume route `apps/vscode/src/sdk/sdk-session-history-loader.ts` → `sanitizeInitialMessagesForSessionStart` (`apps/vscode/src/sdk/initial-message-sanitizer.ts`) → `LocalRuntimeHost.startSession(initialMessages)` → successor first `prepareTurn` (`sdk/packages/core/src/extensions/context/compaction.ts`) → `projectSessionCompactionState` (`sdk/packages/core/src/session/models/session-compaction.ts`). Sidecar on disk: `<sessionsDir>/<sessionId>/<sessionId>.compaction.json`.

ORIGINAL_RED: witness `apps/vscode/src/sdk/ccc01c1.resume-sanitizer-continuity.witness.test.ts` on the unmodified incumbent (observed as `it.fails`, converted to `it` after the repair): the load-bearing assertion `expect(summarizerCalls.length).toBe(1)` failed (2 summarizer calls — the successor discarded the committed sidecar and re-summarized the full canonical history). Probe: canonical prefix 7 messages → 6 after the sanitizer, prefix hash `same=false`.

CAUSAL_DISCRIMINATOR: the resume route consolidated an assistant turn's parallel `tool_use` results that the SDK persisted as SEPARATE consecutive user messages into ONE consolidated user message (a pure representation change). The committed sidecar's `source_message_count` / `source_prefix_hash` are bound to the un-sanitized canonical prefix, so after the consolidation `projectSessionCompactionState` returned `undefined` → adoption refused → re-summarization. Other states were excluded by R1 (GREEN plain disk round trip) and by the diff: only the resume-route sanitizer changed the canonical prefix.

PATCH_SCOPE: one bounded repair in `apps/vscode/src/sdk/initial-message-sanitizer.ts` — a `spanIsValidInOrderPairing` guard leaves an already-valid, complete, in-order split tool-result span EXACTLY as persisted; consolidation fires only on a genuine pairing defect (missing result, migration placeholder, duplicate result, out-of-order pairing, or non-tool content to move). No guard weakened, no threshold/context ceiling change, no compaction disable, no cooldown, no reclassification. ENG-1885 test now asserts boundary conservation; tsconfig excludes the deep-relative witness from the base compile (TS6059), same policy as incumbent witnesses.

DURABLE_READBACK: R1 and R1b read the sidecar from disk after auto-compaction (`parseSessionCompactionState` on `<sessionId>.compaction.json`, `source_message_count > 0`, `source_prefix_hash` truthy) and re-read it through a FRESH `FileSessionService` over the same directory (`readSessionCompactionState`). GREEN on the committed subject (`w1/core-green.log`, `w1/r1b-green.log`).

RESUME_ADOPTION: successor uses genuinely distinct run/agent/conversation identities (`agent-...-successor`, `conv-...-successor`); committed state is reused; `summarizerCalls.length === 1`; projected request contains the committed summary and the persisted tail.

PROVIDER_REQUEST_AND_SUMMARIZER_CARDINALITY: summarizer call count 1 across the whole cancel→resume boundary (R1/R1b); measured candidate input is the adopted projection (not the full canonical history); no additional summarization when the projection fits the trigger.

DAFNY_F1_F6_STATUS: ALL PROVED. Kernel `tools/formal-verification/verification/ccc01c1.resume-compaction-continuity.dfy`, Dafny 4.11.0: `finished with 42 verified, 0 errors`. Executable harness `ccc01c1.execution-harness.dfy`: 3 verified, 0 errors; 16 anti-vacuity rows (F1 acknowledged/refused/cancelled/prior-retained; F2 activation-independent conserved resume projection; F3 tail; F4 two cycles; F5 four refusals; F6 below/at/above trigger).

PROOF_TCB_AND_DOMAIN: TCB = kernel + pinned Dafny 4.11.0 (Boogie + solver) + correspondence harness. Explicit assumptions: digest collision-freedom / canonicalisation (`prefixIdentity` stands in for `source_prefix_hash`), semantic-neutral codec round trip (explicit production obligation), acknowledged storage outcome only (filesystem crash consistency beyond the acknowledged result is a non-goal), deterministic monotone estimator model (no tokenizer equality claim), summary prose opaque (no semantic equivalence claim). `audit` decision: no `assume` / `{:axiom}` / `{:verify false}` / `expect` / `extern` in kernel or harness.

EXECUTABLE_CORRESPONDENCE_RESULT: `CCC01_C1_FORMAL_CORRESPONDENCE_PASS` (`formal/correspondence.log`, `formal/ccc01c1.correspondence-receipt.json`). Production pure functions on aligned fixtures: adopt = summary,m2,m3; adopt+append = summary,m2,m3,t0,t1; truncated boundary → undefined; changed prefix → undefined; `sanitizeInitialMessagesForSessionStart` conserves `canonicalSourcePrefixKey` on split parallel tool results (same=true); a genuine missing-result defect is still repaired (call_1,call_2). NOT a verified translation of TypeScript; bounded differential + real-path witness only. NOT registered in the canonical formal gate roster (ACT-local qualification; no canonical-gate membership claimed).

MUTANTS_AND_ABLATION: five disposable kernel mutants all killed by genuine semantic verification errors (M01 install-on-refusal, M02 owner-ignored, M03 tail-dropped, M04 gate-always-compact, M05 prefix-ignored). Production necessity ablation: with only the conservation guard disabled (`if (false && spanIsValidInOrderPairing)`), the R1b witness FAILS (exit 1, 1 failed test) — the original discriminator returns; after restoring the committed source the witness is GREEN (`ablation/r1b-necessity-ablation-red.log`, `ablation/r1b-restore-green.log`).

REGRESSION_CONTROLS: vscode sanitizer 6 + R1b 1 → 7 passed; core C1 persistence 1 + CCC-01 3 + CMP-06 6 + CMP-07 8 + session-compaction 12 → 30 passed (`w1/*-green.log`).

GATES (committed subject): extension typecheck `bun run check-types` exit 0 (`gates/extension-typecheck.log`); repository hygiene `bun factory/scripts/check-repository-hygiene.ts` exit 0 PASS (`gates/repository-hygiene.log`). The `extension-typecheck` ledger item remains host-blocked (`oracle_not_authorized`); the predicate itself was executed and exited 0. `repository-hygiene` verification requested.

SUBJECT_HEAD/TREE: `4141b53856b91f35048523ba87c7308a972c6693` / `eef42ba1d23c6234470329296fc9740dddbaf3db`
FINAL_HEAD/TREE: recorded in `ledger/final-head.txt` and the ledger attestation (evidence commit follows SUBJECT).
EVIDENCE_MANIFEST_SHA256: `SHA256SUMS` in this directory.
LEDGER_SETTLEMENT: see `ledger/settlement.md`.
ARTIFACT_IDENTITY_IF_BUILT: no VSIX built; no installation performed.
LIVE_QUALIFICATION: NOT_EXECUTED — requires an operator-authorized dogfood witness repeating Cancel→Resume with the installed identity, complete correlated decisions and an actual provider request.
P1_FOLLOWUP (unfiled): report previous provider P, prospective working-request measurement W and effective trigger capacity with correct labels and identity in the header presentation. Out of scope of this ACT.
TERMINAL_DISPOSITION: D1 CCC01_C1_REAL_PERSISTENCE_CONTINUITY_SOURCE_QUALIFIED (source qualification only; live qualification NOT_EXECUTED). See `ledger/settlement.md` for the honest qualification limit.
REOPEN_CONDITION_IF_NOT_CLOSED: n/a for source qualification; a live operational closure requires the operator-authorized dogfood witness above.
