# ACT-CLINEMM-TDI-01-C3 — W6 native CQ route: mapped state, blocker and reopen condition

Subject of this record: `tdi-c3-native` (W6). Status: **ROUTE MAPPED, REGISTRATION NOT
AUTHORED — bounded native residual (typed D2)**. Nothing here claims CURRENT.

## 1. Pinned toolchain IS reachable (supersedes the earlier limitation)

Earlier in this ACT the pinned nix devShell was recorded as unavailable because
`nix develop` could not write `~/.cache/nix/fetcher-cache-v4.sqlite`. That obstacle is
removed by pointing the XDG cache at a writable directory (the same precedent used by
the IWAD C6 report):

```
XDG_CACHE_HOME=/tmp/nixcache-c3 nix develop path:./tools/formal-verification --command node --version
```

Observed inside that shell:

| tool | observed identity | path |
| --- | --- | --- |
| dafny | 4.11.0 | /nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny |
| z3 | Z3 version 4.16.0 - 64 bit | /nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3 |
| node | v22.22.3 (nodejs-22.22.3) | /nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node |

Host `/opt/homebrew/bin/node` remains v26.0.0 and is **not** the pin; host bun remains
`~/.bun/bin/bun`. The native execution residual of this ACT is therefore NOT a
missing-pin residual: the pinned Dafny/Z3/Node environment is admitted.

## 2. What the native CQ authority requires (inspected read-only)

- `tools/formal-verification/status/freshness-status.ts` — read-only status authority.
  `--strict` requires a non-empty `--require <id>[,<id>]` selection (empty selection
  exits 2 by design); a required non-CURRENT subject exits 1; all required CURRENT
  exits 0. A receipt alone, a historical PASS, REGISTERED, UNKNOWN or NOT_QUALIFIED can
  never imply CURRENT.
- `tools/formal-verification/status/registrations.ts` — `buildRegistrations()` composes
  ten builders (`buildGateKernelRegistrations`, `buildGateTargetRegistrations`,
  `buildActLocalRegistrations`, `buildEspcRegistrations`, `buildSdt05Registrations`,
  `buildSdt02Registrations`, `buildIwad01Registrations`, `buildTwlTl01Registrations`,
  `buildIebc01C9Registrations`, `buildNonGateRegistrations`). **None registers a TDI
  subject** — confirms C1/C2 never registered one and C3 has not authored one.
  Registration fields: subjectId, family, kind, declaredScope, historical, binding,
  dependencies, requalificationEntry, requiredDafnyVersion, requireSolverIdentity,
  selectedEnvironment, readinessPrerequisites.
- `tools/formal-verification/status/accepted-receipts.index.json` (schema
  `cq02c1-accepted-receipts-index-v1`) — 14 ACCEPTED rows, each binding acceptanceId,
  subjectId, qualificationScope, requestedScope, receiptPath, receiptSha256,
  requiredScopes, inputFingerprint, acceptedByAct, qualifiedSubjectCommit,
  qualifiedSubjectTree, supersedesAcceptanceId. Selection is from the evaluated
  snapshot, never a mutable scan.
- `tools/formal-verification/status/selective-requalify.ts` — read-only plan by
  default; execution requires explicit `--execute` plus a single `--select <subjectId>`
  and `--receipt-dir <ACT-owned evidence dir>`. `supportedRouteRoster()` admits ONLY:
  (1) gate-kernel routes, (2) the vtk10 canonical-compiled-artifact route, and
  (3) **composed-proof** routes dispatched by the registered binding discriminator via
  `composedProofFamilyFor` / `composedProofClosureMatches`.
- `tools/formal-verification/status/composed-proof-family.ts` — six adapters only
  (ESPC02, SDT05, SDT02, IWAD01, TWL_TL01, IEBC01_C9). A composed family requires:
  a roster module (`verification/<family>.composed.roster.ts`), a campaign runner
  (`verification/<family>.composed.campaign.ts`), a strict receipt parser
  (`status/<family>.composed.receipt.ts`), an adapter entry, a registration builder, an
  ACT-owned evidence root in `SELECTIVE_ALLOWED_EVIDENCE_ROOTS`, and an accepted index
  row produced by the native selective route.
- Toolchain identity the authority enforces for a fresh CURRENT (from
  `evaluateToolchain`): `recordedTools.dafny === "4.11.0"`,
  `recordedTools.solver_version === "4.16.0"` with `solver_kind === "z3"`,
  `recordedPinnedEnv.nixpkgs_rev` equal to the committed `flake.lock` nixpkgs rev,
  `recordedPinnedEnv.flake_lock_sha256` equal to the committed `flake.lock` whole-file
  digest, and (when `selectedEnvironment` is set) `recordedTools.node` major 22.
  Lemmascript is gate-only.

## 3. The exact admission blocker

A TDI subject cannot reach CURRENT on any incumbent route:

1. It is not a gate kernel or gate target (no TDI overlay/kernel in `gate/kernels.ts`).
2. It is not the vtk10 canonical-compiled-artifact subject (that route is hard-coded to
   `vtk10.elm-obligation-eligibility`).
3. It is not a registered composed-proof family: **no TDI roster, campaign, strict
   receipt parser, adapter entry, registration builder or selective evidence root
   exists.**

Consequently a genuine ACCEPTED index row (the only path to CURRENT for an ACT-local
subject) cannot be produced without authoring that family and executing its campaign in
the pinned shell. No fabricated receipt and no hand-written `ACCEPTED` row were
created; `freshness-status.ts --strict --require <tdi-subject>` has no registered TDI
subject to report CURRENT for.

This is a **bounded native residual** (unauthored registration machinery), not a
toolchain, pin, OS or authority blocker.

## 4. Executed evidence on the final committed subject (W7-partial, host gates)

HEAD `abf848c31`, tree `10fe3db44c77ccd502e508e8cd1125a40aa80401`, tracked-clean.

| gate | command | result | digest |
| --- | --- | --- | --- |
| extension typecheck | `bun run check-types` (apps/vscode; protos -> tsc -> compat -> webview) | exit 0, host-verified (`executable-evidence:cmd_myc0rvpxanuu55yy`) | d4e3255baea5715c0b1ea97fe55afb038b0a73832d925628efb29363a9fbae88 |
| repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | exit 0, host-verified (`executable-evidence:cmd_myc0traavzc3552f`); 31905 tracked paths, 0 ephemeral root fixtures, 0 non-portable paths | - |
| TDI witness regression | 5 files / 33 tests (four named TDI witness files + `tdi01c3.shared-binding-receipt.witness.test.ts`) | 33 passed, exit 0 | fa453d06e5622fefc6472c10290a094a2b5b272bf8086c9fcc259a4af0595658 |

Witness files executed:
`src/sdk/tdi01.deterministic-toolchain-injection.witness.test.ts` (8),
`src/sdk/__tests__/tdi01c1.production-composition-and-identity.witness.test.ts` (16),
`src/sdk/__tests__/tdi01c2.production-cutover-and-identity.witness.test.ts` (6),
`src/sdk/__tests__/tdi01c2.composition-shared-binding.witness.test.ts` (1),
`src/sdk/__tests__/tdi01c3.shared-binding-receipt.witness.test.ts` (2).

## 5. Reopen condition (ordered, exact)

1. Author the TDI composed family: `verification/tdi01c3.composed.roster.ts`,
   `verification/tdi01c3.composed.campaign.ts` (phases: model verify/audit, compiled
   correspondence, paired mutants), `status/tdi01c3.composed.receipt.ts` (strict parser),
   an adapter in `status/composed-proof-family.ts`, a registration builder in
   `status/registrations.ts`, and the ACT-owned evidence root in
   `SELECTIVE_ALLOWED_EVIDENCE_ROOTS` (`status/selective-requalify.ts`). Commit it as the
   qualifying subject S.
2. Run the campaign in the pinned shell
   (`XDG_CACHE_HOME=<writable> nix develop path:./tools/formal-verification`) at S; the
   receipt must record dafny 4.11.0, z3 4.16.0 / kind z3, node 22.x, the flake.lock
   nixpkgs rev and flake.lock sha256, and must stay inside the ACT-owned invocation root.
3. Commit the receipt, then
   `bun tools/formal-verification/status/selective-requalify.ts --execute --select <tdi-subject> --receipt-dir <dir>`
   to validate and publish the ACCEPTED row; commit the index delta.
4. `bun tools/formal-verification/status/freshness-status.ts --strict --require <tdi-subject>`
   must exit 0 with explicit CURRENT, MATCHED / COMPLETE_WHOLE_FILE closure, the
   accepted receipt and CURRENT dependencies.
5. Then execute W7 (`tdi-c3-seal`): the managed effective-context discriminator
   (Seatbelt direct + descendant required tool invocation) and the final host gates on
   the final commit.

`tdi-c3-seal` stays blocked by `tdi-c3-native` until step 4 passes.

## 6. Disposition

`D2` — TDI01_C3_BOUNDED_COMPOSITION_OR_FORMAL_EXECUTABLE_NATIVE_RESIDUAL. Source
composition, resolver conservation, formal verification/audit (W3), compiled
correspondence (W4) and paired mutants (W5) are closed and committed on the subject
above; the residual is the unauthored TDI native composed-proof registration, and with
it the W7 seal. `RCT_C6 = FROZEN_NOT_REOPENED`; `D3 = PRESERVED_NOT_REOPENED`; no push.
