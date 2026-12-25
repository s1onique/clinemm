# ACT-CLINEMM-AA-05-27 — W1 three-row scoreboard

Corpus denominator: **85 -> 88** unique positive occurrence keys (T01..T03 appended;
predecessor 85 preserved JSON-deep-equal, sha256 `0abef7d1…`). Supporting
observations excluded: **3** (SUP-01/SUP-02/SUP-03).

`DELIVERED` below means the *modelled capability seam* for the sub-objective was
exercised at the REAL registered seam in this ACT (real-seam witness row +
Dafny obligation + comparator). It is NOT a live dogfood execution claim.
`BOUNDARY` = the fact is not expressible / deliberately refused by the incumbent
surface. `OPEN` = not exercised in this bounded ACT (exact reopen condition
stated). `NOT_OBSERVED` = no execution/artifact/model evidence.

| Key | Card shape / observed state | Authority + identity fields | Material sub-objectives | Existing feature / seam | Classification | Original-shell admission |
|---|---|---|---|---|---|---|
| T01 | pending approval card under displayed task-scoped ALL (11.36.55, 00:12) | request bytes / governing decision / owner / grant / publication / terminal = UNAVAILABLE_FROM_TRACE; waits UNKNOWN; artifact UNBOUND | per-root custody (root/branch/HEAD/tree, short status, stash/worktree counts, primary tree, operation markers) + bounded evidence-dir roster + two-root origin-identity comparison | `inspect_git` (operationId-only, bound root) + `list_repository_files` (bounded) | custody facts **DELIVERED** at real seam (t01-custody: HEAD/tree/branch match, dirty=false, stashCount=0, isPrimaryWorktree=true, markers absent); raw stash/worktree entry lists, origin URL, credential **BOUNDARY** (never disclosed — t01-boundary); two-root authority **DELIVERED** (t01-authority: A admitted, B unbound REFUSED, zero head/tree disclosure); bounded inventory **DELIVERED** (t01-inventory: complete/missing/refused/cancelled/truncated distinct; truncated is never an exact roster). Origin-identity COMPARISON across A and B **OPEN** (no approved two-root comparison mechanism; `inspect_git` emits no origin URL). | UNAVAILABLE_FROM_TRACE |
| T02 | pending approval card (11.37.22, 00:38) | as above; the displayed elapsed label and screenshot alias only | exact revision-to-tree verification (B) + exact local provenance-ref check (A); separate local ref existence / clone identity | `inspect_git_history` mode=commit (real registered route) | immutable subject lookup **DELIVERED** at real seam (t02-commit: HEAD+ancestor exact tree, distinct keys; t02-order: reorder preserves identity+tree; t02-refuse: abbrev/ref-expr/branch/malformed/untrusted never yield a tree, untrusted refused); exact local ref-NAME check (show-ref --verify) and unreachable provenance object **BOUNDARY** (closed schema rejects a refname field; no ref-verify capability — t02-refname). Ref existence != remote presence != proof acceptance; ambiguous final displayed Git fragment NOT turned into arguments/capability. | UNAVAILABLE_FROM_TRACE |
| T03 | pending approval card (11.43.35, 06:51) | as above; completed Bun-test card is supporting only | determine whether Nix is usable as a configured tool in the task execution context (discovery != verified invocation != pinned devshell readiness) | toolchain readiness producer (`TOOLCHAIN_VERIFICATION_CATALOG`) + consumer (`TOOLCHAIN_READINESS_REQUIRED_TOOLS`) | **OPEN** — Nix identity is OUTSIDE the closed catalog (t03-catalog: exactly bun/bunx/node/npx, nixPresent=false, fixedArgv=true; t03-nix-absent: nix catalog entry undefined, no launch available for nix). Discovery/lookup/NIX_NOT_FOUND is not context-bound readiness. A bounded Nix-only producer+consumer extension is NOT undertaken (the existing four-tool contract is conserved); reopen condition: an operator-authorized ACT adds a single fixed `nix` identity (fixed `--version` argv, operator consent naming the added check, trusted context/freshness, no PATH fallback/devshell/store mutation) plus fresh C2-style producer obligations. | UNAVAILABLE_FROM_TRACE |

## Objective vs shell disposition
- All three: **objective** = the material fact the operator wanted; **shell**
  disposition = pending approval card (not replayed, not approved). The displayed
  composed shell requests were NOT invoked.

## Prior overlap vs new fact
- T01: recurrence of J05/O01/R01/S01/S04; NEW = two roots + origin-identity
  comparison combination.
- T02: reuse of the SDT-06 history family; NEW = exact-revision-to-tree and
  exact-local-ref fact requirements on that family.
- T03: recurrence of N04/P03/P04/Q04/Q05/R03/S03; NEW = explicit Nix identity
  outside the four-tool catalog.

## Actual production delta
- **NONE.** No production source was changed. The ACT is bounded coverage
  classification at the real incumbent seams only; no new tool, no allowlist,
  no Nix identity, no git interpreter, no object-transfer/ref tool.

## Honest evidence classes
- OBSERVED rows (10): t01-custody, t01-boundary, t01-authority, t01-inventory,
  t02-commit, t02-order, t02-refuse, t02-refname, t03-catalog, t03-nix-absent —
  emitted by the real registered seams on disposable inert fixtures.
- MODEL_ONLY rows (5): m-sameorigin, m-version-not-devshell, m-traversal-required,
  m-provenance-classes, m-availability (Dafny model only, excluded from match).
- Installed identity **UNBOUND**; MODEL_SELECTION **NOT_EXECUTED**; LIVE
  **NOT_OBSERVED**; UX_IMPROVEMENT **UNMEASURED**. Three displayed pending cards
  are NOT three proven committed approvals or waits.
