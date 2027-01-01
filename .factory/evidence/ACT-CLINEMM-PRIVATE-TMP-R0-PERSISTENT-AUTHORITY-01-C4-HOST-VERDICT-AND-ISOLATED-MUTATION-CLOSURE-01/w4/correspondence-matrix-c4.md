# W4 — amended correspondence matrix (C4) and superseding disposition

Supersedes the C3 over-claims for **E07, E08, E10, E12, E14** and the C3
mutation-custody claim. Previous raw C2/C3 evidence files are NOT rewritten.

Identity chain: C4_ENTRY_HEAD `180241af36e431aadb6684d7e914c2539c6777e8` /
tree `ae3100cf70878efdf1f7e935bd900b9de41eb27d` → QUALIFYING_INPUT_HEAD
`8a179316c2196f9d0e78d06bb62eacc7f8e56eef` (adds only the ACT-owned C4 test
file + the ACT-owned webview spec arms) → FINAL_HEAD recorded in
`final-identity.txt`.

## E-arms

| Arm | C4 status | Decisive evidence (class) |
| --- | --- | --- |
| E01–E05 | GREEN, re-run in the C4 corpus (incumbent C1 suite) | `act-clinemm-private-tmp-r0-persistent-authority01-c1.durable-revocation.test.ts` (5 tests) — two-writer, two-process barrier, unrelated queued write, publication failure both directions. REAL_PRODUCTION_SEAM + SYNTHETIC_REAL. |
| E06 | CLOSED by new C4 arms in addition to the C3 arms | `E06-host ENABLE` / `E06-host DISABLE`: real awaited `updateSettings` rejects with `DurablePublicationError`, durable bytes unchanged, `postStateToWebview` never called (no false success), later unrelated flush does not replay. |
| E07 | SUPERSEDED and CLOSED | C3 only reached containment; `E07-final` now asserts the ACTUAL FINAL verdict: durable toggle via real host ingress → injected >24h clock → `policy.decision.kind === "allow"` + `matchedRuleSource === "host_safe_cat"`; absent payload → `"ask"`. |
| E08 | SUPERSEDED and CLOSED | `E08-wire`: real generated `UpdateSettingsRequestCli.encode → bytes → decode → updateSettingsCli`; absent stays absent, explicit false present+revokes, explicit true grants; independent timed row + unrelated key conserved in all arms and in the failure arm. C3's direct-object call is superseded. |
| E09 | CLOSED | `E09-adverse`: prefix sibling `/abcdEFGH` vs `/abcd` and symlink escape both ASK at final policy; positive control inside root ALLOW. Incumbent strict flag/shape/identity/Darwin/realpath arms retained. |
| E10 | SUPERSEDED and CLOSED | `E10`: eligible R0 read ALLOW; CONTAINED non-R0 `rm` ASK (never allow); malformed `cancel_command` never auto-admitted; fixed root is the only permanent addition. Harness uses the existing safe-only operator configuration (no ALL override), production closure + `evaluateCommandPolicy`. |
| E11 | CLOSED | `E11-next`: separate workspace root; real writer durably sets false; next occurrence drops ONLY the fixed contribution and still ALLOWs inside the independent timed lease. |
| E12 | SUPERSEDED and CLOSED | `E12-fixed`: exactly ONE durable backing read counted, BEFORE the awaited evidence boundary; real independent writer flips the flag false DURING that await; this occurrence decides on the pre-await snapshot; next invocation reads again and ASKs. C3's manually supplied snapshot is superseded. |
| E13 | CLOSED | `E13-bound`: exact `now+24h` ACTIVE vs `+1ms` INACTIVE at the final policy (ASK, zero auto-admission); fixed grant time-independent; timed list never permanent. Canonical host `T02` (`RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT`) PASSES in the C4 corpus run. |
| E14 | SUPERSEDED and CLOSED | `E14-C4` (real `TemporaryExternalPathsSection`): REJECTED publication keeps the LAST CONFIRMED value (no false success), COMMITTED shows the new value, timed row stays independent, payload is the strict boolean on the dedicated key only. JOIN: the same `{clinemmAlwaysAllowPrivateTmpR0: <bool>}` field is what E06-host/E07-final persist and await. Not claimed end-to-end live. |
| E15 | PARTIAL — recorded honestly | See "Baseline reconciliation" below. |

## M-arms (isolated mutation campaign)

**NOT EXECUTED — W3 BLOCKED** (`w3/isolation-attempt.md`). All 15 arms
(M01–M14 with M13a/M13b) remain without a custody-qualified isolated kill.
C3's historical 13/15 result stays historical only (its committed drivers wrote
into the active checkout and classified any nonzero exit as KILLED; M12/M14
were NOT_EXECUTED). C4 did NOT re-run those drivers and did NOT mutate the
active checkout even momentarily. M10/M12 canonical patches
(`PM-RP18-EXPIRY`, `PM-RP18-SNAPSHOT`) and their designated cases (T02, T04)
are unchanged and unexecuted in isolation.

## F-arms

F01–F05: `w2/F01-F05-premise-audit-c4.md` — actual dafny verify 35/0 and audit
0 findings on the unchanged model plus the independent premise/non-vacuity
audit reconciled to the C4 witnesses. M14 is classified monitor-only
(non-theorem).

## Baseline reconciliation (E15) — pre-existing failures distinguished

1. `apps/vscode/webview-ui/src/components/settings/sections/TemporaryExternalPathsSection.spec.tsx`
   — 18 tests, **4 pre-existing baseline failures** (`adding a path …`,
   `removing an entry …`, `'Allow /private/tmp for 24h' preset …`, `the Add
   button is disabled …`). Cause documented inside the spec itself: the mocked
   `VSCodeButton`/`VSCodeTextField` do not forward `data-testid`, so those
   four button/field cases fail at HEAD independently of C4. All 7 incumbent
   P09 arms and all 3 new E14-C4 arms PASS.
2. `apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c5.execution-constraint-authority.host.test.ts`
   — 51 tests, **9 pre-existing baseline failures** (T01, T03, T04 and 6
   others) on the UNMODIFIED incumbent file. Cause: for the singular
   `{command: "cat …"}` tool-input shape the policy extracts 1 operand while
   the evidence builder returns operand count 0 → fail-closed ASK
   `host evidence operand count (0) does not match command operand count (1)`.
   With the canonical `{commands: [...]}` shape the builder returns 1 contained
   operand (verified by direct probe). **Canonical T02 PASSES**; canonical T04
   fails at baseline for this unrelated reason, so the C4 fixed-grant arm
   `E12-fixed` (canonical `{commands:[…]}` shape, real host boundary, read
   counting) is the decisive F05/E12 witness.
3. C3's reported 110/110 corpus (five files) never included the host test
   file; the C4 corpus adds it and reports 162 passed / 9 failed with all 9 in
   that untouched incumbent file.

## Allowed delta actually committed by C4

1. `apps/vscode/src/sdk/__tests__/act-clinemm-private-tmp-r0-persistent-authority01-c4.decisive-closure.test.ts` (new, ACT-owned test)
2. `apps/vscode/webview-ui/src/components/settings/sections/TemporaryExternalPathsSection.spec.tsx` (3 added ACT-owned E14-C4 arms)
3. `.factory/evidence/ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C4-HOST-VERDICT-AND-ISOLATED-MUTATION-CLOSURE-01/` (C4 evidence)

No production, formal-model, generated/schema, policy, gate, runner,
registration or receipt byte was changed: `w0/frozen-baseline.sha256` re-checked
at delivery (see `final-identity.txt`).
