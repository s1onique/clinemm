# Operator decision brief — "Why our own harness?" (pin-bound, static source only)

Pins: ClineMM clinemm-current 20a7e051 / 05bc7738 (active); OpenCode v2.6.6 bd15a6c1 / 2ecf21f6 (stable).
All statements are static source comparison (STATIC_PRODUCTION_PATH), not runtime, security, quality or cost evidence.
No overall superiority claim is made.

## 1. Which ClineMM control/evidence mechanisms actually differ, on which route, with what scope?
- Host OS execution sandbox selector (cm.sandbox, CLINEMM_ONLY): apps/vscode/src/sdk/sandbox-policy.ts
  resolveExperimentalSandboxMode is secure-by-default on darwin (seatbelt-experimental) with explicit break-glass
  `CLINEMM_EXPERIMENTAL_SANDBOX=off` and rejection of unsupported platforms/values; consumed by command-job-manager.ts.
  No OpenCode OS-backed execution sandbox located at v2.6.6. Scope: static selector design only; no escape or
  isolation effectiveness claim, and the dogfood feature registry separately records an explicit classification.
- Provider request capture (cm.capture.provider, CLINEMM_ONLY): provider-request-capture.ts is an observation point
  in the LLM transport with attribution, exported via provider-request-capture-export.ts and gated by the dogfood
  profile (public default OFF). No OpenCode production provider capture located (http-recorder is test-only).
  Scope: observes the model-facing payload; does not guarantee exact correspondence; no real provider data collected.
- Request-bound instruction provenance (cm.instructions.provenance, PARTIAL_OVERLAP): ClineMM emits request-bound
  provenance for composed instruction documents (instruction-document-provenance.ts, user-instruction-plugin.ts,
  session-runtime-orchestrator binding, shared type, request-capture carrier). OpenCode composes instructions
  (instruction-discovery.ts, session/instructions.ts) with no located provenance carrier. Scope: requested vs composed
  vs observed payload remain distinct.
- Incident archive with evidence inventory (cm.capture.incident): ClineMM automatic-incident-export + evidence
  inventory vs OpenCode on-demand opencode-debug log bundle with redaction. Neither is complete causal evidence.

## 2. Which OpenCode configuration, policy or observability strengths are worth adopting/adapting?
- Authoritative OS/host managed policy (policy.managed / policy.provider, ADOPT): OpenCode reads system config,
  macOS `ai.opencode.managed` plist and Windows Group Policy registry, and enforces provider.use deny statements that
  user/project config cannot relax. ClineMM only has a hosted-account remote-config default bundle. Value: an
  administrator can deny a provider or setting with precedence, not merely suggest a default.
- External-directory permission authority (policy.directory, KEEP/compare): OpenCode authorizes out-of-workspace paths
  as an ask/deny permission; ClineMM classifies edit targets with realpath containment. Value: a unified directory
  authorization gate is a candidate to adapt, without claiming confinement.
- Identity/enterprise integration (policy.enterprise): OpenCode's OIDC-style identity token with provider header
  substitution is a distinct model vs ClineMM provider OAuth/API-key credentials + hosted enterprise remote-config.
  Value: identity federation may matter for enterprise deployment; behavior is unqualified here.
- Bounded diagnostic capture with readback (obs.trace): OpenCode's .runecap privacy-safe capture + viewer is a clean
  model for bounded diagnostic traces; ClineMM's model-behavior trace is default OFF. Value: operator-readable,
  bounded, privacy-safe captures.
- Desktop UX depth (W0 corrected): OpenCode inline notification actions and cross-server project Home remain richer
  than ClineMM's beta desktop notifications/workspace selector; ClineMM presence is host-specific (beta desktop).

## 3. Which C1–C7 architectural distinctions merit selective executable qualification?
See chp03-shortlist.md: configuration precedence correspondence, diagnostic export/incident identity reconciliation,
instruction provenance for a benign request, exact-head authority/gate readback, and sandbox selector readiness
(static vs installed) — only where the answer would change operator decisions.

## 4. Which claims need a newer pin before a current public answer?
See chp04-pin-refresh-shortlist.md: cm.verification.baseline (BRQ admission/settlement), CQ, HAA/LQA and recent
host-gate work, plus any ClineMM managed-policy or sandbox installed-default changes since 20a7e051.

## 5. Unknowns and PARTIAL coverage
All 22 coverage rows remain PARTIAL. Accounted leaves (source-inventory) are not content examined; adjudicated
catalogue rows (97) are not runtime observation. Remaining unknowns: installed/armed activation of gated mechanisms,
capture completeness, redaction correctness, runtime enforcement, enterprise federation behavior, and host propagation
of the beta desktop UX. One UNQUALIFIED ID remains (cm.verification.baseline), conserved with an explicit refresh.
