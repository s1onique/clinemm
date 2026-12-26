# W3 — Formal and executable qualification (H1–H6)

## W3.1 Successor model

`tools/formal-verification/verification/aa0530c2.session-evidence-reservation-reachability.dfy`

- Covers H1–H6 with non-vacuity lemmas; no `axiom`/`assume`/`extern`/`verify-false`.
- External premises (filesystem/canonicalization/OS enforcement/configuration
  binding) declared explicitly; no kernel-proof or real-time concurrency claim.
- Supersedes only the host-establishment-blind abstraction of the parent
  `aa0530.host-managed-session-evidence.dfy` (which is byte-preserved).
- Baseline model sha256 `ee7c20e7522eaa0c2cf11a72fd0b31f2193785be7e6b37c0f2e6967038da4ee6`.

### Verification and audit (actual)

| Command | Result |
| --- | --- |
| `dafny verify` (4.11.0) | exit 0 — **31 verified, 0 errors** |
| `dafny audit` | **0 findings** |

Audit is distinct from verification. Dafny pinned 4.11.0 in
`tools/formal-verification/flake.nix`; binary `/run/current-system/sw/bin/dafny`.

## W3.2 Semantic mutants — M01–M13, all KILLED

Driver: `tools/formal-verification/verification/aa0530c2.mutants.py`.
Isolated one-site valid semantic mutants mapped to named H1–H6 obligations and the
C2 M01–M13 discriminators.

- **M01–M13: 13/13 KILLED**, each with a real Dafny verification `Error:` line and
  exit code 4 (no parse/resolution error, timeout, crash or disabled proof counted
  as a kill).
- Baseline digest unchanged and re-verified green after the campaign.

## W3.3 Compiled oracle

`tools/formal-verification/verification/aa0530c2.correspondence-harness.dfy`.

- `dafny run --target:py <abs path>` → `Dafny program verifier finished with
  1 verified, 0 errors`, exit 0, **24 oracle rows** emitted.
- Rows are derived from the verified definitions applied to frozen fixture inputs
  (never copied from observed output). `P_AUTHORIZED_NAMESPACE` was added to align
  the roster 1:1 with the observed side.

## W3.4 Strict keyed typed comparator

`tools/formal-verification/verification/aa0530c2.comparator.py`.

Comparator output on the frozen DIRECT roster (11 keys × 4 typed fields):

```
DIRECT_CASES 11
MATCHED_CASES 11
MATCHED_FIELDS 44/44
BASELINE_MATCH True
NEGATIVE_CONTROLS 10 ALL_REJECTED True
```

### Negative one-side perturbation controls (each actual rejection recorded)

| Control | Perturbation | Rejected |
| --- | --- | --- |
| N01 | missing key (`E_RESERVED_STORE` removed) | yes |
| N02 | extra/undeclared key (`X_EXTRA`) | yes |
| N03 | duplicate key | yes |
| N04 | malformed row (field-count) | yes |
| N05 | wrong field type (`withhold=yes`) | yes |
| N06 | protected↔lookalike flip with otherwise unchanged decision | yes |
| N07 | constraint widened only (identity/constraint-only change) | yes |
| N08 | old guidance preference present | yes |
| N09 | late refusal collapsed / stage changed, same decision | yes |
| N10 | MODEL_ONLY promoted into a DIRECT key | yes |

Baseline restored green after the campaign; the roster was never adjusted to fit a
failure. Comparator bring-up found and fixed one real self-bug (rows carry 4 fields,
not 5) before the final green run.
