# W4 — formal renewal, independent audit, correspondence and gates

Subject: `QUALIFYING_INPUT_HEAD` `6d1a2a6d121ca3652c0abcc0f6928fb864650a13`,
tree `10f43c3b9fe00bb6480a6143529d20466bf2fae6`.

## 1. Dafny verify AND audit (renewed, exact committed model)

| Fact | Value |
| --- | --- |
| Executable | `/run/current-system/sw/bin/dafny`, `dafny --version` = **4.11.0** |
| Model | `tools/formal-verification/verification/rp18.persistent-private-tmp-projection.dfy` |
| Model SHA-256 | `29db4bb92f881901123bc526ebfe099d0c2f27e49d6f4823e112560b45944e01` — **equals** the ACT-required historical hash, unchanged from the C4 frozen baseline |
| `dafny verify …` | **exit 0** — `Dafny program verifier finished with 35 verified, 0 errors` (ACT-expected 35/0) |
| `dafny audit …` | **exit 0** — `Dafny auditor completed with 0 findings` |
| Raw | `w4/dafny-verify.out`, `w4/dafny-audit.out` |

No proof was changed; no verifier option relaxed; no repin. Verification and audit
are distinct results — **audit is not adequacy by itself**.

## 2. Independent F01–F05 audit (fresh, not copied from C3/C4 prose)

**F01 — exact singleton iff strict true, Darwin, canonical identity.**
The projection's fixed-root activation predicate is an EXACT boolean test: the
fixed root is admitted iff the durable value is the strict literal `true`; the
platform arm is `darwin`; the root value is the canonical prepared-temp identity,
not an arbitrary path. Premises: platform and canonical identity are supplied by
the host as MODEL INPUTS, so the theorem says nothing about how they were obtained
— that is the observability limit. Positive witness: `true` + `darwin` + canonical
identity ⇒ root present. Adverse: `false`, absent, any non-boolean truthy value ⇒
root absent. Runtime seam: `PRIVATE_TMP_PERSISTENT_FLAG_KEY` via
`resolveActiveTemporaryExternalCanonicalRootsFromBackingFile`
(`apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts`,
`685575c7…`). Executable rows **E07-final, E09-adverse, E14-C4** (safe-only and
bound-ALL) and the E10-hard-deny arm. Model arms **M07, M08** — **NOT EXECUTED in
C6 (0/15)**. Limit: E09 is an INJECTED identity witness (sibling whose NAME
prefixes the root; symlink inside the root pointing out), not live host tampering.

**F02 — timed expiry, equality, the ordinary 24h ceiling; fixed grant
time-independent.**
The timed projection drops an entry at `now >= expiresAt` (equality inactive) and
at `now > grantedAt + 24h` (the ordinary ceiling). Premise — and the ACT's explicit
prohibition honoured here: the projection does **not** assert unconditional
monotonicity; the active timed set SHRINKS only under the applicable premise that
the clock is non-decreasing and no other row changed. The FIXED grant carries no
expiry term, so it is independent of `now`. Executable rows **E13-bound** (exact
`now+24h` ACTIVE vs `now+24h+1ms` INACTIVE at the FINAL policy; fixed grant
unaffected by the clock) and canonical **T02**
(`RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT`) — both re-observed GREEN this run.
Model arms **M10, M11** — **NOT EXECUTED in C6 (0/15)**.

**F03 — serialized authoritative patch, intended keys only, no resurrection absent
an explicit regrant.**
Premises: (a) a cross-instance publication lock serializes patches to the one
backing document; (b) each patch RE-READS the authoritative document and writes only
its own intended keys; (c) the rename is the publication point; (d) **mixed versions
are unsupported** — an older writer that still caches a whole-document base breaks
(b), which is exactly M01; (e) **no OS power-loss durability claim**. Positive
witness: two unrelated keys patched in either order ⇒ both survive. Adverse: a stale
cached base resurrects a durably revoked flag; a whole-document write drops a
competing writer's key. Runtime seam: `ClineFileStorage` (`5bc945cd…`),
`StateManager` (`a6ccecfd…`), `updateSettingsCli` (`6d44884d…`), `updateSettings`
(`e2d31f86…`). Executable rows **E01, E02, E03** (two real Bun processes over one
real backing file with explicit barriers — no sleeps as ordering proof), **E04**
(StateManager stale queued flush), **E08-wire** (independent timed row and unrelated
key conserved). Model arms **M01, M02, M03, M06, M13a, M13b** — **NOT EXECUTED in C6
(0/15)**.

**F04 — publication failure leaves committed authority unchanged; truthful
acknowledged commit / reject / UNKNOWN; a confirmed state is never a failed intent;
no replay.**
The acknowledged outcome must be derived from the actual commit state; a failed
publication leaves the previous committed authority, must not be recorded as
confirmed, and UNKNOWN is a distinct third result. Runtime seam:
`DurablePublicationError` from `ClineFileStorage`, the awaited host route
`updateSettings`, the generated CLI wire handler `updateSettingsCli`. Executable
rows **E05** (both real publication-failure directions — readable `uchg` target and
a failing rename — typed reject with bytes intact, failure NOT at READ),
**E06-host ENABLE/DISABLE** (real awaited `updateSettings` failure, no
`postStateToWebview` false success, no replay after an unrelated flush, no stale
rollback of a competing writer, truthful UNKNOWN kept separate), **E08-wire
failure**, **E14-C4** confirmed-state contract. Model arms **M04, M05, M06, M13a,
M13b** — **NOT EXECUTED in C6 (0/15)**.

**F05 — same-occurrence pre-await snapshot; the next occurrence sees a disable (only
with the independence premise for a timed authority); conservation under an
unrelated patch.**
The occurrence reads the durable authority ONCE before the awaited boundary and
threads THAT snapshot into both the evidence and the final decision; there is
therefore **no instant mid-occurrence revoke** — the model deliberately does not
claim one. Premise: a FIXED root may legitimately remain active through its own
independent base grant while a timed row is revoked, so the projection does not
claim unconditional root absence. Runtime seam:
`buildSdkControllerResolveHostAuthorization` →
`buildSdkControllerPathAuthorityEvidence` → `evaluateCommandPolicy`. Executable rows
**E12-fixed** (C4) and **E12-rebind** (C6, additionally proving the evidence snapshot
and the final decision roots are the SAME pre-await snapshot), canonical **T04**
reaching `RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT`,
`RP18_COHERENT_SNAPSHOT_ALLOWS`, `RP18_SINGLE_SNAPSHOT_READ_ONCE`, and **E11-next**.
Model arms **M09, M12** — **NOT EXECUTED in C6 (0/15)**.

**Monitor-only boundary (M14 / E10).** The downstream R0 eligibility / containment
guard that keeps a merely CONTAINED operand from becoming final authorization is a
**host-policy** protection. It is executable/monitor-only and C6 invents **no
theorem** for it from the projection. Executable rows **E10-hard-deny** (C6) and C4's
**E10**; model arm **M14** — **NOT EXECUTED in C6 (0/15)**.

## 3. E01–E15 correspondence (observed this ACT on the committed subject)

| E | Status C6 | Evidence |
| --- | --- | --- |
| E01 | EXECUTED GREEN | C1 durable-revocation suite (5/5) |
| E02 | EXECUTED GREEN | C1 suite; E08-wire conservation |
| E03 | EXECUTED GREEN | C1 suite, real two-process barrier row (no sleep-as-ordering) |
| E04 | EXECUTED GREEN | C1 suite + C3 E04 |
| E05 | EXECUTED GREEN | C1 suite, both `uchg` and rename directions |
| E06 | EXECUTED GREEN | C4 E06-host ENABLE + DISABLE |
| E07 | EXECUTED GREEN | C4 E07-final (>24h injected consumer ALLOW; absent ASK) |
| E08 | EXECUTED GREEN | C4 E08-wire + E08-wire failure |
| E09 | EXECUTED GREEN | C4 E09-adverse (injected identity witness) |
| E10 | EXECUTED GREEN | C4 E10 (safe-only) **+ C6 E10-hard-deny** (bound-ALL absorbing DENY, zero admissions, positive R0 control, containment evidence) |
| E11 | EXECUTED GREEN | C4 E11-next |
| E12 | EXECUTED GREEN | C4 E12-fixed **+ C6 E12-rebind** **+ canonical T04** (all three tokens) |
| E13 | EXECUTED GREEN | C4 E13-bound + canonical T02 |
| E14 | EXECUTED GREEN (component) | webview 7 P09 + 3 E14-C4 arms; 4 baseline failures reconciled |
| E15 | PARTIAL | gates GREEN; full designated corpus NOT run in the isolated root; 4 webview baseline failures recorded |

## 4. Host gates (committed qualifying subject)

| Gate | Command | Exit | Observed |
| --- | --- | --- | --- |
| repository-hygiene | `$HOME/.bun/bin/bun factory/scripts/check-repository-hygiene.ts` | **0** | `repository-root hygiene gate PASS: 32617 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=32616, tree entries=37597)` |
| extension-typecheck | `cd apps/vscode && bun node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` | **0** | empty output (locked tsc, real path `../typescript/bin/tsc`) |

Raw: `w4/hygiene.out`, `w4/extension-typecheck.out`. C5's gate results are treated as
historical only; these are fresh observations. C4's baseline diagnostics are
preserved; no suppression was added. Host-verified receipt settlement for these two
gates is owed by the two separate mandatory items `repository-hygiene` and
`extension-typecheck`.

## 5. 15-arm isolated semantic mutation campaign — NOT EXECUTED (0/15)

**0 / 15 killed.** M12, M14, M10, M01, M02, M03, M04, M05, M06, M07, M08, M09, M11,
M13a, M13b were **NOT executed**: `ISOLATED_ENV_GREEN` was not admitted
(`w2/worktree-admission.md` — the detached root lacks the `.gitignore`d `dist/` build
payload that the committed vitest aliases require). C3's 13 historical kills and
C1's three historical kills are recon input only and are NOT counted. No mutation
was applied to the active checkout. Partial counts are never counted.

## 6. Logical-join limitations (stated, not papered over)

* **E14 is a component-level UI contract** joined to the E06/E07 host payload by the
  exact wire field — it is NOT a live end-to-end claim.
* **E09 / E10-hard-deny identity facts are INJECTED** identity witnesses, not live
  host tampering.
* **M14 / E10 downstream R0 + containment guard** is host-policy
  executable/monitor-only; no theorem is invented for it from the projection.
* **No row was promoted by structural inference alone**; every EXECUTED row above
  has a raw runner output in `w1/` or `w4/`.
* Evidence class throughout: REAL_PRODUCTION_SEAM + SYNTHETIC_REAL isolated
  fixtures. Not installed-extension, not OS Seatbelt, not power-loss, not live.
