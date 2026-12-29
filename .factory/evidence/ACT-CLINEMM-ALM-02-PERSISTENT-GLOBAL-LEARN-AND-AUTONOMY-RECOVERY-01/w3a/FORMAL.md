# W3a/W3b — ALM-02 Dafny successor contract, verification, audit, 12 mutants

Date: 2026-12-30 · dafny 4.11.0 (`/run/current-system/sw/bin/dafny`).

## Artifacts

| File | Role |
| --- | --- |
| `tools/formal-verification/verification/alm02.global-learn-lifecycle.dfy` | ALM-02 successor model (includes `alm01c2.receiving-consent.dfy` → `alm01c1.learn-admission.dfy` unchanged; the admission predicate reuses the C1 `Selector` directly, so C1/C2 capability+start predicates remain the authority contract) |
| `tools/formal-verification/verification/alm02.global-learn-lifecycle.harness.dfy` | Witness-trace harness: positive (P01/P02/P03/P05) and negative (N01–N05, N07, N09, N10) traces derived from the model transition functions |

Canonical digests (identical before and after the mutation campaign):

* model `789d8ec1d5a3ddad42b3fa51713541da670cd76ad34601dcd0c0896274bf4156`
* harness `7c835ca1c21b1bc649819be3e627dbb0d7afed47527efa1e264bdceec743a7db`

## What is modelled (finite actual state machine)

* `Pref(enabled, revision)` — persistent global preference; `DefaultPref()`,
  `Enable`/`Disable` (trusted operator writes only), `UntrustedWrite` (no
  effect), `FailedWrite` (no effect).
* `Task(pref, sessionId, liveSession, override, generation, hasBinding,
  bindingDigest, confirmations)` with `Hydrate`, `BeginTask`, `Bind`, `Rebind`,
  `Complete`/`Cancel`, `Reboot`, `TurnOff`, `TurnOn`, `Aba`, `ReplaceOwner`.
* `Admit(t, f, owner, capDigest, tokenGen)` — the positive decision: global
  preference ON, `all-learn` override, live owner, current binding, exact
  capability digest, un-stale generation (`tokenGen == generation`), and the
  C1 `Selector(f) == LearnAdmitted` (which is where the incumbent protections,
  supported route, backend availability and evidence reservation come from).

## Verification (canonical bytes, after the mutation campaign)

```
$ dafny verify tools/formal-verification/verification/alm02.global-learn-lifecycle.dfy
Dafny program verifier finished with 50 verified, 0 errors

$ dafny verify tools/formal-verification/verification/alm02.global-learn-lifecycle.harness.dfy
Dafny program verifier finished with 19 verified, 0 errors

$ dafny audit …alm02.global-learn-lifecycle.dfy
Dafny auditor completed with 0 findings
$ dafny audit …alm02.global-learn-lifecycle.harness.dfy
Dafny auditor completed with 0 findings
```

## W3b — 12 semantic mutants, isolated copies only

The canonical files were NEVER mutated: each mutant was applied to a
byte-identical copy under `.factory/tmp/alm02-mutants/Mxx/` (with the C1/C2
include closure copied alongside). All 12 were killed with a genuine
postcondition failure (exit 4), not a parse error:

| Mutant | Mutation | Result |
| --- | --- | --- |
| M01 default enabled | `DefaultPref()` → `Pref(true, 0)` | exit=4 errors=2 (first at `DefaultOff`, line 147) |
| M02 non-operator write accepted | `UntrustedWrite` → `Pref(true, rev+1)` | exit=4 errors=1 (line 157) |
| M03 completion consumes preference | `Complete` → `Task(Disable(t.pref), …)` | exit=4 errors=2 (line 176) |
| M04 restart loses persisted enabled | `Reboot` → `Task(DefaultPref(), …)` | exit=4 errors=3 (line 176) |
| M05 automatic binding requires confirmation | `Bind` adds `&& t.confirmations > 0` | exit=4 errors=6 (line 197) |
| M06 admission without current binding | `Admit` drops `t.hasBinding &&` | exit=4 errors=1 (line 221) |
| M07 foreign owner accepted | `Admit` drops `t.liveSession == owner &&` | exit=4 errors=1 (line 227) |
| M08 global OFF ignored | `Admit` drops `t.pref.enabled &&` | exit=4 errors=1 (line 233) |
| M09 ABA/stale generation accepted | `Admit` drops `tokenGen == t.generation &&` | exit=4 errors=1 (line 253) |
| M10 altered per-entry capability admitted | `Admit` drops `t.bindingDigest == capDigest &&` | exit=4 errors=1 (line 266) |
| M11 protected/non-eligible/unsupported admitted | `Admit` `Selector(f) == LearnAdmitted` → `true` | exit=4 errors=5 (line 280) |
| M12 missing reservation still suppresses | `Admit` `Selector(f) == LearnAdmitted` → `Selector(f) != Protected` | exit=4 errors=4 (line 280) |

Raw campaign output: `.factory/tmp/alm02-mutants/RESULTS.txt` (reproduced above;
the temp workspace is not part of the commit).

### One bounded proof correction (permitted, documented)

The FIRST campaign run left **M09 alive** (exit=0): the stale-generation guard
was masked because `Aba` and `Complete` also clear `hasBinding`, so the
stale-token lemmas were discharged by another conjunct. This was a genuine
non-vacuity defect in the obligation, not a weakened mutant. Correction added a
`Rebind(t, digest)` transition (the production `rebindGlobalLearnEnvelope`:
generation advances AND a fresh binding for the new envelope is made) plus

* `StaleTokenRejectedAfterRebind` — a token captured before the re-bind is
  rejected although a valid current binding exists (generation is the
  independent guard), and
* `RebindAdmitsWithFreshGeneration` — the FRESH token after the re-bind is
  admitted (the guard blocks stale tokens, not every token).

After the correction the full 12-mutant roster was re-run unchanged and all 12
were killed; the canonical bytes were then re-verified (50/19 verified, 0
errors) and re-audited (0 findings), with digests identical before/after.

## Honest scope limits

* STRUCTURAL SEMANTIC CONSERVATION only: no OS sandbox kernel, no real hashing,
  no persistence I/O, no wall-clock timing, no webview, no network.
* The inherited C1/C2 models and their historical receipts are unchanged; no
  predecessor evidence was regenerated.
* This is W3a/W3b only. W3c (compiled executable correspondence + sensitivity
  controls) is a separate obligation and is NOT claimed here.
