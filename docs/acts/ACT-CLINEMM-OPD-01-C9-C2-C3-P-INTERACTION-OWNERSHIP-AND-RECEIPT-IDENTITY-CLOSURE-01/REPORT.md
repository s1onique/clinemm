# ACT-CLINEMM-OPD-01-C9-C2-C3-P-INTERACTION-OWNERSHIP-AND-RECEIPT-IDENTITY-CLOSURE-01

**Bounded disposition: D2 (partial) — receipt-admission P1 CLOSED; P-family (W2/W3) NOT delivered.**
`PRODUCTION_DELTA=NONE`. R/H semantic evidence accepted and frozen. Q/Qa/X/global OPD NOT reopened.

## W0 — custody

- Entry HEAD `3b82cba2959090fb80bb16ee714a2f670cb62764`, TREE
  `4e644ffa9f24ead0dd56ccbee1dc12e1fd214ba5`, branch `main`, clean status, no stashes,
  no git locks/worktrees.
- C2 evidence manifest `docs/acts/ACT-CLINEMM-OPD-01-C9-C2-C2-RH-.../SHA256SUMS` verified
  from repo root: **all entries OK**.
- Frozen production anchors verified against the stated SHA-256 (SdkController,
  sdk-followup-coordinator, sdk-interaction-coordinator, approval-request-identity,
  sdk-session-event-coordinator) and the frozen C2 qualification sources
  (model/harness/comparator/receipt/controls/witness/config) — unchanged.
- Toolchain (pinned `nix develop path:./tools/formal-verification`): Dafny **4.11.0**,
  Z3 **4.16.0**, Node **v22.22.3**.

## W1a — demonstrated receipt-admission P1 (CLOSED)

### Baseline RED (reproduced, preserved)

The frozen C2 comparator, invoked over the sealed C2 R/H raw rows with the reviewer's
false receipt `{subject:{head:"wrong"},expectedOracle:{compiledJsSha256:"wrong",includeClosure:[]},identity:{}}`,
**exited 0 and reported GREEN 180/180** (`evidence/cmp-receipt.json`). Root cause: `--exec`
validated only the two OPTIONAL raw hashes (`identity.modelRawSha256` /
`identity.observedRawSha256`); subject/artifact identity was never bound.

### Hardened admission (versioned, qualification-only)

`tools/formal-verification/verification/opd01c9c2c3.receipt-admission.ts` (`c3-v1`):
- conserved fail-closed duplicate-aware JSON tokenizer (duplicate nested key rejected
  BEFORE materialisation; ordinary `JSON.parse` never used);
- exact typed schema/cardinality (missing/empty/unknown field, zero rows, zero closure
  rejected); duplicate closure path/sha rejected; unsafe closure path rejected;
- INDEPENDENT recomputation of the actual identity from the live committed subject and
  fresh inputs (head/tree/clean, frozen source hashes + tracked check, recursive
  transitive include closure, compiled JS path/size/hash, resolved production core roster,
  raw expected + each observed stream digest, tool exits, comparator/controls/mutants
  integrity);
- fail-closed BEFORE row consumption; only `authoritative-qualification` may consult rows
  and only after identity admission; `offline-row-comparison` is explicit NON-qualifying.

### Fresh R/H requalification through hardened admission

`opd01c9c2c3.rh-receipt-runner.ts` (fresh C2 oracle + real witness + frozen comparator/
controls/mutants on the C3 committed subject) → hardened `admit()`:
`admitted=true, qualifying=true, rowsConsumed=true`, **12/12 rows, 180/180 fields GREEN**,
23/23 C2 controls, 4/4 C2 mutants semantically rejected (`evidence/receipt.json`).

### Corruption controls (`evidence/admission-controls-summary.json`)

**38/38 passed**, `allOk=true`, `positiveAdmitted=true`, `baselineRestoredGreen=true`.
Each control rejects at its INTENDED named condition from a fresh valid R/H receipt —
including valid-shaped corruptions: original false receipt, wrong HEAD alone, wrong TREE,
correct raw hashes but wrong model hash, wrong harness hash, closure missing/extra/
duplicated/wrong-hash/unsafe/zero, JS path/size/hash wrong (incl. out-of-scratch),
core artifact hash wrong, witness/comparator/runner/admission-verifier identity wrong,
missing envelope, duplicate nested JSON key, stale raw expected/observed stream, wrong
raw row count, zero rows, wrong tool exit (build/witness), comparator-not-green,
controls/mutants not ok, requiredComplete false, unknown field, wrong type, empty string,
stale-scratch reuse.

## W2/W3 — P-family interaction correspondence: NOT DELIVERED

No P model/harness (`opd01c9c2c3.p-interaction.*`), no P witness, no P strict comparator,
no P semantic mutants, no P proof/audit, no real-seam P+ / P- / Pq / Ps-live / Ps-none /
Ps-question / Pm capture. **This is the exact unmet requirement for D1.**

## Host gates

- `bun factory/scripts/check-repository-hygiene.ts` — see terminal digest.
- `cd apps/vscode && bunx tsc --noEmit` — see terminal digest.

## Terminal disposition

**D2 = C9C2_C3_P_OR_RECEIPT_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED.**
P1 (receipt-admission) closed and demonstrated; historical R/H semantics conserved
unchanged. Root attestation is bounded to this ACT and does NOT qualify overall C9-C2/OPD.
