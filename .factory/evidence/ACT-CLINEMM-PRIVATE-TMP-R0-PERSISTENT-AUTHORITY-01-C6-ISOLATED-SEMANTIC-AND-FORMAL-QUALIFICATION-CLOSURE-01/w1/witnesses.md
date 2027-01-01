# W1 — renewed immutable witnesses and residual closure

Subject: `C6_ENTRY_HEAD` `7b338d6247c18fc483691e584226c3af9a2c00ef`,
tree `92708daa8712478e52dcf8065cc37748c6412f13`. No source byte was mutated.

Runner: **Bun 1.4.4** (`$HOME/.bun/bin/bun`) as the Vitest process runtime, using the
LOCKED entry point `apps/vscode/node_modules/vitest/vitest.mjs` (vitest **v4.1.10**),
cwd `apps/vscode` (webview rows: cwd `apps/vscode/webview-ui`, its own locked
`node_modules/vitest/vitest.mjs`). No `bunx`, no unpinned download, no Node-shebang
launcher.

## 1. Executed rows (raw output preserved in this directory)

| Row | File / selector | Executed | Pass | Fail | Skip | Exit |
| --- | --- | --- | --- | --- | --- | --- |
| C1 durable revocation | `…-c1.durable-revocation.test.ts` | 5 | 5 | 0 | 0 | 0 |
| C3 executable qualification | `…-c3.executable-qualification.test.ts` | 9 | 9 | 0 | 0 | 0 |
| C4 decisive closure | `…-c4.decisive-closure.test.ts` | 10 | 10 | 0 | 0 | 0 |
| c2 production seam | `temporary-external-path-authority01.c2-production-seam.test.ts` | 19 | 19 | 0 | 0 | 0 |
| `temporaryExternalPathAuthorities` (cross-instance unit suite) | `src/shared/storage/__tests__/temporaryExternalPathAuthorities.test.ts` | 64 | 64 | 0 | 0 | 0 |
| canonical AA-01 host file | `…-c3-c3-c5.execution-constraint-authority.host.test.ts` | **51** | 51 | 0 | 0 | 0 |
| **combined designated SDK corpus** | the six files above, one invocation | **158** | **158** | 0 | 0 | 0 |
| canonical **T04** selector (`-t T04`) | canonical host file | 5 (+46 filtered) | 5 | 0 | 46 | 0 |
| **C6 witness** (E10-hard-deny + E12-rebind) | `…-c6.e10-hard-deny-e12-rebinding.test.ts` | 2 | 2 | 0 | 0 | 0 |
| webview spec (full bounded spec) | `webview-ui/src/components/settings/sections/TemporaryExternalPathsSection.spec.tsx` | 18 | 14 | **4** | 0 | 1 |

Raw files: `designated-sdk-corpus-bun.out`, `canonical-T04-selector-bun.out`,
`c6-e10-hard-deny-e12-rebind-bun.out`, `webview-e14-p09-bun.out`.

Historical conservation checks: C5 measured 51/51 for the canonical host file and
75/75 across C1+C3+C4+host. **Observed here: 51/51 and 84/84 (5+9+10+51+9).**
No count was inferred from history.

### 1.1 Canonical T02 / T04

* **T02** (`RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT`) — GREEN inside the 51/51 run.
* **T04** — GREEN, reached its final decision/admission with **all three tokens**
  in the passing assertion set: `RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT`,
  `RP18_COHERENT_SNAPSHOT_ALLOWS`, `RP18_SINGLE_SNAPSHOT_READ_ONCE`
  (canonical host file lines 1869 / 1872 / 1875).

### 1.2 Webview — honest baseline reconciliation

`14 passed / 4 failed (18)`, EXACTLY the four C4 baseline failures:

1. `adding a path with 4h duration persists expiresAt ≈ now + 4h`
2. `removing an entry calls updateSetting with the array minus that entry`
3. `'Allow /private/tmp for 24h' preset resolves /private/tmp with a 24h expiry`
4. `the Add button is disabled while the path field is empty`

Cause (unchanged from C4): the spec's mocked `VSCodeButton` / `VSCodeTextField` do
not forward `data-testid`, so the assertions fail at
`Unable to find an element by: [data-testid="temp-external-path-input"]`. This is a
mock/test-ID defect on the admitted baseline, NOT a product or C6-induced failure.
**No false global GREEN is claimed.** All **7** incumbent P09 arms and all **3**
E14-C4 arms PASS.

## 2. E10 residual — closed by the ACT-owned focused C6 witness

New module (the single permitted ACT-owned file):
`apps/vscode/src/sdk/__tests__/act-clinemm-private-tmp-r0-persistent-authority01-c6.e10-hard-deny-e12-rebinding.test.ts`

**Honest branch discrimination (no DENY assigned to an ASK branch).** At the plain
`evaluateCommandPolicy` seam the malformed `cancel_command` payload contracts
**ASK** (its normalization fails before any rule can match), even with the session
override `all` and the persistent grant enabled. C6 therefore asserts that ASK as
its own expectation and does **not** relabel it DENY. C4's retained safe-only ASK
expectation is preserved.

**The absorbing DENY is proven at its real composition** (the incumbent X04-4
contract): `buildSdkControllerEvaluateCommandToolApproval` — the production
approval callback the Controller registers — driven over the real
`buildSdkControllerResolveHostAuthorization` closure, with
`SessionAutoApprovalStore.setOverride(sessionId, "all")` bound and the durable
persistent fixed-root flag `true` in a real backing file:

* bound-ALL really in force: `hostAuthorization.mode === "all"`;
* the persistent grant is the ONLY permanent root:
  `temporaryExternalCanonicalRoots` equals `[PRIVATE_TMP_FIXED_CANONICAL_ROOT]`;
* **zero admissions**: `approved === false` and `decision.kind === "deny"`;
* **positive matched R0 control under the same authority**: `allow`, matched rule
  source `host_safe_cat`, operand `contained === true` from the REAL evidence
  builder over the REAL filesystem (an ACT-owned `mkdtemp` probe inside the fixed
  canonical root — no root remapping, no host `/private/tmp` change);
* **contained non-R0** operand inside the granted fixed root stays `ask` under
  safe-only (retained C4 expectation, re-observed in the same arm).

Classification only: no destructive command is executed and no executor invoked.

## 3. E12 residual — fixed-grant rebinding

`E12-rebind` re-binds the C4 `E12-fixed` arm to the CURRENT frozen source and adds
the identity correspondence the ACT requires: a real independent writer flips the
persistent flag FALSE **during** the awaited evidence boundary; exactly **one**
durable read happened **before** the await; the snapshot handed to the real evidence
builder and
`resolved.hostAuthorization.temporaryExternalCanonicalRoots` consumed by the FINAL
decision are the **same pre-await snapshot**; the coherent verdict is `allow`; and
the **next occurrence** re-reads, sees `[]` and returns `ask`.

## 4. Qualifying input

The new witness is the only ACT-owned file; it was GREEN and diff-checked before
freezing. `QUALIFYING_INPUT_HEAD` / `QUALIFYING_INPUT_TREE` are recorded in
`w1/qualifying-input.txt` **after** the witness commit; no predicted SHA is written.

## 5. Limits

REAL_PRODUCTION_SEAM + SYNTHETIC_REAL isolated fixtures. Not installed-extension,
not OS Seatbelt, not power-loss, not live. E14 is component-level with an explicit
join to the E06/E07 host payload, never a live end-to-end claim. The E09 identity
witness is an INJECTED identity witness, not live host tampering.
