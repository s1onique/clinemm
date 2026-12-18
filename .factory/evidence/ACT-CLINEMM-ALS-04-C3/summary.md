# ACT-CLINEMM-ALS-04-C3 — Authority Continuity and Actual Provider Qualification

Bounded corrective closure of the ALS-04 `code_intelligence` tool: F13 (coherent
source + disclosed-target authority at dispatch/publication), F14 (temporal
discriminator), F15 (real session lifecycle/registration), F16 (unsafe hover
disabled), plus S08 (actual built-in TS/JS provider — NOT_EXECUTED, operator
handoff). No VSIX, no operator dogfood, no live enablement, no ALS-05.

## 1. Identity and admission (W0)

| Field | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review` |
| Branch | `main` |
| Tracked status at entry | clean |
| Protected stashes | NONE |
| ENTRY_HEAD | `dffd1893f77ff7616f383c724c24557ac0649a63` |
| ENTRY_TREE | `453c364748df461022f375548e36b6c4dc715e98` |
| SUBJECT_HEAD | `4115644f522729241195afb960df380911e38cbd` |
| SUBJECT_TREE | `58ac85663880fe1e5db357017b4443d52b9c99d3` |

**C2 reconciliation.** The C2 evidence bundle is present in place at ENTRY_HEAD
(`.factory/evidence/ACT-CLINEMM-ALS-04-C2/`, `SHA-256SUMS` verified). The
reported C2 source subject `b090afbd…` and C2 final `df017d423c42c608fdb4c0a351df9bf293e2db2f`
exist in the Git object database but are not ancestors of ENTRY_HEAD; the
ENTRY_HEAD lineage carries the equivalent C2 commits (`d3f453b64` wiring,
`169e3b99e` ledger reference, `dffd1893f` evidence bundle). Content
reconciliation is exact: `git diff --stat df017d42 dffd1893 --` the C2
production files is empty, and the blobs are identical (e.g.
`code-intelligence-tool.ts` = `f42b5a8c…`, `code-intelligence-session-authority.ts`
= `a34fb6c1…` at both). All predecessor artifacts (D2/C1/C2) preserved; no
history rewrite.

## 2. Seam map (W0)

`vscode-session-host.ts` `create()` → `createVscodeExtraTools`
(`vscode-runtime-builder.ts`) → `code-intelligence-vscode-host.ts` →
`code-intelligence-tool.ts` → actual owned result return to the model.

- **Session authority lifecycle** (`code-intelligence-session-authority.ts`):
  `createSessionCodeIntelligenceReadAuthority(cwd)` wraps the incumbent
  `ClineIgnoreController` (`initialize`/`isReady`/`dispose`) and
  `resolveReadAuthority`. C3 adds a monotonic `identity` and `isLive()`.
- **Dispatch boundary**: inside `runAdmittedLifecycle`/`runAdmittedRequest`
  before provider dispatch — `syncDispatchGate` now runs a synchronous
  (no-await) continuity + authority-identity + live source read check.
- **Publication boundary**: the actual owned return of the tool handler —
  `applyCoherentPublicationGate` runs a single synchronous pass over the
  captured authority identity, root/trust, cancellation/expiry, document
  freshness and source + every disclosed target read decision.
- **Authority revision**: `vscode-session-host.ts` owns an authority `token`
  and a `resolveAuthorityRevision`; a replacement/disposal bumps the token
  and disposes the previous authority on EVERY replacement (including disabled
  replacement); a late/concurrent initialization cannot re-install authority.

## 3. W1 discriminating RED on admitted ENTRY_HEAD (before fixes)

Executed with the C3 suites against the admitted ENTRY_HEAD production blobs
(fixes removed), real production code paths, deferred-promise barriers (no
sleeps). Raw log: `raw/red-vitest-c3.log`.

Result: **8 discriminating failures, 2 stable controls passing** (10 tests in
2 files).

| Failing witness | Observed RED |
| --- | --- |
| K02 dispatch withdrawal | provider `dispatch` length 1 after observed source revocation (expected 0) |
| K03 publication withdrawal (source) | payload published after revocation |
| K03 publication withdrawal (target) | revoked previously-accepted target still present |
| K05 hover refusal | `status` `ok` (expected `unavailable`) with hover payload |
| K01 alias control | permitted alias disclosed denied canonical target `alias.ts` |
| F15 disabled replacement revocation | stale authority answered `unauthorized` (expected `unavailable`) |
| F15 late/concurrent initialization | superseded authority re-installed (2 vs 1 reason) |
| F15 disposal invalidates in-flight request | old-session request not invalidated |

Stable positive controls passing at RED (not discriminating): `K02 control`
(withdrawal before document admission), `K03 positive control` (stable
two-target result publishes both).

## 4. W2 correction delivered

- **`code-intelligence-session-authority.ts`**: added `identity` (monotonic
  counter) + `isLive()`; fail-closed unchanged.
- **`code-intelligence-vscode-host.ts`**: added `syncContainment`, canonical
  target policy evaluation (re-checks `realpath` target), synchronous
  `peekReadDecision` (incumbent policy on lexical AND canonical path so a
  permitted alias to a denied canonical target is refused), and
  `resolveAuthorityRevision`; `resolveReadAuthority` plumbed.
- **`vscode-runtime-builder.ts`**: threads `codeIntelligenceAuthorityRevision`.
- **`vscode-session-host.ts`**: authority `token` guard so disabled/late/
  concurrent replacement cannot re-install authority; previous authority
  disposed on EVERY replacement; token bump in teardown; narrow
  `codeIntelligenceEditorModule` option for real-session qualification.
- **`code-intelligence-tool.ts`**: hover refused early
  (`status:"unavailable", reason:"hover_not_authorized"`, zero dispatch, no
  payload) and description scoped to definition/references; synchronous
  `syncDispatchGate` before dispatch; synchronous
  `applyCoherentPublicationGate` at the actual owned return boundary
  (cancellation, expiry, root/trust, authority identity, document freshness,
  one-pass source + all-target read validation, budget fit); single
  entry-captured `AuthorityRevisionAtEntry`. Absent host
  `peekReadDecision`/`resolveAuthorityRevision` degrades to the conservative
  awaited revalidation (never weakens).

Conserved test adaptations for the withdrawn hover contract:
`code-intelligence-tool.test.ts` (S05 hover → refusal witnesses) and
`code-intelligence-boundary-c1.test.ts` (bounded-work + denial + dispatch now
2 ops).

## 5. W3 executable source closure (GREEN, witnessed on SUBJECT)

Focused suites: **61 passed / 61** (6 files). New suites:
- `code-intelligence-boundary-c3.test.ts` (7): K02 dispatch withdrawal + control;
  K03 source withdrawal; K03 target withdrawal; K03 stable two-target positive
  control; K05 hover refusal; K01 alias symlink control.
- `code-intelligence-boundary-c3-lifecycle.test.ts` (3): real `VscodeSessionHost.create`
  → `prepare.applyToStartSessionInput` → registered tool; disabled-replacement
  revocation; late/concurrent init single-authority; disposal invalidation +
  new-session positive control.

Source contract observation: the RED causal failures disappear only with the
new synchronous gates and the session authority token/identity; the stable
controls pass both before and after.

## 6. S08 actual built-in TS/JS provider — NOT_EXECUTED

No isolated Extension Development Host execution was performed in this session.
Available incumbent infrastructure requires launching a real VS Code instance
(`@vscode/test-electron`, `bun run test:e2e`, or
`apps/vscode/scripts/run-extension-host.sh`) and operator-visible editor
interaction; packaging/installing a VSIX, closing operator instances, changing
global settings or enabling ordinary profiles are NOT authorized, and no
operator-authorized isolated host was provisioned here. No double, canned
response or direct provider command was substituted. See
`provider-not-executed.md` for the exact operator qualification handoff.
Disposition: **C3-D2** (source closed, provider pending).

## 7. Retained operations and hover disposition

- **Retained:** `definition`, `references` (bounded output, path/range
  validation, read approval).
- **Hover:** DISABLED — typed `unavailable`/`hover_not_authorized` with zero
  provider dispatch and no payload. No hidden alternative raw hover route.
  Because hover is withdrawn, the parent all-three-operation ALS-04 claim
  remains D2/deferred; the reduced-scope qualification is recorded explicitly
  and the original hover obligation is deferred unless the operator separately
  accepts a reduced charter.

## 8. Evidence classification

- **REAL_PRODUCTION_SEAM:** tool, adapter, session read authority (real
  `ClineIgnoreController`), registration, incumbent policy, containment.
- **SYNTHETIC_REAL:** editor transport and provider payload.
- **NOT_EXECUTED:** S08 actual built-in TS/JS provider.

## 9. Not authorized / not done

No VSIX packaging, no operator GUI dogfood, no live enablement, no push, no
ALS-05 work, no automatic normal-profile promotion, no parent D2 rewrite.
Both feature defaults remain OFF; explicit opt-in only.
