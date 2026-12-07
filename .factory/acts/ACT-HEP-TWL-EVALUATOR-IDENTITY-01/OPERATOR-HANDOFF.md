# ACT-HEP-TWL-EVALUATOR-IDENTITY-01 — Operator Handoff

**Terminal disposition:** `HOOK_IDENTITY_ISOLATION_QUALIFIED_HISTORICAL_CAUSE_UNPROVEN`
**Live qualification:** a separate subsequent observation (NOT performed here).
**No VSIX packaging, installation or GUI launch was performed.**

> **C1 correction notice.** This document previously claimed
> `HEP_TWL_EVALUATOR_IDENTITY_SOURCE_QUALIFIED` and asserted the historical incident's cause
> as established. The C1 review found that claim unsound: the packaged witness it relied on
> minted its own admission records instead of consuming the shipped registry, so it could not
> witness the shipped identity contract at all, and the historical unequal record/live pair is
> **not** explained by shared evaluator bytes. The disposition, the causal attribution and the
> witness below are corrected accordingly. The production repair itself is unchanged.

---

## 1. The live incident, restated

| Field | Value |
| --- | --- |
| Harness version | `4.1.26-bb11cc017` |
| Incident | `manual-incident-mxcm7yfu-1-mdwy8y` |
| Symptom | BOTH TWL renewal proposals refused AT ADMISSION; evaluation never executed |
| Recorded evaluator digest prefix | `159bf2285ab9` |
| Live evaluator digest prefix | `6c28d46b4797` |

## 2. Causal attribution — CORRECTED

Three distinct questions must not be conflated. Here is what the evidence establishes for each.

### 2.1 Hook identity isolation — ESTABLISHED, and independently required

`computeEvaluatorArtifactIdentity()` (`sdk/packages/policy-host/src/artifacts.ts`) took **no hook
parameter**. Its closure digest covers `worker.mjs` + `schemas.json` + the whole
`@marcbachmann/cel-js` package, so it was a property of the **BYTES ALONE**. Two hooks that run
the same bytes therefore shared ONE evaluator identity.

The incumbent trust contract requires the opposite. `sdk/packages/policy-host/src/admission.ts`
already dispatches **per hook** for the sibling identities:

- `verificationDomainIdentityFor(hook)` — the compaction hook's domain is the PRODUCTION domain;
  the TWL hook's is the TWL domain (`twl-allocation.ts`). They are never interchanged.
- `invariantContractIdentityFor(hook)` — dispatch by EXACT hook identity, because the
  predecessor's two-way branch bound every non-`compactionProduction` hook to the SYNTHETIC
  compaction invariant (the defect `ACT-CLINEMM-TWL-HOOK-GUARD-01` repaired, commit
  `c2d228476`).

`verifyAdmission()` then compares `record.evaluatorArtifactDigest` against
`live.evaluatorArtifactDigest`. So the incumbent contract ALREADY establishes that a hook's
admission is bound to identities that belong to THAT hook — the evaluator artefact identity was
the one remaining identity in the record that was not hook-scoped. `liveIdentities()` called
`computeEvaluatorArtifactIdentity(...)` without the hook, so **the hook that FORMS the comparison
was never part of the identity being compared**.

**Necessity: independently required by the incumbent trust contract.** A per-hook verification
domain, a per-hook invariant contract and a per-hook `hook_mismatch` check, combined with a
byte-only evaluator identity, mean that a record minted for one hook could be satisfied by an
evaluator identity belonging to another hook. Hook binding closes exactly that gap, and it is
required by the contract the module already documents in its own header
("An admission is a BINDING between a policy and every identity it depends on").

---

### 2.2 Packaged artifact identity conservation — ESTABLISHED

With the repair, the SHIPPED registry conserves identity for both hooks:

```
dist/runtime-assets/hep-twl-allocation-shadow/registry/twl-allocation-shadow-v1.admission.json
  -> twlAllocationProduction  78e27f38f903…
dist/runtime-assets/hep-compaction-shadow/registry/compaction-shadow-v1.admission.json
  -> compactionProduction     b0f7bd61a495…      (was: both 159bf2285ab9)
```

The SHIPPED record's `evaluatorArtifactDigest` now EQUALS the LIVE identity the incumbent
production host derives from the SHIPPED bytes, for both hooks.

### 2.3 Historical installed-runtime mismatch — CAPTURE_INSUFFICIENT

**Shared evaluator bytes producing EQUAL closure digests does NOT explain the historical UNEQUAL
record/live pair.** Probed directly over the shipped bytes:

```
incumbent (no hook) closure over the shipped bytes = 159bf2285ab9…
incident RECORDED prefix                          = 159bf2285ab9
incident LIVE prefix                              = 6c28d46b4797
```

The RECORDED prefix is EXACTLY what the incumbent live derivation yields for these bytes. A
record/live pair of that shape therefore cannot arise from two hooks sharing bytes: it requires
the **INSTALLED** runtime to have derived a DIFFERENT closure than this checkout's bytes — an
installed-runtime mismatch. No committed revision of the worker/schema, and no worker/schema
byte set present in the tree, hashes to `6c28d46b4797…`.

**The historical cause is therefore CAPTURE_INSUFFICIENT.** This ACT does **not** claim that
adding hook binding explains or repairs that installed-runtime mismatch, and no such claim is
made in any witness or in the code.

| Question | Status |
| --- | --- |
| Hook identity isolation | ESTABLISHED, independently required by the incumbent trust contract |
| Packaged artifact identity conservation | ESTABLISHED for both hooks |
| Historical installed-runtime mismatch (the `159bf2285ab9` / `6c28d46b4797` pair) | **CAPTURE_INSUFFICIENT** — cause not recoverable |

### 2.4 Why the earlier evidence was unsound

The packaged witness this ACT previously carried **minted its own admission records** into a temp
registry (`createAdmissionRecord(...)` + `writeFileSync(...)`) and then asserted against that
temp registry. Such a record is a DIFFERENT artefact from the one the build ships. Two
consequences:

1. It could not witness the shipped identity contract at all.
2. It could not discriminate the repair: with the incumbent sources it still passed, because the
   hook was threaded only into its own minting path.

Separately, `apps/vscode` resolves `@cline/policy-host` through package `exports` to the BUILT
`dist/index.js`, NOT to `src/`. A "stash the sources and re-run" probe is therefore only valid if
the dist is REBUILT from the stashed sources; otherwise it silently exercises the previously
built bundle.

**The real production admission seam** (the one the incident failed at):

```
TrustedPolicyHost.observe()/decide()
  -> admitPolicy(registry, source, hook, this.liveIdentities())
      -> verifyAdmission()  compares record.evaluatorArtifactDigest vs live.evaluatorArtifactDigest
```

## 3. The correction (smallest, hook-bound, no bypass)

The hook identity is now **INSIDE the closure digest** as a canonical closure entry named
`hook-binding`, whose own digest is over the hook identity string. It is therefore covered by
the same digest computation and **cannot be forged independently of the bytes it binds**. Two
hooks running the same bytes now differ by exactly the hook.

Changed surfaces:

| File | Change |
| --- | --- |
| `sdk/packages/policy-host/src/artifacts.ts` | `computeEvaluatorArtifactIdentity` accepts `hook?`; adds the `hook-binding` closure entry. A caller naming no hook keeps the historical unbound digest. |
| `sdk/packages/policy-host/src/admission.ts` | `createAdmissionRecord` mints over `hook: input.hook`. |
| `sdk/packages/policy-host/src/host.ts` | the host derives its LIVE identity with `hook: this.hook`. |
| `sdk/packages/policy-host/bun.mts` | the build mints each packaged subject's approval over ITS OWN hook. |
| `sdk/packages/policy-host/scripts/run-policy-verification.ts` | the compaction receipt binds the compaction hook's closure. |
| `sdk/packages/policy-host/scripts/run-twl-allocation-policy-verification.ts` | the TWL receipt binds the TWL hook's closure. |
| `sdk/packages/policy-host/tests/approved-subject.test.ts` | the live-identity helper is hook-bound, matching the build. |
| `sdk/packages/policy-host/policies/*.json` | the operator-approved subjects and verification receipts are regenerated for the hook-bound identities. |

**Constraint compliance:** no digest-check bypass (the comparison is untouched and still
decides); no shared identity substitution (each hook derives its OWN); no effective policy
authority expansion (the TWL hook remains shadow-only — `CANDIDATE_OBSERVED`, `applied: false`,
`decision: USE_DEFAULT`); no new experimental infrastructure (the correction is inside the
existing identity primitive); no unrelated TWL or compaction repair.

## 4. RED / GREEN evidence

### RED — the defect, at the PACKAGED seam, over the SHIPPED registry

**The packaged witness now consumes the ACTUAL shipped admission registry.** The C1 correction
replaced the predecessor witness, which minted its own records into a temp registry and therefore
could not witness the shipped identity contract.

The discriminator: stash this ACT's policy-host source changes, **REBUILD** the policy-host
`dist` (mandatory — `apps/vscode` resolves `@cline/policy-host` through package `exports` to the
built `dist/index.js`, not to `src/`), and re-run the packaged witness:

```
$ git stash push -- sdk/packages/policy-host/src/{artifacts,admission,host}.ts
$ (cd sdk/packages/policy-host && bun run build)      # 'hook-binding' count in dist/index.js -> 0
$ (cd apps/vscode && bun x vitest run --config vitest.config.ts \
     src/sdk/__tests__/task-work-ledger.twl-evaluator-identity01.test.ts)

 ❯ src/sdk/__tests__/task-work-ledger.twl-evaluator-identity01.test.ts (4 tests | 4 failed)
AssertionError: expected '159bf2285ab939b6707fe220dfe1780f4a6f3…'
                not to be '159bf2285ab939b6707fe220dfe1780f4a6f3…'
 ❯ …:321   (the two hooks must not share one evaluator identity)

AssertionError: expected 'evaluator_artifact_mismatch' to be 'verification_domain_mismatch'
 ❯ …:337   (stale/modified identity still fails closed)

 Test Files  1 failed (1)
      Tests  4 failed (4)
```

Against the incumbent sources the SHIPPED record's hook-bound identity (`78e27f38f903…`) does not
match the incumbent live derivation (`159bf2285ab9…`, unbound), so the SHIPPED TWL policy is
refused at the artefact check before evaluation — which is exactly the incident's failure shape,
now reproduced against the real shipped registry rather than a synthetic one.

> **Note on the earlier RED.** The predecessor's RED quoted
> `expected '159bf2285ab9…' not to be '159bf2285ab9…'` at the SOURCE level. That observation is
> still valid for the source-level witness, but it does NOT establish the packaged contract: the
> incumbent's own live closure over these bytes IS `159bf2285ab9…`, so the same-bytes property
> cannot explain the historical UNEQUAL pair. See §2.3.

**Fail-closed at the build seam** (independent confirmation that the operator approval is not
bypassed) — with the fixes stashed, `bun run build` refuses to mint:

```
the packaged subject compaction-shadow-v1 is NOT the operator-approved subject:
receipt_binding_mismatch (the verification receipt binds admission record 6d05d719f071,
the live bytes mint a62b854966cc); refusing to mint an admission.
```

### GREEN — the correction

```
sdk/packages/policy-host:  bun run test
  ✓ tests/approved-subject.test.ts (7 tests)
  ✓ tests/policy-host.test.ts (12 tests)
  ✓ tests/twl-evaluator-identity01.test.ts (7 tests)
  ✓ tests/twl-hook-guard.test.ts (8 tests)
  Test Files  4 passed (4)      Tests  34 passed (34)
```

### GREEN — the PACKAGED extension seam, over the SHIPPED registry

```
apps/vscode:  bun x vitest run --config vitest.config.ts \
                src/sdk/__tests__/task-work-ledger.twl-evaluator-identity01.test.ts
  ✓ src/sdk/__tests__/task-work-ledger.twl-evaluator-identity01.test.ts (4 tests) 168ms
  Test Files  1 passed (1)      Tests  4 passed (4)
```

The four packaged cases are, in order:

1. the TWL policy is ADMITTED and EVALUATED under the **SHIPPED** record, with the shipped
   record's `evaluatorArtifactDigest` EQUAL to the live identity, and shadow authority intact
   (`applied === false`, `decision === "USE_DEFAULT"`);
2. the COMPACTION policy stays ADMITTED and evaluated under its **SHIPPED** record;
3. the two hooks derive DISTINCT identities, and the SHIPPED records agree with that split;
4. stale or modified live identities still FAIL CLOSED.

The packaged registry now carries **distinct** identities:

```
twlAllocationProduction -> 78e27f38f903
compactionProduction    -> b0f7bd61a495      (was: both 159bf2285ab9)
```

## 5. Conservation proofs (the four required invariants)

| # | Requirement | Where it is proved | Result |
| --- | --- | --- | --- |
| 1 | A TWL advisory is ADMITTED, EVALUATED and ACCEPTED under the TWL hook's OWN identity, **against the SHIPPED registry** | packaged witness "admits and EVALUATES the TWL policy under the SHIPPED record, with the shipped identity equal to the live identity"; source-level witness "admits, evaluates and ACCEPTS a valid TWL advisory…" | GREEN — `candidate === "RECOMMEND_BLOCKER_ESCALATION"`, `disposition === "CANDIDATE_OBSERVED"` |
| 2 | The **ACTUAL NEW compaction-bound identity** CANNOT authorize a TWL evaluator | source-level witness "does NOT admit a TWL policy whose record binds the COMPACTION hook's OWN (hook-bound) identity" | GREEN — refused with `evaluator_artifact_mismatch` |
| 3 | The **LEGACY unbound-identity** rejection is retained as a SEPARATE witness | source-level witness "still refuses the LEGACY unbound-identity record for the TWL hook" | GREEN — refused with `evaluator_artifact_mismatch` |
| 4 | Stale or MODIFIED verification identities still FAIL CLOSED | packaged witness "FAILS CLOSED when the live identity is stale or modified"; source-level witness "FAILS CLOSED when the recorded verification identity is stale or modified" | GREEN — modified closure -> `evaluator_artifact_mismatch`; modified domain -> `verification_domain_mismatch` |
| 5 | Compaction behaviour and the TWL hook's SHADOW-ONLY authority are PRESERVED | `twl-hook-guard.test.ts` (8 tests, incl. the WHOLE 256-state TWL domain through the trusted host) + the packaged witness's `applied === false` / `decision === "USE_DEFAULT"` assertions + the packaged "keeps the COMPACTION policy admitted and evaluated under the SHIPPED record" case | GREEN — 34/34; the TWL hook still never becomes the effective decision |

**Admission is NOT weakened.** Two distinct identities are refused by TWL admission — the new
hook-bound compaction identity AND the legacy unbound identity — and both refusals are witnessed
separately. The digest comparison itself is untouched: `verifyAdmission()` still compares
`record.evaluatorArtifactDigest` against `live.evaluatorArtifactDigest` and still decides.

## 6. Canonical source qualification gates

| Gate | Command | Result |
| --- | --- | --- |
| policy-host typecheck | `bun run typecheck` (sdk/packages/policy-host) | clean |
| policy-host lint | `biome lint --diagnostic-level=error` over the 8 changed/new files | clean |
| vscode lint | `bun run lint` (apps/vscode, 3760 files) | clean |
| vscode typecheck | `bun x tsc --noEmit` (apps/vscode) | clean |
| SDK build | `bun run build` (sdk/packages/policy-host) | clean |
| Extension build | `bun esbuild.mjs` (apps/vscode) | clean |

> One pre-existing biome lint error exists in `sdk/packages/policy-host/scripts/run-isolation-witnesses.ts:147`
> (`useIterableCallbackReturn`). It is **not** in this change's diff (`git diff` on that path is
> empty) and was left untouched.

### Regression — the single differing failure, resolved by a targeted probe

The differing regression is `apps/vscode/src/sdk/__tests__/background-completion-barrier01.bcb01.test.ts`,
2 failures (BCB-INT-01, BCB-INT-02), both:

```
SyntaxError: JSON Parse error: Unexpected identifier "Command"
 ❯ …:867   const jobId = JSON.parse(runResult[0]?.result ?? "{}").jobId as string
 ❯ …:942   const jobId = JSON.parse(runResult[0]?.result ?? "{}").jobId as string
```

The two cases `JSON.parse` a LIVE `run_commands` shell result; in this environment the harness
returns a textual shell result, not JSON, so the parse fails before the assertion under test.

**Resolved as PRE-EXISTING and UNRELATED to this ACT** by a targeted probe (no broad suite
rerun): this ACT's entire policy-host change set was stashed, the policy-host `dist` was REBUILT
from pristine HEAD sources, and the file was re-run in isolation:

```
WITH this ACT's changes   : Test Files  1 failed (1) | Tests  2 failed | 12 passed (14)
AT PRISTINE HEAD (stashed) : Test Files  1 failed (1) | Tests  2 failed | 12 passed (14)
```

Identical failure count and identical failure identity with and without the repair. The failure
is an environment/harness artifact, not a regression introduced by this change, so **no baseline
witness was added** — a baseline would only mask an environment condition that is not this ACT's
debt. The tree was restored to the repaired state afterwards (`dist` rebuilt, `hook-binding`
present).

### Binary classification of `src/artifacts.ts` — resolved

`git diff` reports `Bin 9521 -> 10553 bytes` for `sdk/packages/policy-host/src/artifacts.ts`.
The cause is **2 raw NUL bytes** (0x00) at byte offsets 6970 and 6986, both on line 171:

```ts
const canonical = entries.map((entry) => `${entry.path}\u0000${entry.sha256}\u0000${entry.bytes}`).join("\n")
```

The `\u0000` field separators are written as LITERAL NUL BYTES in the file, not as the
six-character escape sequence, and Git's binary heuristic treats a file containing NUL as binary.
This is **pre-existing, not introduced by this ACT**: the HEAD revision of the same file contains
**232** NUL bytes and `git show HEAD:… | file -` also reports `data`. The change REDUCED the NUL
count from 232 to 2 but did not eliminate it, so the file remains binary-classified.
`git diff --text` renders the change correctly as a textual diff — that is how it was obtained and
reviewed.

The digest is unaffected: the NUL is a field separator inside the canonical listing that is
itself hashed, so it is part of the digested preimage by construction.

**Canonical digest construction and determinism.** Closure entries = `worker.mjs`,
`schemas.json`, `cel/<rel>` for every file of the RESOLVED `@marcbachmann/cel-js` package root,
plus the `hook-binding` entry when a hook is named -> sorted by path -> `"path\0sha256\0bytes"`
joined by `\n` -> SHA-256. Determinism holds: the listing is sorted, the package root is
RESOLVED rather than assumed, and the digest depends only on the bytes plus the hook string.

**Compatibility preserved only where justified.** A caller that names NO hook keeps the historical
unbound digest (no `hook-binding` entry), so the pre-existing unbound callers
(`run-measurements.ts`, `run-admission-witnesses.ts`, `run-boundary-witnesses.ts`,
`run-executable-identity-witnesses.ts`, `twl-hook-guard.test.ts`) are unaffected. Every
hook-scoped caller (`bun.mts` build, both verification scripts, `createAdmissionRecord`,
`TrustedPolicyHost.liveIdentities`) now derives the SAME hook-bound identity.

## 7. Operator handoff — what the operator must do next

Live qualification was deliberately **not** performed here (no VSIX packaging, no install, no
GUI launch). To complete the live observation:

1. **Rebuild and install** the extension from this source HEAD
   (`bun run build:sdk` at the repo root, then `bun run package` in `apps/vscode`).
2. **Confirm the packaged identities differ** before installing — the extension's registry must
   carry two distinct evaluator digests:
   ```
   apps/vscode/dist/runtime-assets/hep-twl-allocation-shadow/registry/twl-allocation-shadow-v1.admission.json
     -> twlAllocationProduction  78e27f38f903…
   apps/vscode/dist/runtime-assets/hep-compaction-shadow/registry/compaction-shadow-v1.admission.json
     -> compactionProduction     b0f7bd61a495…
   ```
   If both still read `159bf2285ab9…`, the build did not pick up the correction.
3. **Re-run the TWL renewal proposals** that the incident refused, and confirm the guard
   disposition is no longer `record 159bf2285ab9, live 6c28d46b4797`, and that the evaluation
   IS executed (the incident's own two proposals must reach evaluation).
4. **Confirm shadow-only authority is unchanged** in the live flight recorder: the TWL
   observation must be recorded as an OBSERVATION, never as an applied decision, and the
   allocation decision must remain the incumbent's.

### Expected live observation

With the correction installed, the TWL host derives the TWL hook's own closure
(`78e27f38f903…`), the packaged TWL admission record binds that same identity, and the
proposals are admitted and evaluated. The compaction hook's identity is unchanged in meaning —
only re-derived under its own binding (`b0f7bd61a495…`) — and its policies, guards and
admission semantics are untouched.

## 8. Files changed

```
 M .factory/acts/ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01/POLICY-VERIFICATION-RECEIPT.json
 M sdk/packages/policy-host/bun.mts
 M sdk/packages/policy-host/policies/compaction-shadow-v1.approved-subject.json
 M sdk/packages/policy-host/policies/compaction-shadow-v1.verification-receipt.json
 M sdk/packages/policy-host/policies/twl-allocation-shadow-v1.approved-subject.json
 M sdk/packages/policy-host/policies/twl-allocation-shadow-v1.verification-receipt.json
 M sdk/packages/policy-host/scripts/run-policy-verification.ts
 M sdk/packages/policy-host/scripts/run-twl-allocation-policy-verification.ts
 M sdk/packages/policy-host/src/admission.ts
 M sdk/packages/policy-host/src/artifacts.ts
 M sdk/packages/policy-host/src/host.ts
 M sdk/packages/policy-host/tests/approved-subject.test.ts
?? .factory/acts/ACT-HEP-TWL-EVALUATOR-IDENTITY-01/OPERATOR-HANDOFF.md
?? apps/vscode/src/sdk/__tests__/task-work-ledger.twl-evaluator-identity01.test.ts
?? sdk/packages/policy-host/tests/twl-evaluator-identity01.test.ts
```

> Note: `sdk/packages/policy-host/policies/twl-allocation-shadow-v1.verification-receipt.json`
> additionally has its `workItem` field re-serialised from the escaped `—` to the literal `—`
> by the receipt writer; it is a serialization normalisation of the same string, not a content
> change.

`.factory/evidence/act-seatbelt-yolo-approval-friction-recon01/inventory.summary.md` is also
modified in the working tree; that file is **not** part of this ACT and was not touched here.

### Receipt classification (ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01)

| Artefact | Classification | Action |
| --- | --- | --- |
| `.factory/acts/ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01/POLICY-VERIFICATION-RECEIPT.json` | **required mutable generated mirror** — `sdk/packages/policy-host/scripts/run-policy-verification.ts` writes it by default (`writeFileSync(outPath, …)`, default `outPath` = this path), and it is regenerated from the live policy/evaluator identities | regenerated (closure digest, `hook-binding` entry, admission-record digest and receipt identity updated) |
| `sdk/packages/policy-host/policies/compaction-shadow-v1.verification-receipt.json` | required mutable generated mirror (written by `run-policy-verification.ts`) | regenerated |
| `sdk/packages/policy-host/policies/twl-allocation-shadow-v1.verification-receipt.json` | required mutable generated mirror (written by `run-twl-allocation-policy-verification.ts`) | regenerated |
| `sdk/packages/policy-host/policies/twl-allocation-shadow-v1.verification-receipt.pre-hook-guard-repair.json` | **frozen historical evidence** (created by `c2d228476`) | **PRESERVED UNCHANGED** |
| `sdk/packages/policy-host/policies/*.approved-subject.json` | operator-approved manifests whose `evaluator.closureDigest` and `verificationReceipt.receiptIdentity` must track the generated receipts | regenerated |

### C1 changes relative to the recovered implementation

Only the following were changed in the C1 correction; the production repair itself is unchanged:

- `apps/vscode/src/sdk/__tests__/task-work-ledger.twl-evaluator-identity01.test.ts` — **rewritten**.
  The predecessor minted its own admission records into a temp registry and asserted against
  that temp registry; it therefore could not witness the shipped identity contract, and it could
  not discriminate the repair. The corrected witness reads the SHIPPED registry directory
  (`dist/runtime-assets/<shadow>/registry/*.admission.json`) and resolves the SHIPPED record
  through the incumbent production host construction path
  (`new TrustedPolicyHost({ registry, hook, workerPath, schemaPath })`, as in
  `apps/vscode/src/sdk/hep-twl-allocation-shadow.ts:1349` and
  `apps/vscode/src/sdk/hep-compaction-shadow.ts:1179`). It mints **no** record and substitutes
  **no** identity provider in any positive case.
- `sdk/packages/policy-host/tests/twl-evaluator-identity01.test.ts` — **two conservation cases
  added**: the rejection of the ACTUAL NEW compaction-bound identity by TWL admission, and the
  LEGACY unbound-identity rejection retained as a SEPARATE witness.
- this document — causal attribution corrected (§2) and the disposition corrected.

**No production change was added merely because a new test asserts it.** The hook binding was
retained because it is independently required by the incumbent trust contract (§2.1), and its
necessity is demonstrated by the discriminating probe in §4, not merely by the presence of a
test.
