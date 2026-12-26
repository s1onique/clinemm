# W2 — conditional bounded production repair, GREEN and isolated ablation

## Single production site (only production delta)

`apps/vscode/src/sdk/sandbox-policy.ts`

- post-repair sha256: `700b229f1508ea7a7397f9b0a2dad512be88c17da5f084e5f60360e22a38bca6`
- pre-repair (= ENTRY, C2-C1 final) sha256: `037b20bdf8640c9b4113028337a7eae5ae02db6bc8e57d4ed07d9c74ed62e961`

### What changed and why it is the minimal incumbent change

`reservedHostSessionEvidenceRoots()` was conditioned on overlap between the reserved namespace and the
CONFIGURED workspace writable roots, and used a string-prefix containment test.

After the genuine W1 RED for **both** candidates:

- it now takes NO argument and returns `[canonicalNamespace]` whenever
  `resolveRealPath(resolveSessionDataDir())` resolves — the reservation is a **namespace property**,
  independent of which grant source could confer authority over it;
- the call site and the now-unused imports were updated.

No new backend, no grant inventory, no authority change, no alternate access, no global filesystem policy.
The incumbent `readonlyRoots` deny (emitted LAST by `buildWriteRule`, last-match-wins) became authoritative over
every applicable grant source. Ordinary lawful grants and their permissions are unchanged.

## Same-case GREEN

`aa0530c2c2.reservation-exactness.red-witness.test.ts` — 5/5 pass:
R1-D1, R1-D2, R1-C1 control, R2-D1, R2-C1 control.

## Isolated one-site ablation

- restored the git-HEAD bytes of `sandbox-policy.ts` in isolation → same witness reproduced RED
  (4 failed / 1 passed)
- restored the repaired bytes byte-exactly → sha256 re-verified (`700b229f…`) and GREEN again

## Conservation controls (all GREEN)

- ordinary lawful destination outside the namespace keeps write authority
- equality / contains / inside / disjoint geometric controls
- existing task-scope semantics and grant-specific behaviour conserved
- C2 editor reservation, nested-repository and mixed-request rules, guidance, grant lifecycle and publisher
  parking preserved (unchanged code paths)

## Premise correction carried into the incumbent test

`apps/vscode/src/sdk/aa0530c2c1.command-route-reservation.composition.test.ts` case **A4**: the case is
PRESERVED; its assertion encoded the refuted premise ("disjoint workspace ⇒ nothing withheld"). It now asserts
the corrected premise (namespace still withheld; ordinary workspace grant conserved) with an explicit
`PREMISE CORRECTED by ACT-CLINEMM-AA-05-30-C2-C2 (W1 R2 genuine RED)` note.

## Qualification-domain adjustment

`apps/vscode/tsconfig.json`: added the ACT-owned R1/R2 witness to the incumbent deep-relative-witness
exclusion list (base `tsc` emitted TS6059 for the SDK source closure it reaches). Same convention and
rationale as the existing entries; no assertion weakened; the base vitest config resolves and runs it green.

## Remaining typecheck baseline (pre-existing, NOT attributable to this ACT)

`apps/vscode` `tsc --noEmit` reports 3 × TS2305 in the UNTOUCHED `src/sdk/vscode-run-commands-tool.ts`
(`digestObservation`, `readObservationFactReporter`, `reportObservation` are not exported from `@cline/core`).
That file is unmodified by this ACT and the errors were present at ENTRY.
