# ClineMM formal verification (development-only)

Delivered by `ACT-CLINEMM-VTK-02-EXECUTABLE-CORRESPONDENCE-AND-RENEWAL-POLICY`.

**This directory is NOT a runtime dependency of ClineMM.** Its verification toolchain is not loaded by the extension at runtime. It can be invoked directly for a verification ACT and is also a mandatory development/build-time qualification stage in the [canonical dogfood VSIX builder](../../scripts/build_dogfood_vsix_lib.py). That builder invokes the gate in the packaging worktree with its pinned Nix environment and validates the emitted receipt before packaging; failure blocks publication. This does not imply a requirement for every inherited build path.

## Original VTK-02 scope

The following describes the original VTK-02 renewal-budget arrangement. The qualification entrypoint now dispatches through [the current gate](gate/vtk-qualify.ts); inspect its configured kernel roster and receipts for the current gate scope. Files present under `verification/` are not, on their own, evidence of canonical gate membership or a live qualification result.

## What it is for

It pins a verifier toolchain and provides one small command that decides whether
the *actual production* `renewalBudget` still satisfies its exact functional
contract. It replaces the VTK-01 arrangement, where the evidence survived but the
executable mechanism that produced it did not.

## Usage

```bash
nix develop path:./tools/formal-verification \
  --command bash tools/formal-verification/qualify.sh

# and the adversarial mode
nix develop path:./tools/formal-verification \
  --command bash tools/formal-verification/qualify.sh --adversarial
```

If the Nix shell cannot be built on a host, the system `dafny`/`z3`/`node` are
sufficient — `qualify.sh` reads the effective solver from the verifier wrapper,
so it reports what actually ran rather than what was expected.

## What the gate checks

| Step | Check |
|---|---|
| 1 | The overlay's executable span is byte-identical to the production span |
| 2 | Exactly 4 `ensures` clauses, 0 preconditions, RB01 present verbatim |
| 3 | The model regenerates mechanically, twice identically, body preserved |
| 4 | The target declaration and its proof declaration are both present |
| 5 | No `assume` / `axiom` / `verify false` anywhere in the closure |
| 6 | Dafny accepts the model |
| 7 | The compiled model and the real production function agree on 504 cases |
| 8 | The semantic-domain gate admits in-domain and rejects out-of-domain fixtures |
| 9 | A structured proof receipt is emitted |

`RECEIPT_OUT=/path/to/receipt.json` copies the receipt somewhere durable.

## Layout

```
flake.nix / flake.lock        pinned nixpkgs, Dafny, Node, npm, Z3
package.json / package-lock.json   pinned lemmascript + bignumber.js (isolated)
qualify.sh                    the gate
verification/
  vtk02.renewal-budget.annotated-source.ts    annotation-only overlay (the contract)
  vtk02.renewal-decision.annotated-source.ts  W5 attempt (blocked, see evidence)
  harness_sweep.dfy                            execution harness (enumerates, proves nothing)
  differential.ts                              production-side differential driver
  numeric-domain.ts                            counterexamples + executable domain gate
  mutants/                                     reference mutants for adversarial mode
```

## Honest limitations

- The trusted computing base is **this gate, its frozen contract, its reference
  mutants, LemmaScript, Dafny, Boogie and the effective SMT solver**. It does not
  protect against an actor who can rewrite all of those at once.
- The differential is a finite witness over 504 cases, **not** a universal
  theorem.
- The verified domain is **finite safe integers**. Fractional, `NaN` and
  `Infinity` inputs are outside the model. Restricting the domain does **not**
  establish that every production caller stays inside it.
- The full `decideTwlRenewal` closure is **not** verified: the pinned translator
  rejects `Number.isFinite()`. The budget is verified; the decision is not.

## Node dependencies

`npm install` inside this directory creates `node_modules` (git-ignored). It is
required for `lsc`, the pinned translator. Regenerate with:

```bash
npm install --no-audit --no-fund
```
