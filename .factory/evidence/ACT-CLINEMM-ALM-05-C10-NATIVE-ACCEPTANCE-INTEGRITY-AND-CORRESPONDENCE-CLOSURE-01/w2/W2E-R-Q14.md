# W2e — R:Q14 admitted typed refusal carrying unknown execution knowledge (EXECUTED)

ACT: `ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01`
Implementation commit: `7dde94d38057a5ed7914d205c95e20c563284a44`

## 1. The obligation and the C9 insufficiency

Frozen manifest R:Q14 obligation (before this change): *"Model-facing typed
projection: an unknown host-DENY reason mints no typed carrier while the denial
text stays neutral."* — that is the **negative**, and the C9/R2 correction
recorded the exact hole:

> "C9/R2 correction: an unknown reason denied without a typed carrier is NOT an
> admitted typed refusal carrying unknown execution knowledge."

The D:Q14 oracle row (`Q14_admitted_unknown_exec`) is the **admitted** refusal
whose dispatch knowledge is UNKNOWN:

| column | D:Q14 value |
| --- | --- |
| resultClass | `POLICY_REFUSED` |
| admitted | `admitted` |
| ExecKnowledge(dispatch) | `unknown` |
| ProjectModelFacing.executedKnown | `unknown` |
| retry / ask / card / escalate | `no_retry` / `no_ask` / `no_card` / `no_escalate` |
| alt / work / blocker | `alt_eligible` / `work_eligible` / `blocker` |
| presentation | `policy_refused` |

Model source: `alm05.typed-policy-refusal.dfy:140-152` —
`ProjectModelFacing` returns `executedKnown = "not_executed"` ONLY when
`dispatch == NotStarted`, otherwise `"unknown"`; `NoStartClaimAdmissible`
requires `dispatch == NotStarted`. D:Q14 is admitted with **unknown** dispatch,
so its projection must report `unknown`, never `not_executed`.

## 2. What was executed (new witness)

New witness
`apps/vscode/src/sdk/__tests__/alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts`
(3 tests) drives ONLY real production code:

- a real `AgentRuntime` approval-gated `run_commands` occurrence whose host
  policy DENY carries a CLOSED-vocabulary reason
  (`decision: {kind:"deny", reason:"authority_not_established",
  source:"host_policy"}`) — the runtime itself calls `createPolicyRefusal`
  (`sdk/packages/agents/src/agent-runtime.ts:14097-14102`); no fixture builds or
  mutates a carrier;
- the real `RuntimeEventAdapter.translate` (which decodes the carrier strictly
  via `decodePolicyRefusal`, `runtime-event-adapter.ts:431`);
- the real `translateSessionEvent` (the receiving translator) for the row.

A. **admitted, stamped envelope** — the runtime's own carrier and stamp:

- `decodePolicyRefusal(end.policyRefusal)` equals
  `{status:"policy_refused", reason:"authority_not_established",
  executed:false, recovery:"authorized_alternative_or_report_blocker"}`;
- `execute` was NEVER called (`expect(execute).not.toHaveBeenCalled()`);
- row `policyRefused === true`;
- row `commandExecutionDisposition === "rejected_before_execution"` — the
  runtime's OWN scoped no-start stamp for THAT refused occurrence
  (`toolExecutionInvoked === false`, `agent-runtime.ts:14643-14649`).

B. **the SAME admitted carrier with UNKNOWN execution knowledge** — an envelope
carrying the typed refusal but NO dispatch stamp (a producer that pre-dates the
field; the adapter explicitly treats absence as opaque and never defaults to
either value, `runtime-event-adapter.ts:408-426`):

- the carrier is still the admitted one (strict decode equal to A);
- `end.executionDisposition === undefined` (no dispatch knowledge carried);
- row `policyRefused === true` (trusted classification conserved);
- row `commandExecutionDisposition === undefined` — the unknown execution
  knowledge is **not converted** into a not-executed claim.

C. **SEPARATE NEGATIVE** (never this positive): host DENY with the free-text
reason `something_else_entirely` (not a member of the closed vocabulary):

- `end.policyRefusal === undefined`, row `policyRefused === undefined`;
- the occurrence keeps its truthful runtime disposition
  `rejected_before_execution`.

D. **NO FORGED CARRIER**: the observed carrier has exactly the closed four
fields (`executed`, `reason`, `recovery`, `status`), `executed === false`, and
`decodePolicyRefusal({...carrier, executed:true})`,
`{...carrier, executed:"false"}` and `{...carrier, reason:"something_else_entirely"}`
are all `undefined` (no forged `executed:false` and no closed-carrier change).

## 3. Executed result

```
cd apps/vscode && bun test src/sdk/__tests__/alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts
  -> 3 pass / 0 fail, 17 expect() calls
```

```
cd apps/vscode && bun test src/sdk/__tests__/alm05c6.q02-q16-controls.test.ts \
  src/sdk/__tests__/alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts
  -> 8 pass / 0 fail, 35 expect() calls
```

Status suites after the manifest change (validator + provenance + content +
receipt): `111 pass / 0 fail, 266 expect() calls`.

## 4. Manifest alignment (R:Q14 expected facts)

`tools/formal-verification/verification/alm05.correspondence.manifest.ts` —
R:Q14 `expectedFacts` is now the OBSERVED positive:

```
admittedRefusal: "typed_policy_refusal"
refusalReason: "authority_not_established"
carrierExecuted: "false"
stampedOccurrenceDisposition: "rejected_before_execution"
dispatchKnowledge: "unknown"
executionDisposition: "absent"
policyRefused: "true"
```

The declared relation stays `capture_insufficient` (promotion is a separate
decision with its own controls, as for the other C10 cells).

## 5. Producer registration and end-to-end observation

The new witness is registered in the W1d observation producer roster
(`tools/formal-verification/verification/alm05.observation.producer.ts`,
id `alm05c10.w2e.q14-admitted-unknown-exec`). Fresh invocation root
`.factory/evidence/.../w2/probe-w2e-root` (untracked probe output, not staged):

- 9 children, every exit 0 (7 R witnesses + the new W2e witness + T conservation);
- `observationRowCount = 16`, `complete = true`,
  `observationsSha256 = ade11093fe804f0a2111111f7304f9705c681e92904da810c65688d6e2363ca7`;
- the emitted R:Q14 row carries the produced provenance
  (`sourceDigest 2146564623…6b1f34`, `runId w2e-q14-probe`,
  `witnessId alm05c10.w2e.q14-admitted-unknown-exec`, `occurrence R:Q14`) and
  the exact facts above.

## 6. Superseded emission removed (one producer per cell)

`apps/vscode/src/sdk/__tests__/alm05c6.q02-q16-controls.test.ts` no longer emits
`R:Q14` (it recorded only `{policyRefusal:"absent", disposition}` — the
NEGATIVE). Its assertions are unchanged, and the negative is re-asserted in the
new witness. One cell ⇒ exactly one producing observation.

## 7. Residuals recorded honestly (no production change)

1. **Closure membership**: the new witness path is NOT added to the canonical
   source closure (`alm05.source.closure.ts`, asserted at an exact 76 paths) —
   the same position as the C10 W2b/W2c witnesses. The closure reconciliation
   belongs to the correspondence item (W5); no production/model/oracle/Elm or
   corpus byte changed here.
2. **`executed:false` scoping** (unchanged contract): the closed carrier's
   `executed:false` is the runtime's pre-dispatch fact for THAT refused
   occurrence (`toolExecutionInvoked === false`); the unknown-knowledge case
   leaves the receiving row's `commandExecutionDisposition` ABSENT — it is
   never converted into a not-executed claim.
3. **Producer row population**: W2b/W2c witness files are still outside the
   producer roster (their cells are produced elsewhere); this is noted for W5,
   not fixed here.
