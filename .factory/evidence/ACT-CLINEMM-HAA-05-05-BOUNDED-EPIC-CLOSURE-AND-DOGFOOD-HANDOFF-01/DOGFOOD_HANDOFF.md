# DOGFOOD_HANDOFF — HAA-05 bounded first tranche (operator-owned)

ACT_ID=ACT-CLINEMM-HAA-05-05-BOUNDED-EPIC-CLOSURE-AND-DOGFOOD-HANDOFF-01
Bound to QUALIFYING_HEAD/TREE=1abab4b4751011423a015f19221881623fac84d4 / b171b06fb91e68f21a0d789c8995c047b09c3494
This document authorizes NO live activity. It is a checklist for a separately admitted operator dogfood session. No live memory/model/provider traffic, no external memory access, no installation, no VSIX packaging was performed or is authorized by this ACT.

## 1. Activation (from the actual current feature registry)

Registry: `apps/vscode/src/sdk/dogfood-feature-profile.ts` (`DOGFOOD_FEATURE_REGISTRY`); production activation seam: `apps/vscode/src/sdk/dogfood-feature-activation.ts` (`applyDogfoodFeatureActivationProfile`, called from `apps/vscode/src/extension.ts`). Precedence is frozen: an explicit operator override wins over the profile default in either direction; the profile only fills the ABSENT case.

### 1a. myc recall provenance
- Feature id: `myc-recall-provenance` (`MYC_RECALL_PROVENANCE_FEATURE_ID`).
- Classification: `DOGFOOD_DEFAULT_ON_QUALIFIED`; `behaviour: CHANGES`; `authorityImpact: NONE`.
- Defaults: `stableDefault: false`, `dogfoodDefault: true`, `dogfoodOnly: false`.
- Operator override env var: `CLINEMM_MYC_RECALL_PROVENANCE` (explicit `disable` in dogfood wins and is never re-armed by a later default).
- Verify in the dogfood session: the effective state resolves ON by dogfood default; an explicit override flips it; the OFF path conserves the incumbent (absent) metadata byte-for-byte.
- The source classification (`recalled_background_data`) and the final-request observation are OBSERVATIONAL — `authorization: none`. They are NOT permission grants and authorize nothing.

### 1b. extension hook admission
- Feature id: `host-mediated-extension-hook-admission`.
- Classification: `EXPLICIT_OPT_IN`; `behaviour: CHANGES`; `authorityImpact: SECURITY_OR_AUTHORITY`.
- Defaults: `stableDefault: false`, `dogfoodDefault: false`, `overrideEnvVar: null`. Justified exclusion: the route is authority-bearing and requires SEPARATE operator authority supplied as host configuration (`extensionHookAdmission` policy).
- Verify: dogfood default stays OFF; with no operator policy the incumbent LEGACY composition route is conserved byte-for-byte; a manifest declaration alone never admits; only an explicit operator grant admits the `afterTool` result-transformation contribution. Do NOT make a blanket grant and do NOT automatically migrate legacy plugins. Other hook stages and the host's own `config.hooks` are untouched.

### 1c. sanitized capture
- Writer: `recordProviderRequestCapture` (`sdk/packages/llms/src/providers/provider-request-capture.ts`); observation: `observeRecallProvenanceAtFinalRequest` (`sdk/packages/llms/src/providers/recall-provenance-observation.ts`).
- Capture output directory (existing, supported): `CLINE_CAPTURE_DIR` if set, else `${CLINE_DATA_DIR}/provider-request-captures` (capture disabled when neither is set). Cleanup toggle: `CLINE_CAPTURE_CLEANUP=off` disables cleanup.
- Stages: `ai_sdk_prompt` | `wire_request`.
- Expected classifications (closed vocabularies):
  - `presence`: `observed` | `absent` | `changed` | `ambiguous` | `unknown`.
  - `availability`: `complete` | `partial` | `unavailable` (and record availability `none` when there is no metadata: `no_observation`).
  - `revisionVerified`: true only when the observed contribution digest matches the record.
- Definitive `absent`/`ambiguous`/`observed`/`changed` require `complete` inspection of the SUPPORTED typed representation (`messages` array). `incomplete` (>4096 leaves) or `unsupported` representation ⇒ `presence: "unknown"`, `revisionVerified: false`, `availability: "unavailable"`. No promotion from retained metadata.
- Exact evidence scope: counts, enums, host-owned ids and SHA-256 digests ONLY. No raw recall text, no absolute path, no credential. Do not surface raw memory or credentials when inspecting captures.

## 2. Representative dogfood workload (operator-admitted session)
Run a small ordinary engineering workload on a benign repository with an authorized, benign `myc prime` recall (non-sensitive content). Compare:
- observed recall availability (complete/partial/unavailable);
- request association — the observation is bound to the actual final-request boundary (`preparationRequestId`, `sessionId`, `recallId`, `occurrenceTs`), not to a later filesystem state;
- first-contribution cardinality (the prime packet contributes once on the first `beforeModel`; repeat/later iterations contribute 0);
- unknown rate (count of `presence: "unknown"` observations — expected to rise only when the representation was genuinely incomplete/unsupported, never from a truncated inspection);
- unaffected incumbent behavior (with the capability OFF, the incumbent envelope/requests/capture record are byte-for-byte conserved).

## 3. Artifact identity requirements for later operator packaging (NOT produced here)
When the operator later packages a VSIX, record for that artifact: source HEAD + tree (from `git rev-parse HEAD` and `git rev-parse HEAD^{tree}`), `version` (package.json), artifact path, byte size, SHA-256, and the installed identity reported by the host. This ACT produces no artifact and claims none.

## 4. Honest nonclaims
Source qualification does not establish performance benefit, model adherence, provider serializer/wire receipt, or live backend behavior. See `EPIC_CLOSURE.md` §W4 for deferred guarantees and reopen conditions.
