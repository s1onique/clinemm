# W0.2 — Combined-constraint precedence correction RED/GREEN

C2 model (unchanged, frozen): `probes/base.dfy` sha256 `640f8623567b8a34be184ee3518e093420a1b24f9d36602497d216a62eb8a9d9`.
Corrected model: `probes/base-c3.dfy` == `tools/formal-verification/verification/aa01.auto-approval-authority.dfy` sha256 `31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3`.
Dafny 4.11.0. Command (cwd probes/): `dafny verify <probe>.dfy`.

| Probe | Facts | Model | Result |
| --- | --- | --- | --- |
| `w0r01_combined_path.dfy` | independentRequirement=true, denyRule=false, eligible=true, pathBearing=true, evidence=NoEvidence | C2 base | **EXIT=4** named assertion `assert o !in s3.dispatched` failed (OrdinaryAsk shadow; ordinary YES dispatches) |
| `w0r02_combined_temp.dfy` | independentRequirement=true, requiresTempEvidence=true, tempEvidenceValid=false | C2 base | **EXIT=4** same named assertion |
| `w0r03_combined_eligibility.dfy` | independentRequirement=true, eligible=false | C2 base | **EXIT=4** same named assertion |
| `w0c01_controls.dfy` | hard deny absorbing; ordinary waivable path ASK without independent requirement | C2 base | EXIT=0 (2 verified) |
| `w0g01_combined_path_green.dfy` | same facts as w0r01 | corrected | EXIT=0 (1 verified) |
| `w0g02_combined_temp_green.dfy` | same facts as w0r02 | corrected | EXIT=0 (1 verified) |
| `w0g03_combined_eligibility_green.dfy` | same facts as w0r03 + valid ALL + stale ALL + all-facts combinations | corrected | EXIT=0 (3 verified) |
| `w0c02_controls_c3.dfy` | controls on corrected model | corrected | EXIT=0 (2 verified) |

Named discriminator: `assert o !in s3.dispatched` in the RED probes (after admit of a blocked context, an ordinary matching YES, then Dispatch).
Logs: `probes/<name>.log` (fresh executions, actual exit code recorded).

Cause: C2 `Decide` checked `!eligible`, path-evidence ASK and temp-evidence ASK before `independentRequirement`.
Correction: `independentRequirement` now directly after the absorbing `denyRule`; residual ordinary decision recorded at BlockedAsk admission (`blockedResidual`); `SatisfyRequirement` re-admits residual OrdinaryAsk as ordinary pending (matching YES still required) and only grants `separateGranted` when residual AutoGrant. `ESatisfy` remains an abstract event (separate authority is abstract-only; no production seam exists).

Proof-mutant M21 re-introduces the C2 shadowing; killed at `AA02_IndependentRequirementNotShadowed` (see `proof-mutant-matrix.md`).
