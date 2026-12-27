# AA-05-34-C1 — W1 RED/GREEN (bounded catalog + consumer roster repair)

## Defect reproduced (production seam, not a grep)

The closed producer catalog and the consumer readiness roster recognized exactly
`bun, bunx, node, npx, nix`. A `dafny` demand at the real seams was therefore
refused as an unknown identity and no Dafny row was ever reported.

RED witness (new, real-seam, disposable inert fixtures only):
`apps/vscode/src/sdk/aa0534c1.dafny-toolchain-readiness.witness.test.ts`

Command:

```
~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root apps/vscode \
  --config vitest.config.ts src/sdk/aa0534c1.dafny-toolchain-readiness.witness.test.ts
```

Observed against the **UNMODIFIED** source (ENTRY HEAD `4ba028daf`):

```
Test Files  1 failed (1)
     Tests  10 failed | 5 passed (15)
```

Discriminating baseline assertions actually emitted by the run:

| # | RED assertion | Observed |
| --- | --- | --- |
| 1 | catalog is five predecessors + `dafny` | `expected [ 'bun', 'bunx', 'node', 'npx', 'nix' ] to deeply equal [ 'bun', 'bunx', 'node', 'npx', 'nix', 'dafny' ]` |
| 2 | the added `dafny` identity exists | `expected undefined to be defined` |
| 3 | authorized producer verifies `dafny 4.11.0` | `expected undefined to be 'VERIFIED_AVAILABLE'` |
| 4 | five predecessors conserved in the same run | `expected undefined to be 'VERIFIED_AVAILABLE'` |
| 5 | banner/multiline/empty output is INCONCLUSIVE | `expected 'VERIFICATION_REFUSED' to be 'VERIFICATION_INCONCLUSIVE'` (unknown_tool_identity) |
| 6 | absent fixture is an authorized absence | `expected 'VERIFICATION_REFUSED' to be 'OBSERVED_UNAVAILABLE'` |
| 7 | consumer readiness reports a `tool=dafny` row | `expected '' not to be ''` — no row emitted at all |
| 8 | matching observation → context-bound entry | `TypeError: undefined is not an object (evaluating 'observation.observedAt')` |
| 9 | owner revocation clears the `dafny` receipt | `expected undefined to be defined` |
| 10 | prior valid receipt is not a new invocation | `expected +0 to be 1` (no launch because the identity did not exist) |

The five passing assertions are conserved controls: predecessor order/argv/
matchers; a five-member consent that excludes the (then nonexistent) member; the
arbitrary-path refusal; read/ordinary command launching nothing; sanitized
package identity without a machine path. They show the failures above are
membership failures, not fixture failures.

## Repair (smallest bounded delta)

| File | Change |
| --- | --- |
| `apps/vscode/src/sdk/toolchain-verification-producer.ts` | **one** appended catalog entry: `{ tool: "dafny", argv: ["--version"], identityPattern: /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/ }`, plus its disclosure comment. The five predecessor entries, their order, argv and matchers are byte-identical to the inherited catalog. |
| `apps/vscode/src/sdk/vscode-run-commands-tool.ts` | `TOOLCHAIN_READINESS_REQUIRED_TOOLS` becomes `["bun","bunx","node","npx","nix","dafny"]` — one appended member, existing order preserved. |
| `apps/vscode/src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts` | two stale roster assertions restated as the conserved five-identity **prefix** plus the single successor member (they asserted exact equality with five, which the successor legitimately widens). |
| `apps/vscode/src/sdk/aa0534c1.dafny-toolchain-readiness.witness.test.ts` | NEW real-seam witness (16 assertions). |

Invariants conserved and asserted:

- fixed argv `["--version"]`, no shell (`shell: false` in `runFixedCheck`), no
  arbitrary path or argument, no PATH search, no package install, no network;
- the strict whole-output grammar derives from the harvested production form
  (bare numeric major.minor.patch). Rejected: `dafny 4.11.0`, `Dafny 4.11.0`,
  `Dafny version 4.11.0`, `v4.11.0`, `4.11`, `4.11.0.1`, empty output, a
  multiline usage dump, trailing text;
- a numeric version string is a DECLARATION, not binary authenticity — the
  observation is positive only because it also required an authorized invocation
  AND the anchored identity match;
- an old five-member (or subset) consent does **not** start the `dafny` check
  (asserted: results are exactly the five, sentinel launch count 0, no `dafny`
  observation recorded);
- `AA-05-32` foreground-terminal boundary conserved: the ordinary readiness
  route still withholds with `reason=EFFECTIVE_CONTEXT_UNESTABLISHED`, never
  `readiness=KNOWN_AVAILABLE`, even after a genuine host receipt;
- a read/ordinary command launches no probe; a prior valid receipt is not
  represented as a new invocation; owner revocation clears the receipt.

## GREEN

Same command family, five suites:

```
~/.bun/bin/bun node_modules/vitest/vitest.mjs run --root apps/vscode \
  --config vitest.config.ts \
  src/sdk/aa0534c1.dafny-toolchain-readiness.witness.test.ts \
  src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts \
  src/sdk/aa0524c2.actual-verification-producer.witness.test.ts \
  src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts \
  src/sdk/aa0533c2.f3.prerequisite-verification-composition.witness.test.ts
```

Observed:

```
 ✓ src/sdk/aa0533c2.f3.prerequisite-verification-composition.witness.test.ts (5 tests)
 ✓ src/sdk/aa0524c2.actual-verification-producer.witness.test.ts (17 tests)
 ✓ src/sdk/aa0534c1.dafny-toolchain-readiness.witness.test.ts (16 tests)
 ✓ src/sdk/aa0527c1.nix-toolchain-verification.witness.test.ts (17 tests)
 ✓ src/sdk/aa0531c1.generic-prerequisite-verification-composition.witness.test.ts (29 tests)

 Test Files  5 passed (5)
      Tests  84 passed (84)
```

No skipped applicable test; every suite selection non-empty.

## Necessity / ablation

NOT_RUN in this cycle. The ablation control (remove the new catalog membership in
an ACT-owned copy and require the same RED to recur) was not executed; the
membership ablation is *inferred* from the pre-repair RED above, which is a real
observation on the unmodified source but not a post-repair ablation run. Reported
as an explicit residual rather than claimed.

## Not done in this cycle

- **W2 paired measured panel F01–F07** — NOT RUN. No paired before/after
  measurement exists; `WAIT_REDUCTION = NOT_MEASURED`; approvals delta
  UNMEASURED.
- **W3 formal arm** — NOT RUN. No versioned Dafny catalog successor refinement,
  no fresh `dafny verify`/`dafny audit`, no semantic mutants M01–M10, no compiled
  oracle correspondence panel D01–D07 / N01–N16, no strict comparator controls.
- **W1b bounded recon** and **W1c SDK freshness** — no reproduced gap; not
  touched. `SDK_FRESHNESS_REPAIR = NONE`.
- **Early model-facing readiness delivery** — unchanged; no new projection, no
  new prompt authority, no new bootstrap.
