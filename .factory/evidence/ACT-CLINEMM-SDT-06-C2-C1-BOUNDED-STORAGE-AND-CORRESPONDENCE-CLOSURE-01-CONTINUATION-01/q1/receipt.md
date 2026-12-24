# Q1 — ACTUAL mandatory Dafny audit (Q1 closure)

Executed **during this continuation ACT**, not during the predecessor ACT. The
predecessor ACT-CLINEMM-SDT-06-C2-C1 recorded a 27/0 `verify` result and never
recorded an audit result; no historical audit receipt is manufactured here.

## Toolchain (actual, this host)

| Item | Actual observed value |
| --- | --- |
| `dafny` | `/run/current-system/sw/bin/dafny`, version **4.11.0** |
| solver option | none passed — dafny 4.11.0 bundled default solver (`z3` NOT on PATH) |
| `git` | 2.54.0 |
| `bun` | 1.4.4 (`~/.bun/bin/bun`; declared `.tool-versions` = 1.4.2 — recorded, not changed) |
| `node` | v26.0.0 |
| pinned locks | `tools/formal-verification/flake.lock` sha256 `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`; `tools/formal-verification/package-lock.json` sha256 `2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e` |

## Positive proof inputs (exact bytes, unchanged from the predecessor)

| File | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/sdt06c2c1.dispatch-and-storage.dfy` | `776e030a591bf8fedcfc79139646276e47039da340b22e00521c4b265f910037` |
| `tools/formal-verification/verification/sdt06c2c1.correspondence-harness.dfy` | `4509fa59a2932a43373b108e7955c7662e7156cf68468bfb46f21642ab294b8c` |
| `apps/vscode/src/sdk/__tests__/fixtures/sdt06c2c1.oracle-rows.txt` | `b5d1ddcd310e56ce1a39daafc46fc7a0f5be3e5b637f0fdc1f6242594f2ef623` |

Both hashes equal the predecessor `w2/sha256-inputs.txt` entries, so the
inherited verify lineage is bound to identical bytes.

## Actual audit — argv, exit, findings

| # | argv | exit | raw result |
| --- | --- | --- | --- |
| 1 | `dafny audit tools/formal-verification/verification/sdt06c2c1.dispatch-and-storage.dfy` | **0** | `Dafny auditor completed with 0 findings` + `Dafny program verifier did not attempt verification` |
| 2 | `dafny audit tools/formal-verification/verification/sdt06c2c1.correspondence-harness.dfy` | **0** | `Dafny auditor completed with 0 findings` + `Dafny program verifier did not attempt verification` |

**Zero unresolved audit findings** on both applicable positive inputs.

Audit and verify are distinct gates and are reported distinctly: the audit
statements above track the SECOND line — "Dafny program verifier did not
attempt verification" — so an audit exit 0 alone was never treated as sufficient.

Raw logs: `model.audit.log`, `harness.audit.log`.

## Actual verify — continuation-executed lineage confirmation

| # | argv | exit | raw result |
| --- | --- | --- | --- |
| 3 | `dafny verify tools/formal-verification/verification/sdt06c2c1.dispatch-and-storage.dfy` | **0** | `25 verified, 0 errors` |
| 4 | `dafny verify tools/formal-verification/verification/sdt06c2c1.correspondence-harness.dfy` | **0** | `2 verified, 0 errors` |

25 + 2 = **27 verified, 0 errors**, exactly the predecessor-reported 27/0, on
identical bytes. Raw logs: `model.verify.log`, `harness.verify.log`.

Predecessor lineage reused by exact-byte binding:
`.factory/evidence/ACT-CLINEMM-SDT-06-C2-C1-BOUNDED-STORAGE-AND-CORRESPONDENCE-CLOSURE-01/w2/dafny-verify.log`
(`Dafny program verifier finished with 27 verified, 0 errors`).

## Distinguished classes

- **Predecessor-verified (historical record, not re-executed there):** the 27/0
  verify result and the parent/C2 audited lineage.
- **Continuation-executed:** both `dafny audit` runs and both `dafny verify` runs
  above, plus the correspondence-harness execution in `../q4/`.
- No proof input, no assumption, no axiom and no weakening was added. Audit
  findings were zero, so no proof-only correction was needed.

PASS: current proof-input binding + actual audit with zero unresolved findings +
required verify/harness lineage intact.
