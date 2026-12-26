# Terminal report — ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01

## Disposition

**D2 — `AA05_32_C4_W02_PARTIAL_EXACT_REOPEN_REQUIRED`**

Exact producer bytes ARE preserved and independently verified on a real supported incumbent route
(an ordinary operator-approved shell redirect into a project-owned workspace artifact), and that route
is qualified at source/fixture scope with formal, mutation and executable-correspondence evidence.
W02 nevertheless stays **PARTIAL**, not DELIVERED, because two required manager-driven family-B
discriminators could not be executed in this runner (`CommandJobManager` native launch returns
`spawn_failed`; the unmodified incumbent `apps/vscode/src/sdk/command-job-manager.test.ts` measures
18/20 red) and because the end-to-end production approval/dispatch of the redirect (which the canonical
policy classifies **ASK**) was not itself driven — the fixture exercised the materialization mechanics
on a separately authorized route, not an approval-free one. Containment was NOT weakened to make a
witness green.

## Delivered (measured, committed)

1. **D-row POSITIVE at fixture scope** — `D01_REDIRECT_ARTIFACT_EXACT`: a supervised
   `/bin/sh -c 'producer > destination'` inside a self-owned fixture workspace materialises the emitted
   bytes exactly (9 bytes, `emittedSha256 == artifactSha256 == d6c3070b…56f9`), independent
   `readFileSync` readback after the exit promise, 1 producer start, readback does not replay
   (`D02_NO_REPLAY`), and the retained text view is a lossy projection of the same emission
   (`D03_ARTIFACT_IS_NOT_THE_DISPLAY`: raw `0xFF` in the artifact, U+FFFD in the text).
2. **Admission separation** (family A, 5/5) — the read-only producer is not admitted merely because it
   is read-only; the redirect and the compound form are **ASK** (`host_mode_safe_only_fallthrough`,
   `host_mode_all_opaque_authority_indeterminate`); zero starts, destination not created.
3. **Read ≠ write** (family E, 6/6) — the *same* producer with the *same* real host path-authority
   evidence gives `allow/host_mode_safe_only_rule` for the read and `ask` for the redirect; symlink
   alias, missing evidence and stale broader roots all refused; the `CommandHostAuthorization` surface
   has no job/receipt/output/bytes field.
4. **Retention/lifecycle** (family B, 8/8) — separate stdout/stderr, exit 0, non-zero exit,
   still-running, killed tree, genuine spawn failure, per-stream cap overrun, response-cap projection,
   repeated snapshots with no extra start.
5. **Byte identity** (family C) — empty, whitespace, valid multibyte, invalid UTF-8 (lossy text vs
   byte-exact artifact), binary NUL, exact-cap vs one-over-cap (UTF-16 code units), same-length
   control, lossy collision.
6. **Snapshot scope** (family F) — unstaged / staged / `diff HEAD` scope distinctions; capturing a
   patch leaves HEAD and the index unchanged; a patch is neither a complete snapshot nor revert
   authority.
7. **Formal** — additive model `aa0532c4.w02-exact-output-retention.dfy` 28 verified / 0 errors, audit
   clean, no-bypass scan clean; harness 1 verified; compiled oracle 10 model rows;
   **17/17 semantic mutants killed**, baseline restored
   (`33b3ca84263e63c011b81a86a6eaa95caf952f0aed5dc6422b0551dee364e910`).
8. **Executable correspondence** — strict comparator baseline **PASS** (9 pairs / 14 units, 1
   model-only, 22 direct-only, 0 failures) with **18/18** negative perturbations rejected at the
   intended field/reason and the unchanged baseline passing again.
9. **Gates** — focused witness suites 74/74 (sdk core, 4 files) and 59/59 (apps/vscode, 2 files incl.
   the incumbent `sdk-tool-policies.command-policy.test.ts`, 54 tests); focused biome check clean for
   all four witnesses; `PRODUCTION_DELTA=NONE` — no production source file was modified.

## OPEN (precise missing prerequisites)

- **B09_TERMINAL_EVICTION** — CONTAINMENT_UNAVAILABLE: the FIFO-128 terminal-job eviction /
  compact-receipt discriminator needs a real `CommandJobManager` launch; native launch returns
  `spawn_failed` in this runner. Not a source defect; not approvable without a containment backend.
- **B10_REPEATED_STATUS_NO_EXTRA_START (manager level)** — CONTAINMENT_UNAVAILABLE for the same
  reason; the equivalent accounting is measured at the supervised-child seam as
  `B08_REPEATED_SNAPSHOT_NO_EXTRA_START`.
- **Raw-byte retention at the text seam** — a recorded unsupported boundary, not a RED: the incumbent
  retention contract is a bounded UTF-16 head+tail **text** view (4 Mi code units per stream, 65,536
  combined response code units, lossy decode). Raw bytes are preserved only through the filesystem
  artifact route.
- **Production approval/dispatch of the ASK redirect** — the separate operator approval the W02 card
  waits on was not exercised end-to-end; that is the smallest separately authorizable successor.
- **Host verification** — `repository-hygiene` and `extension-typecheck` are host-owned receipts and
  are not produced by this local execution.

## Custody

- Qualifying committed subject: `80d2fd3e2d8862f3b5bf6e6482c6416d44f43da6`
- Tree: `66c867f6dc7e2c5562f3cf9e6a8ad9b316715edc`
- Frozen AA-05-32 ledger SHA-256 `3a8973b75fb7e9da7a87173ca27bf2147d4cf84ae095545cff985a969443c727`,
  98 keys; W02 is the only subject updated in the new scoreboard.
- Manifest: `W5/SHA256SUMS` (digests computed from the actual committed bytes).
- No push, no VSIX, no GUI dogfood, no testbed, no new state machine, no corpus expansion.

## Fixed constants

`FROZEN_DENOMINATOR=98; W01=C3-C2_BOUNDED_SOURCE_QUALIFIED; AA0529_PUBLICATION=OPEN/PARKED;`
`MODEL_SELECTION=NOT_EXECUTED; LIVE=NOT_OBSERVED; ARTIFACT=UNBOUND; LIVE_READINESS=UNKNOWN;`
`NATIVE_ENFORCEMENT=NOT_EXECUTED; UX_IMPROVEMENT=UNMEASURED; PACKAGING=OPERATOR_OWNED_NOT_EXECUTED`

## Scoreboard (W02 is the only updated subject)

| key | disposition |
| --- | --- |
| W02 exact output retention into an authorized workspace artifact | **D2 PARTIAL** — exact bytes materialise on an operator-approved redirect route (fixture-qualified, independent readback, 1 start, no replay); raw-byte retention at the text seam unsupported; B09/B10 manager-level containment unavailable; production approval/dispatch not exercised |

W01 remains closed at its previously qualified bounded source level and was not re-litigated.
