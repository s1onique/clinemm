# 80 - Architectural retrospective (HRE-02)

## What survived

The architectural investments that survived are **decision boundaries**, not frameworks:

- Darwin Seatbelt containment (`seatbelt-profile.ts`) plus host authorization
  (`session-auto-approval.ts`) - two independent layers, both live.
- The TWL kernel (48 modules) - obligation selection, settlement and verification receipts.
- The Elm **policy kernels** - four of them are imported by production coordinators today.
- The background-notify settlement chain - terminal observation, settlement, coalescence.
- The dogfood feature registry - one activation authority for every experimental switch.

## What did not survive, and why that is fine

- The general E9 effect interpreter: `EFFECT_EXECUTION_ENABLED` is still `false`. The SDK
  runtime took over effect execution. The stub is now a **dormant candidate**, not a plan.
- The E7 webview cutover: never performed; the webview reads projections, which is a legitimate
  architecture in its own right.
- APPVERIF as a named family: absorbed into TWL host verification.

## What this says about the next thousand commits

1. **Prefer seams to frameworks.** Every framework-shaped initiative (E7/E9) stalled; every
   seam-shaped initiative (barrier, notify authority, task header) shipped and stayed.
2. **Factory involvement is the largest single domain (1,692 of 3,027 path touches) yet its
   process-only share is only 204 commits.** The machinery is mostly attached to real work, which
   is the healthy shape - but it is also the place where documentary duplication accumulated.
3. **Correction is the dominant purpose (955 of 3,027 fork commits are REPAIR, 253
   REGRESSION_REPAIR).** That is an upper bound (see 11-classification-sensitivity.json), but even
   the lower part of it says the expensive thing here is rework at boundaries, not new features.
