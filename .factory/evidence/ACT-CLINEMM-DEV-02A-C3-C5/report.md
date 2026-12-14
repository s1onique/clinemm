# ACT-CLINEMM-DEV-02A-C3-C5 — delivery report

## Disposition

`D2 — ELM_KERNEL_PROTOCOL_AND_ARTIFACT_INTEGRITY_PARTIAL`

A real, reproduced authority defect was corrected and verified; the generated
artifact is now bound to its material build inputs and a host-side admission gate
exists in front of the single real loader. Several bounded mandatory guarantees
remain unestablished (see "Not executed").

## Identity

| field | value |
| --- | --- |
| ENTRY_HEAD | b2d0f1de63ef99f5b1f591b9fbce007979556885 |
| ENTRY_TREE | 69281cb22f01156246af4135201be4b47002853d |
| ENTRY_WORKTREE | clean |
| protected stashes | daf01-wip, durable-job-observation-01-correction-02 (both conserved) |
| ENTRY_KERNEL_SHA256 | fc5308ac94902f2ad59084d8e349b641d30bc31a3d5bcf76c62ff2b1faf91751 |
| FINAL_KERNEL_SHA256 | a1215dd32264357c16bc00fcee520d229a921c4fda338baadb575d90f1b9553b |
| BUILD_INPUT_DIGEST | sha256:4b981ac9401418c6bfdbf9aec9107bf4c8223579631fc6698cf4853bd428081a |
| PROTOCOL_COMPATIBILITY_IDENTITY | clinemm.task-work-ledger.protocol.v2 |

## Actual artifact paths (reconciled, not assumed)

* `apps/vscode/vendor/task-work-ledger.js` — **does not exist**.
* `ELM_COMPILER_OUTPUT_PATH` = `KERNEL_POSTPROCESSING_OUTPUT_PATH` (no
  postprocessing step exists) = `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js`.
* `KERNEL_SIDECAR_PATH` = `.../vendor/task-work-ledger.js.sha256`.
* `PRODUCTION_PROVENANCE_PATH` = `.../vendor/task-work-ledger.js.build.json` (new).
* `TEST_LOADER_RESOLVED_PATH` = the in-repo vendor bundle
  (`kernel-path.ts:defaultTaskWorkLedgerKernelPath`), used by every vitest suite.
* `PRODUCTION_LOADER_RESOLVED_PATH` = `<extensionRoot>/runtime-assets/task-work-ledger.js`
  when pinned by `extension.ts:964`, else the in-repo vendor bundle.
* `PACKAGING_STAGING_SOURCE_PATH` = `elm/task-work-ledger/vendor/task-work-ledger.js`
  (+ `.sha256`) staged to `runtime-assets/task-work-ledger.js` by
  `scripts/build_dogfood_vsix_lib.py`.

## What was established

**K01 positive control.** Rebuilding the ENTRY source reproduced
`fc5308ac…91751` byte-for-byte — the reference "compatible" artifact really is the
current source's output. Compiler identity
`elm 0.19.2 sha256:3e65ac3e…dc8b`.

**F01 production defect (ENTRY_DEFECT_REPRODUCED).** `Codec.elm` decoded every
AUTHORITY-BEARING field with
`Decode.oneOf [ <strict parser>, Decode.succeed <default> ]`. Because the second
alternative is an unconditional `succeed`, it accepts EVERY input, so an absent
field and a corrupted value were indistinguishable. Driving the real ENTRY
bundle over its real ports: an explicitly present unknown string, `null`, a
number, a boolean, a list, an object and `""` were **all accepted and committed
as `host_verification`** — 7 silent authority downgrades. This is the general
defect of which the historical stale-kernel incident was one instance.

**Correction.** Introduced `decodeOptionalField`, which decides FIELD PRESENCE
separately from VALUE VALIDATION, and rewired `assuranceRequirement`,
`rootAssurance`, `completionPolicy` and `qualificationApplicability` onto it,
removing the fallback alternative from the value parsers. After the correction
the same probe reports **0** accepted unknown values and **0** downgrades — every
malformed representation is a classified `decode_error` — while an ABSENT field
still yields the documented legacy default (genuine legacy compatibility
conserved).

**W3/W4/W5/W6 scaffolding.** A declared protocol identity
(`kernel-protocol.txt`), one deterministic build-input fingerprint implementation
(`scripts/kernel-build-inputs.mjs`) shared by the build and (mirrored by) the
host, provenance emitted **only** by a successful `build-elm.sh` run via
write-then-rename, and `kernel-integrity.ts` implementing integrity →
compatibility → freshness admission, called from the single real loader
`loadTaskWorkLedgerKernel`.

## Not executed (honest)

* K02's exact historical **binary** was not recovered: the disposable worktree
  build fails on `https://package.elm-lang.org/all-packages`
  (`HandshakeFailed … UnknownCa`). The incompatible **behaviour** is reproduced
  and that is the only claim made.
* KPI-G08 C2 dual-label resolver reconciliation — no discriminator executed.
* KPI-G13 failed-build / interrupted-publication witness — not executed.
* KPI-G15 the 20-suite focused roster, task-level qualification composition and
  the positive completion result — not re-run.
* `SDK_TYPESCRIPT_TYPECHECK`, `CANONICAL_REPOSITORY_CHECK_TYPES`,
  `PRETEST_COMPILATION`, `FULL_BUILD`, `ELM_NATIVE_TESTS` (`elm-test` absent) —
  not executed.
* The drafted vitest suite for these witnesses was **removed before commit**: it
  could not be brought to a verified green state within the execution budget,
  and a failing roster must not be committed as if it passed.

## Gate dispositions (derived from the above, not hardcoded)

PASS: G01, G02, G04, G05, G06, G09, G10, G17 — 8
PARTIAL: G03, G07, G11, G12, G14, G16 — 6
NOT_EXECUTED: G08, G13, G15 — 3
FAIL: 0 — total 17

## Explicitly not done

VSIX not packaged, extension not installed, GUI not launched.
