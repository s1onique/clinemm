# CHP-03 selective executable experiment leads (design-level only; no execution in C8)

Any later experiment requires a separately authorized safe testbed, an explicit evidence contract and exact artifact
identity. None of the below was executed in C8. No live provider traffic, credentials, real accounts or isolation
challenge exercises.

1. Configuration precedence correspondence (policy.managed / policy.config)
   - Disposable configuration fixtures only: user/project/hosted-default/managed sources on both hosts.
   - Observe which source wins and whether a managed deny cannot be relaxed by local config.
   - Why decision-relevant: answers whether ClineMM needs a managed-policy authority before enterprise adoption.

2. Instruction provenance correspondence for a benign controlled request (cm.instructions.provenance)
   - Benign controlled instruction documents; compare composed instruction set against emitted provenance metadata
     on the ClineMM side; confirm OpenCode emits none where searched.
   - Why decision-relevant: determines whether provenance can be relied on for evidence/audit claims.

3. Privacy-preserving diagnostic export / incident identity reconciliation (obs.logs, cm.capture.incident, obs.trace)
   - Isolated non-sensitive events only; verify archive identity, bounded contents, redaction boundary and readback.
   - Why decision-relevant: distinguishes a support bundle from reproducible incident evidence.

4. Exact-head authority/gate readback (policy.directory, policy.provider, cm.sandbox)
   - Pin-bound readback of which gate is active in the installed build (default vs armed), using safe inert inputs.
   - Why decision-relevant: the C8 evidence is static source; installed/armed activation changes operator answers.

5. Provider-gate behaviour (cm.capture.provider) with synthetic payloads only
   - Confirm gate/default and that capture observes the model-facing request without collecting real provider data.
   - Why decision-relevant: evidence completeness vs privacy boundary.

Selection guidance: prefer experiments whose outcome would change an operator decision; prioritize a pin refresh first
when a target mechanism postdates the frozen pin (do not test a different version under an old identity).
