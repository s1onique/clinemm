# W2c — R:Q09 ambiguous / replayed occurrence identity (EXECUTED)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`

## 1. The insufficiency

The incumbent R:Q09 emission
(`alm05c7.q08-terminal-replay-receiving.test.ts`) recorded only
`{ equivalenceClassifier: "absent" }` — the manifest correctly kept the cell
`capture_insufficient` because identical command text plus distinct call IDs
alone does not close ambiguous / replayed identity.

## 2. What the witness now observes (all values ACTUAL)

At the real identity/receiving owner the test drives two occurrences with
**identical action text but distinct trusted call identities** (`call_c7_q09_a`,
`call_c7_q09_b`) and now ALSO replays their terminal events a second time:

- `sameActionTextOccurrences = "2"` — identical text is NOT merged;
- `independentAuthorityDecisions = "1"` (min of both approval-callback counts)
  — each occurrence was independently decided; no authority was inherited from
  the other;
- `automaticSameActionRetries = "0"` — neither occurrence reached the executor,
  so no automatic same-action retry occurred;
- `repeatedTerminalRowsAdded = "0"` — re-delivering the SAME terminal of the
  SAME trusted identity commits NO second row (`expect(afterReplay).toBe(beforeReplay)`);
- `equivalenceClassifier = "absent"` — no request/effect equivalence classifier
  exists on this path, so `requestEffectEquivalence = "UNKNOWN"` is left
  UNKNOWN rather than promoted;
- both rows remain `policyRefused === true` (the refusal classification is not
  lost on replay).

Independently admitted new occurrences remain unaffected: the C9 lifecycle
witness (`alm05c9.q08-replay-lifecycle.test.ts`) shows a genuinely new
toolCallId commits its own row (`afterSecondOccurrence = 2`) and the same id in
a NEW scope commits its own row there (`rowsInScopeA = 1`, `rowsInScopeB = 1`).

## 3. Executed results

```
cd apps/vscode && bun test src/sdk/__tests__/alm05c7.q08-terminal-replay-receiving.test.ts
  -> 5 pass / 0 fail, 25 expect() calls
```

Manifest expected facts for R:Q09 were aligned to the six observed facts.
Regression after the manifest change (validator + provenance + content +
receipt):

```
bun test tools/formal-verification/status/alm05.{correspondence.validator,correspondence.provenance,composed.content,composed.receipt}.test.ts
  -> 111 pass / 0 fail, 266 expect() calls
```

## 4. Limits

- R:Q09 remains declared `capture_insufficient`; promoting the relation kind is
  a separate decision with its own controls.
- `requestEffectEquivalence` is recorded as UNKNOWN by construction — the
  witness asserts the ABSENCE of an equivalence classifier, it does not claim
  equivalence.
- No production, model, oracle, corpus or Elm byte was changed.
