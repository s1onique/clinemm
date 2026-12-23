# ACT-CLINEMM-HAA-04-05 — BOUNDED EPIC CLOSURE AND DOGFOOD HANDOFF

- **ACT_ID**: ACT-CLINEMM-HAA-04-05-BOUNDED-EPIC-CLOSURE-AND-DOGFOOD-HANDOFF-01
- **EPIC**: HAA-04 — Context economics and projection integrity
- **CLASSIFICATION**: QUALIFICATION / EVIDENCE CONSOLIDATION ONLY — PRODUCTION DELTA = NONE
- **OPERATOR POLICY**: `DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF` for the context-economics
  attribution capture

## TERMINAL_DISPOSITION

**D1 HAA04_05_BOUNDED_EPIC_SOURCE_CLOSED_DOGFOOD_HANDOFF_READY**

The bounded HAA-04 source implementation is closed: the delivered guarantees and their
exact formal/executable receipts are conserved at their immutable evidence roots, a
representative current-source witness was executed, the host gates passed, the deferred
scope is explicit and the operator handoff is recorded.

## ENTRY_HEAD/TREE

- ENTRY_HEAD = `1ceba7df2f244379510262b1b2dd1e50fd741887`
- ENTRY_TREE = `4d080702a50259667048c02476b58adad9bb5b91`
- branch `main`, tracked + staged clean at entry (`git status --short` empty), no active
  Git operation. Protected stashes conserved: `cb839fdf` (`daf01-wip`), `7e501263`
  (`WIP on main`). Worktrees untouched (`/private/tmp/c5-baseline` existing + 11 prunable
  entries under `/private/tmp`).

## PREDECESSOR_CUSTODY_AND_BOUNDED_DELIVERED_GUARANTEES

See `EPIC_CLOSURE.md` for the full delivered-guarantee table (C1 text cap, C2 structured
aggregate, E1–E5 bookkeeping kernel + dogfood capture, C6–C8 scope/lineage/archive,
04-04 compaction economics trace repair). Summary of custody:

- Predecessor evidence roots verified byte-for-byte: 02-C2 25/25, 03-C5 32/32,
  03-C6-C1 42/42, 03-C7-C2-C1 24/24, 03-C8 13/13, 04-04 23/23 (`haa0405-predecessor-manifest-verify.log`).
- HAA-04-01-C1: 20/22 — the 2 differing entries are the repo-root projection/refusal
  source files later composed by C1/04-02; its own 16 evidence files are byte-identical.
  Expected supersession, conserved through the composed models.
- HAA-04-04's recorded custody-hint commits (`4c8cf884…`, `f93f26d7…`) are NOT Git objects
  in this checkout (they belong to the qualifying clone); the evidence bytes are conserved
  here (23/23) and are carried by `071ec8a60` + `1ceba7df2`, ancestors of ENTRY_HEAD.
  Content custody, not ancestry — recorded honestly.

## FORMAL_PROOF_AUDIT_MUTANTS_ORACLE_AND_SOURCE_CORRESPONDENCE_CONSERVATION

See `formal-coverage.md`. Per-stage results conserved unchanged: 04-01-C1 52/0 + 17-row
correspondence; 04-02-C2 include set 176/0; 04-03 kernel 49/0; C5 100/0 (29 oracle rows /
30 tests, 13 mutants); C6-C1 100/0 (430 oracle rows); C7 130/0; C7-C1 158/0; C7-C2 200/0;
C7-C2-C1 13-row archive oracle / 14 tests + namespace witness; C8 7/7 + 19/19, 200/0, no
production delta; 04-04 239/0 (include closure), `dafny audit` 0 findings, 6/6 mutants
rejected, correspondence 21 rows / 26 oracle rows / 0 failures.

The 04-04 executed audit receipt (`haa0404-dafny-audit.log`, sha256
`c40b7394c6b9c33baae94cdd718de528c1db1ce60d663d1601a016c2aa00d9ed`) is retained and
distinguished from the static no-bypass scan. No mandatory audit/receipt was missing; no
proof was duplicated or invented. Historical verification counts are NOT summed as unique
obligations.

## CURRENT_REPRESENTATIVE_SOURCE_WITNESS_AND_PROFILE_ACTIVATION

Small focused NON-NETWORK offline campaign on the current source (no new campaign, no new
witness created; existing witnesses reused):

| Session | Command (cwd) | Result |
|---|---|---|
| C1 text cap + refusal, C2 structured aggregate + composed omission | `bunx vitest run --config vitest.config.ts src/session/services/message-builder-shape-invariant.haa0401.test.ts src/session/services/message-builder-refusal-authority.haa0401c1.test.ts src/session/services/message-builder-structured-aggregate.haa0402.test.ts src/session/services/message-builder-composed-omission.haa0402c2.test.ts` (`sdk/packages/core`) | EXIT 0 — **33/33 passed** (12/5/9/7) |
| Dogfood activation + public-OFF + C4 prep→attempt→usage→archive + archive scope | `bunx vitest run src/sdk/__tests__/haa0403c3-dogfood-activation-and-projection.witness.test.ts src/sdk/__tests__/haa0403c4-dispatch-identity-binding.witness.test.ts src/sdk/__tests__/haa0403c7c2-archive-scope-qualification.witness.test.ts` (`apps/vscode`) | EXIT 0 — **19/19 passed** (6/2/11) |
| 04-04 compaction economics witness | `bunx vitest run --config vitest.config.ts src/extensions/context/compaction.economics-composition.haa0404.test.ts` (`sdk/packages/core`) | EXIT 0 — **7/7 passed** |

Profile / registry verified in source (not only in prose):

- `apps/vscode/src/sdk/dogfood-feature-profile.ts` entry
  `haa0403-context-economics-attribution-capture`: `classification: "DOGFOOD_DEFAULT_ON"`,
  `behaviour: "OBSERVES"`, `authorityImpact: "NONE"`,
  `overrideEnvVar: "CLINEMM_HAA_CONTEXT_ATTRIBUTION_CAPTURE"`, `stableDefault: false`,
  `dogfoodDefault: true`, `dogfoodOnly: true` — operator-approved
  DOGFOOD_DEFAULT_ON_PUBLIC_STABLE_OFF, sole arming authority
  `CLINEMM_RUNTIME_PROFILE=dogfood`, explicit disable honored and never re-armed.
- The projection/refusal fixes (C1/C2 bounds) and the compaction trace allowlist literal
  are incumbent core behavior, NOT gated by that attribution capture.
- `sdk/packages/core/src/observability/latency/latency-trace.ts` `LATENCY_METADATA_ALLOWLIST`
  contains `"requestInputTokens"` (the 04-04 repair) alongside the already-admitted token
  counts; no raw candidate arming, no new privacy surface, retention unchanged.

No skipped mandatory row. No live call, no build/install of VSIX.

## ACTIVE_SOURCE_ADMISSION_AND_HOST_GATES

- **SDK artifact freshness (current import authority)**: the extension route consumes the
  compiled SDK closure. The first `bunx tsc --noEmit` run FAILED on a STALE
  `@cline/core` declaration (`dist/runtime/command-policy/reformulation-classifier-internal.d.ts`
  lacked the AA-05-15 exports; 6 errors in `aa0515…`, `sdk-interaction-coordinator.ts`,
  `sdk-tool-policies.ts`). This was NOT repaired in source. The incumbent freshness
  prerequisite was run (`bun run verify:sdk-artifact-freshness` → `FRESH_AFTER_REBUILD`,
  exit 0), then the `@cline/core` dist rebuild (`bun run build`, exit 0), after which the
  extension typecheck is exit 0 with 0 output lines. Receipts:
  `haa0405-sdk-artifact-freshness.log`, `haa0405-core-dist-rebuild.log`,
  `haa0405-extension-typecheck.log`.
- **repository-hygiene** (`bun factory/scripts/check-repository-hygiene.ts`): PASS — 25508
  tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths
  (`haa0405-repository-hygiene.log`).
- **extension-typecheck** (`bunx tsc --noEmit`, `apps/vscode`): exit 0, 0 lines
  (`haa0405-extension-typecheck.log`).
- **Active native source-admission manifest**: unchanged bound subjects conserve the
  accepted native qualification; no new global adversarial packaging run was performed
  (no packaging authorized).
- **Pre-existing residue preserved verbatim, not reopened**: the unrelated archive-growth
  fixture discrepancy (482 vs 481) and core baseline diagnostics are reported unchanged.
- **No production delta**: `git status --short` shows only this ACT's evidence directory.
  Protected stashes conserved.

## EXPLICIT_DEFERRED_SCOPE_AND_NONCLAIMS

Deferred (deliberately, not unimplemented P0 in the accepted bounded scope): mixed media /
ineligible structured aggregates; adaptive model-window / whole-request token ceiling
beyond incumbent authority; full provider normalization, provider-wire/cache equivalence;
richer E3 final-prefix/supersession observation; general compaction factual availability /
causal ROI; live validation and pricing.

Non-claims kept: no token/cost savings; no LIVE qualification; no installed-VSIX
qualification; no all-provider normalization; no causal cost/cache claim; the signed
composite estimate delta is a proved contract, not a new consumer output. No HAA-05
selected. Reopen HAA-04 only on concrete user need or an executed contradiction.

## DOGFOOD_ARTIFACT_IDENTITY_AND_MEASUREMENT_HANDOFF

`DOGFOOD_HANDOFF.md` holds the operator-owned procedure: manual build-only
`python3 scripts/build-dogfood-vsix.py` from the operator-selected clean checkout with the
mandatory native VTK qualification enabled (no gate bypass), recording source HEAD/tree,
build version/timestamp, artifact filename/path, bytes, SHA-256 and packaging exit; install
only by operator decision; observed profile recorded separately. Current artifact
READY/INSTALLED/LIVE = NOT_ESTABLISHED until those actions happen.

Measurement guidance: ordinary dogfood only (no additional paid inference authorized);
inspect `cache-evidence-projection-attribution.jsonl` and `cache-evidence-summary.json`
and the compaction decision/dispatch trace; content-free capture; compare like-for-like
provider/model, usage semantics, input population, cache basis and workload; keep
estimated scoped projection changes separate from actual input tokens, auxiliary
compaction work, latency and cost; no implied price; no causal savings from adjacent
before/after, fingerprint equality, byte delta, missing cache counter or different
routes/workloads.

## PRODUCTION_DELTA

NONE — the only working-tree change is the ACT-owned evidence directory below.

## SUBJECT_HEAD/TREE and FINAL_HEAD/TREE

Recorded in `FINAL_HEAD.txt` at commit time.

## EVIDENCE_ROOT_AND_SHA256_MANIFEST

`.factory/acts/ACT-CLINEMM-HAA-04-05/` — `SHA256SUMS`; verify with
`shasum -a 256 -c SHA256SUMS` from that directory.

## HOST_LEDGER_SETTLEMENT

`repository-hygiene` and `extension-typecheck` settled by the host on the committed
subject; `root` settled by evidence-backed semantic attestation. Settlement detail is
recorded in the ledger, not re-derived here.

## Mandatory invariants

- CURRENT_VSIX_PACKAGING=NOT_ESTABLISHED
- LIVE_QUALIFICATION=NOT_EXECUTED
- TOKEN_OR_COST_SAVINGS=NOT_ESTABLISHED
- VSIX_INSTALL=NOT_AUTHORIZED
- PUSH=NOT_PERFORMED
- HAA04_OVERALL=BOUNDED_SOURCE_COMPLETE

## NEXT_SINGLE_STEP

HAA-04 bounded source engineering CLOSED. The next step is operator-owned build,
installation and ordinary dogfood measurement, or an operator-selected other epic. Do not
autonomously expand HAA-04 or begin HAA-05. STOP.
