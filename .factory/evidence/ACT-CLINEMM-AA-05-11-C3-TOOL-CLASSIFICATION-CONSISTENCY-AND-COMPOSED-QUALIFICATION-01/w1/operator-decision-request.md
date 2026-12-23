# W1 — Operator decision request (D4 escalation)

## Why a production repair was NOT made
The inconsistency is established (w1/classification-contract-discriminator.md) and the
prompt is redundant (no independent restriction/consent — the discriminator witness).
However the ONLY behavioural repair that makes the implementation match the AA-05-10
reviewed contract is to add `"inspect_json"` to `isReadTool()`. That repair:

- converts `inspect_json` from ALWAYS-ASK to AUTO-APPROVED whenever `actions.readFiles = true`
  — i.e. it CHANGES AUTHORIZATION ELIGIBILITY for operations that were previously never
  auto-approved (they always required a manual approval card), and it EXTENDS the incumbent
  readFiles auto-approval authority to a new tool.

Per the ACT contract:
- §1: "If resolving the discrepancy requires changing the authorized policy or eligibility of
  previously unapproved access, record the inconsistency and stop that change for independent
  operator review; do not make D1 contingent on weakening protection."
- §3: "Any ambiguity or change in authorization eligibility requires separate explicit operator
  review before proceeding."
- D4: "…or repair would widen incumbent authority. Preserve RED and findings; request specific
  operator decision. No policy relaxation."

There is also genuine AMBIGUITY about the intended policy semantics between two incumbent
sources: the AA-05-10 prose (seam-map) claims readFiles governance, while the shipped code and
its tests (C2 harness N8: `isToolAutoApproved("inspect_json", readFiles=true) === false`) enforce
always-ASK. The formal models (`aa0510.*.dfy`, `aa0511c1.*.dfy`) do NOT model the `inspect_json`
classification, so they do not resolve it.

Therefore: PRODUCTION_SCOPE = NONE (no production source edit). RED preserved. Escalated.

## The specific operator decision requested
Choose the authoritative intended classification for `inspect_json`:

- **Option A — readFiles-governed auto-approval (matches AA-05-10 seam-map intent).**
  Add `"inspect_json"` to `isReadTool()` in `apps/vscode/src/sdk/sdk-tool-policies.ts`,
  mirroring the `scoped_integrity_verify` precedent. Effect: under `actions.readFiles = true`,
  `inspect_json` auto-approves (publications 1 → 0); under `readFiles = false` it still ASKs.
  This is an AUTHORIZATION-ELIGIBILITY change (approval friction reduction, not resource
  access — `inspect_json` confers no access), so it requires explicit operator authorization
  before it may be executed in a successor ACT.

- **Option B — always-ASK is intended (matches shipped behaviour).**
  Correct only the metadata/prose that wrongly implies readFiles auto-approval (the
  `buildToolPolicies` "Read-class" comment; the AA-05-10 seam-map is historical evidence and
  must not be rewritten). No behavioural change; no eligibility change.

No repair is executed by this ACT under either option. Both options are recorded here so the
operator can authorize the specific follow-up.

## What changes if Option A is authorized later
- Bounded single-line addition to `isReadTool()`; no shell decision, no approval default, no
  filesystem root, no protection authority, no containment, no parser rule changed.
- Then re-execute W2 (composed measurement), W3 (Dafny/correspondence), W4 (frozen 30-row /
  107-row / predecessor regressions, SDK freshness) on the repaired subject for D1.
- Ablation for Option A: removing the `isReadTool` addition reintroduces the mismatch
  (publications back to 1).
