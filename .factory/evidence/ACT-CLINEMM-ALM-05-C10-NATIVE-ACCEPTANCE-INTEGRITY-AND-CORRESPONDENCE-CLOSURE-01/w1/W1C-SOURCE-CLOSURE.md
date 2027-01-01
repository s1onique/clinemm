# W1c — COMPLETE canonical source closure with drift controls (C9-P0-03)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Scope: `tools/formal-verification/verification/alm05.source.closure.ts` and its
control suite `tools/formal-verification/status/alm05.source.closure.test.ts`.

## 1. RED (reproduced on the admitted baseline)

W0 probe (`w0/repro-c9-defects.ts`) imported the REAL
`ALM05_SOURCE_CLOSURE_PATHS` and reported:

```
W1c_closure:
  closurePathCount: 55
  omittedLoadBearing: [
    verification/alm05.composed.driver.ts,
    status/alm05.composed.content.ts,
    verification/alm05.correspondence.witness.ts,
    verification/alm05.mutation.roster.ts,
    verification/alm05.oracle.runner.ts,
    verification/alm05.adverse.controls.ts,
    verification/alm05.model.summary.ts,
    verification/alm05.composed.driver.test.ts,
    status/alm05.composed.content.test.ts
  ]
```

The C9 closure derived BOTH rosters from one declaration, but that declaration
still omitted the actual campaign execution children (driver, mutation roster,
oracle runner, adverse runner, model summary, correspondence witness), the
content validator and their controls.

## 2. Repair — canonical closure extended 55 → 76 paths

`ALM05_SOURCE_CLOSURE` gains 21 explicit roles:

**Campaign execution children / C10 producer surfaces (10)**
`verification/alm05.composed.driver.ts` (campaign-driver),
`verification/alm05.mutation.roster.ts` (mutant-roster-runner),
`verification/alm05.oracle.runner.ts` (oracle-runner),
`verification/alm05.adverse.controls.ts` (adverse-control-runner),
`verification/alm05.model.summary.ts` (model-verify-audit-summary),
`verification/alm05.correspondence.witness.ts` (correspondence-witness-child),
`status/alm05.composed.content.ts` (receipt-content-validator),
`verification/alm05.composed.driver.test.ts` (driver-controls),
`status/alm05.composed.content.test.ts` (content-controls),
`status/alm05.source.closure.test.ts` (closure-controls).

**Registered ALM-05 receiving / renderer witnesses (11)**
`apps/vscode/src/sdk/__tests__/alm05c9.q08-replay-lifecycle.test.ts`,
`apps/vscode/src/sdk/__tests__/alm05c4.trust-recovery-witnesses.test.ts`,
`apps/vscode/src/sdk/__tests__/alm05c4.q15-command-route.red-witness.ts`,
`apps/vscode/src/sdk/__tests__/alm05c6.q08-q09-replay.probe.ts`,
webview `alm05c3.policy-refused-presentation.test.tsx`,
webview `alm05c4.renderer-expansion-conservation.test.tsx`,
webview `alm05c5.command-row-policy-refusal.test.tsx`,
webview `alm05c5.translated-refused-command-row.json`,
webview `alm05c6.genuine-host-decision-refused-row.json`,
webview `alm05c6.genuine-host-decision-renderer.test.tsx`,
`sdk/packages/agents/src/alm05.policy-refusal.test.ts`.

Recorded roster sizes: closure **76**; added-since-C8-composed **41**;
added-since-C8-correspondence **70**. The C8 35-path composed roster is a strict
subset (no path dropped, no relabelling). Both consumers still derive from the
ONE list: `ALM05_COMPOSED_SOURCE_INPUTS` and
`ALM05_CORRESPONDENCE_INPUT_ROSTER` are asserted equal to
`ALM05_SOURCE_CLOSURE_PATHS` (a conflicting roster cannot exist).

## 3. GREEN (executed)

```
~/.bun/bin/bun test tools/formal-verification/status/alm05.source.closure.test.ts
  -> 42 pass / 0 fail, 369 expect() calls

~/.bun/bin/bun test \
  tools/formal-verification/status/alm05.composed.content.test.ts \
  tools/formal-verification/status/alm05.composed.receipt.test.ts \
  tools/formal-verification/status/alm05.correspondence.validator.test.ts \
  tools/formal-verification/status/alm05.correspondence.provenance.test.ts
  -> 111 pass / 0 fail, 266 expect() calls, 4 files
```

Controls added (C10 W1c):
- per-path DRIFT discrimination for every one of the 21 C10-added paths: an
  isolated substitution changes the canonical fingerprint, changes EXACTLY that
  path, and restore accepts identically;
- a MISSING C10-added load-bearing file is refused by the fingerprint
  (`MISSING_CLOSURE_MEMBER:<path>`) — never silently skipped;
- every C10-added path is present exactly once;
- order-canonical fingerprint (caller order cannot change the binding);
- both rosters equal the canonical closure (conflicting rosters impossible).

Stale-fingerprint refusal remains enforced by the incumbent receipt controls
(`ALM05_SOURCE_CLOSURE_FINGERPRINT_UNVERIFIED`,
`ALM05_SOURCE_INPUT_CHANGED_LOAD_BEARING_FILE`,
`ALM05_SOURCE_CLOSURE_DRIFT_BEFORE_AFTER`) which are GREEN in the 39-test
native receipt suite.

## 4. Honest limitation

The digest binding still reads the ACTUAL committed bytes and Git identity from
the caller (`git cat-file blob <commit>:<path>` in the driver and the provenance
port in the parser). The target-specific native freshness/selection gate
(`freshness-status.ts --subject alm05.typed-policy-refusal`) was NOT executed in
this quantum, so selection/receipt freshness drift at that gate and the
evidence-only-seal identity rules are outstanding (W6/W7). No native receipt,
accepted index entry or CURRENT was produced.
