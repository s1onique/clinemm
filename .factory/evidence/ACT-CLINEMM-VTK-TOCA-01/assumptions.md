# ACT-CLINEMM-VTK-TOCA-01 — Assumptions, Trust Boundary, Unsupported Paths and Liveness Scope

## 1. Trust boundary (what the proof and its evidence rely on)

- The pinned Dafny toolchain (`dafny 4.11.0.0`, `/run/current-system/sw/bin/dafny`) and its
  Boogie/Z3 backend.
- The committed model file `tools/formal-verification/verification/vtk_toca.terminal-authority.dfy`
  (SHA-256 `70f86bca326f212bf459bc1064e1a053df549bc1fc075218c03336e7b1ae5335`) and the committed
  execution harness `vtk_toca.execution-harness.dfy`.
- The formal-verify gate `vtk_toca.formal-verify.ts` and its independent expected row map.
- The Dafny `audit` result (0 findings) and the static no-bypass token scan (no `assume`, `axiom`,
  `{:verify false}`, `{:axiom}`, `decreases *`, `extern`).
- Source contracts read from the production seams (line references in recon.md / contract-map.md)
  is the specification authority for the model.

This protects against ordinary modelling mistakes, not against an actor who rewrites the model,
the gate and the toolchain together.

## 2. Environmental / domain assumptions (separate from safety properties)

A1. Identities are abstract `nat` tokens; the production correlation predicate is represented by
    token equality. No global uniqueness of job / invocation / session identifiers is assumed.
A2. The canonical owner (`owner`) and the successor generation (`gen`) are state fields advanced
    only by the admission transition (`Admit`) and by the source-defined transitions. They are not
    free inputs.
A3. The events supplied to the transition system are the admissible alphabet of the model. Real
    production may emit additional events (timers, transport retries, UI updates) that are outside
    the modelled alphabet; they are not claimed to be covered.
A4. Recovery allowance constants are taken from `PRODUCTION_EXECUTION_STAGNATION_POLICY`
    (`maxRecoveryInstructions = 2`, `maxTotalRecoveryInstructions = 4`).
A5. Receipt store caps are taken from `MAX_TERMINAL_RECEIPTS = 128` and
    `MAX_CAPACITY_DROPPED_RECEIPTS = 128`.
A6. Time is not modelled: the model makes no claim about wall-clock ordering, retries or the
    fairness of an external scheduler. Infinite no-op inputs or an unfair scheduler remain possible.

## 3. Explicitly unsupported / out-of-scope paths

U1. Universal TypeScript/Elm refinement is NOT claimed. The model is the specification; executable
    correspondence is provided by the predecessor production-seam witnesses replayed on this
    subject (see experiment-matrix.md) and is FINITE, not unbounded.
U2. Historical incident root-cause attribution, provider behaviour, scheduler/network loss, and
    autonomous replay producers are out of scope.
U3. Live dogfood evidence and packaging are out of scope for this ACT (not executed, not claimed).
U4. The model abstracts the exact `TerminalDisposition` union into sets `refused` / `unretained`;
    the production type-level distinction is documented but not proven here.
U5. UI presentation (React/webview projection) is not an authority and is not modelled.

## 4. Correspondence scope and its honest class

- Predecessor production-seam witness replay on the current subject: 4 files, 38/38 green
  (`receipt-toca-predecessor-witnesses-vitest.log`) — REAL_PRODUCTION_SEAM (scripted transport).
- The formal model and its execution harness: FORMAL_MODEL_VERIFIED (scope: the declared
  transition system) and the harness artefact equality.
- No universal refinement or MONETARY/live claim is made.

## 5. Liveness scope

- Safety properties T01–T10 are universally quantified over finite admissible histories
  (`T10_AllHistoriesSafe`).
- Liveness: only bounded progress properties are proven (T02 bound on effective recovery
  consumption in an unchanged episode; T08 reachable fresh entitlement after genuine progress).
  No claim is made that recovery eventually happens or that the system terminates under an
  adversarial scheduler.
- Reachability/non-vacuity is established by the six `Reach_*` lemmas and the 23 harness rows.
