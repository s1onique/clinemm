# ACT-CLINEMM-OPD-01-C9-C2-C12 — P+ SEMANTIC MUTATION AND EXACT QUALIFICATION CLOSURE

**Bounded P+ qualification ONLY. PRODUCTION_DELTA=NONE. QUALIFICATION-ONLY.**

This ACT closes the residual bounded P+ qualification obligations left by C11:
M1/M3/M5, K09, the complete actual transitive proof/audit, fail-closed drivers,
current-subject replay/identity, the final seal and the targeted lint/diff and
host gates. It does **not** promote overall OPD, does **not** qualify any
artifact and does **not** claim live behaviour.

## 0. Actual entry and custody rebind

| | |
| --- | --- |
| Branch | `main` |
| Working tree on entry | clean |
| **Actual entry HEAD** | `4c251ff1a467c2f19a4c179c27dca8b1855117c4` |
| **Actual entry TREE** | `ef493f6166003fb654eedf8b436a40b5951f37bd` |
| Contract-declared entry HEAD | `28db4e0c77d15f6f48e9a5c526e32de3f95ebb04` |

The contract-declared entry commit **is an ancestor** of the actual HEAD; HEAD
had advanced by 40+ commits of unrelated work (MPS-02, IWAD-01-C9/C10/C11,
LRI-01, AA-05-33, TWL, ESPC, C6/C7). No artificial ancestry floor, no
reset/rebase/cherry-pick/stash and no unrelated dirt was used: the **actual
subject was rebound to the live HEAD** and every qualification was executed
against it.

C11 source anchors verified byte-exact against the working tree:

- `opd01c9c2c11.p-plus-decision-terminal-successor.dfy`
  `6f1a288693c29a9d39eb138c8beddee7454e204b3a2e01f038265a91aeaae1cc`
- `opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy`
  `cb876eecfb5ec549970ee6a6b36eb0fbd895929c73a5d6875d28160cb310bbd7`
- `opd01c9c2c11.p-plus-correspondence-comparator.ts`
  `dc59792cbd7217fdd3ffe5cf772dfa62c48f6d6e1eb42be771c60c716dbb287c`
- `opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts`
  `e0b7fd8fef9bfed5a681a696b1e9273fabb8570f29f835678d203f6597b3f0b4`
  — **at `apps/vscode/src/sdk/__tests__/`**, not `.../tests/`. The C11 seal
  driver hashed a nonexistent `.../tests/` path for the C9 witness; the real
  C9 witness also lives under `__tests__/`.

C9 (frozen) anchors confirmed unchanged through the closure hashes below.

## 1. W1 — mutation first

A unique outside-repo scratch was created with `mktemp -d` (no stale `/tmp/c11q`
reuse); the ACTUAL current 14-member closure was copied into it and independently
hashed.

**Positive control (unmutated):** `dafny verify` on the C11 model exit 0
("10 verified, 0 errors"); harness build exit 0 ("2 verified, 0 errors"); node
oracle exit 0 → **rows=9 fields=216**, js 229791 bytes
`d3e3914c1a2d2caabd12ac1f33982c6b067a47db995fbdb104f0ef2d91c303c4`.

Every model-level mutant got an **explicit `dafny verify <mutated model>`** (a
harness build does not verify included model files) and the log was graded
**fail-closed**: `PROOF_KILL` only for a genuine verification-error count, any
parse/resolution/type/tool/timeout/permission failure is `INVALID_TEST`.

| ID | discriminator | disposition |
| --- | --- | --- |
| M1 | live-slot guard removed (`if o.c9.approvalSlot == 0 then o` → `if false then o`) | **PROOF_KILL** exit 4, "9 verified, 1 error", postcondition at model line 249 = C11_L1 (decision without live approval is a no-op). This is the C11_L1 refusal/no-op obligation only; it does not claim all unmatched-identity cases. |
| M5 | owner equality removed from `OpTerminal` | **PROOF_KILL** exit 4, "9 verified, 1 error", postcondition at line 308 = C11_L4 (foreign terminal rejected, no settlement). Model-only foreign-occurrence discriminator, not a new live trace. |
| M3 (original) | guard dropped, `executor := 1` saturates | **NOT_REJECTED** — verify exit 0 "10 verified, 0 errors" ⇒ **EQUIVALENT_REPLACED** on the reachable 0/1 counter domain, **not** a kill and not a reduced denominator. |
| M3 (replacement) | guard dropped on the ADDITIVE count | **PROOF_KILL** at C12_L2 — see §2 |
| M2 / M4 / M6 / M7 | duplicate consumption / extra continuation write / wrong yield phase / duplicate settlement multiplicity | all **PROOF_KILL** (lines 235 / 290 / 334 / 334) |

Every mutant used exactly one uniquely-anchored substitution
(`MUTATION_ANCHOR_COUNT=1`) and produced a distinct mutated SHA-256.
`RESTORE|BYTE_EXACT` over 14 members and `REPO_CLOSURE|UNTOUCHED`.

## 2. The C12 versioned successor and the M3 replacement

C11's saturating counter makes the "duplicate executor admission" mutant
observationally equivalent. A **versioned C12 qualification successor** was
therefore created, preserving the C11 file bytes and every composed
transition/lemma:

- `tools/formal-verification/verification/opd01c9c2c12.p-plus-executor-admission-successor.dfy`
  `f6f9f9d466b1ddf19511d03ae9b4a1dc60832ab52120f5bd52888bc1a4ccbcb6`
- `...harness.dfy`
  `17b4562d6d973f1f5b7269cc3303922b39c30f12852ab50cd4fabb4c1d292ff2`

It includes the C11 model **byte-exact** and re-states exactly one boundary:
`OpExecutorAdmit` **retains** the real one-admission guard
`o.decisionApproved && o.c9.executor == 0` and uses an **additive** admission
count `executor := o.c9.executor + 1`. Every other operation delegates to
`M11.ApplyC11`, so the activation/bind/mint/decision/continuation/terminal/
settlement transitions *are* the frozen C11 transitions.

- positive control: C12 model verify exit 0 "4 verified, 0 errors"; C12 harness
  verify exit 0 "2 verified, 0 errors".
- `C12_L0` made executable: the C11 and C12 oracles are **byte-identical**
  (`e6f8dc71e852894d35618983cf05d57b5b6b7ae804961a0d7bad542b049116dc`),
  both rows=9 fields=216.
- M3 replacement (guard dropped): **PROOF_KILL** exit 4, "3 verified, 1 error",
  postcondition at C12 line 129 = `C12_L2` (duplicate admission must not
  increase the counter). The proof-killed model does not compile (build exit 4);
  **the verifier was not disabled** to manufacture a compiled RED. The contract
  permits this: an exact appropriate proof-obligation failure is sufficient.
- roster/schema left **frozen**: no extra duplicate row is claimed as a real
  witness, and no production duplicate injection/repair is claimed.

## 3. W2 — K09 and the fail-closed driver

C11's `w3-qualification.sh` left K09 without its transformation and stranded
K10..K14 after an unconditional `W3_DONE`. The C12 driver runs **every** control
before any completion status and derives its status from observed counts only.

- **K09 first**: a structured JSON mutation of the actual `RAW_OBSERVATIONS`
  block sets `approvalRequestId` to *that block's* `runId`
  (`run_6eXCfRsz`), preserving valid JSON and every observed row byte-exact.
  Verdict: exit 1, `status=RED`, **rows=[], executedRows=0, comparedFields=0,
  passedFields=0**, reason
  `observed:raw: approvalRequestId is NOT distinct from runId (identity collapse)`.
- **K01..K14**: all 14 rejected at their **intended** condition, each transform
  verified to have changed its target (`occurrences=1`), including K04 (real row
  order defect) and K08 (`UNDECLARED field "extra"`).
- Positive: exit 0, `status=GREEN`, 9/9 rows, 216/216 fields, 0 problems,
  0 mismatches.
- **Independent admission binding** (`evidence/admit-c12.py`) runs *ahead of*
  comparison and refuses a **coherent-but-stale** receipt: stale subjectHead
  `28db4e0c7` (the contract-declared older entry), stale `generationRunId`, and
  an unbound oracle artefact were each refused. Raw-identifier coherence alone
  is explicitly **not** claimed to prove current source identity.

## 4. W3 — required final exact-subject qualification

- **Transitive closure**: 16 deduplicated members derived from the *invoked*
  harnesses (C12 + C11 harness roots), hashes in
  `evidence/proofs/closure.sha256`; includes the exercised C11/C12 and the C9
  conservation anchor.
- **Per-file `dafny verify`**: 16/16 exit 0, **0 errors** in every file
  (2, 4, 10, 17, 11, 12, 7, 22, 5, 41, 46, 59, 49, 32, 70, 2 verified).
- **Per-file `dafny audit`**: 16/16 exit 0, "auditor completed with 0 findings".
- **Assumption adjudication**: **0 real** findings; 9 matches are `//`
  documentation comments (listed explicitly as `COMMENT_ONLY`). No `assume`,
  `{:axiom}`, `verify false`, hidden skipped module or weakened inherited
  invariant.
- **Fresh build+node**: c11 harness exit 0 (js 229791 bytes `d3e3914c…`),
  c12 harness exit 0 (js 235487 bytes `866e7904…`), c12 model exit 0; oracles
  rows=9 fields=216, byte-identical.
- **Fresh real witness** (C11 P+, incumbent Vitest): exit 0, "Tests 1 passed (1)",
  9 observed rows, 1 raw block. **Comparator exit 0, GREEN, 9/9 rows,
  216/216 fields, 0 problems, 0 mismatches.**
- **Terminal provenance (row 08)**: ownerOcc=11,
  writer=`session-event-turn-complete-resumable-straggler-preserve`,
  phase=`awaiting_followup`, settlements=1,
  settledWriters=`session-event-turn-complete-resumable-straggler-preserve`,
  executor=1, approved=yes, admit=admitted.
- **M1..M7**: **7/7 killed** (M1, M2, M4, M5, M6, M7 at their C11 obligations;
  M3 at `C12_L2`).
- **M8 harness-level nonexercise control**: harness verify exit 0 (so harness
  proof does **not** catch it — recorded separately), build exit 0, compiled
  rows=9/216, **comparator exit 1, status RED**, 2 problems / 6 mismatches,
  first problem
  `expected:C11_POS_08_EFFECTIVE_COMMITTED_SETTLEMENT:normWrites: value 6 is BELOW the declared floor 7`.
  A valid compiled nonexercise discriminator does establish comparator
  sensitivity.
- **Fresh distinct-scratch replay**: build/run exit 0, expected deterministic
  (identical SHA-256), witness exit 0, comparator exit 0 GREEN 9/9 216/216.
- **Conservation** (incumbent commands): C9 frozen route exit 0, 8 expected
  rows, "Tests 3 passed (3)", comparator GREEN **8/8 rows 134/134 fields**;
  C8 "Tests 2 passed (2)"; C4 P+ "Tests 1 passed (1)".

## 5. W4 — seal, gates and disposition

Drivers repaired (not production): the seal no longer runs inside a loop, the
manifest is written **once** after validation and copying, every required file
is checked (nothing suppressed), and a missing artefact or failed count exits
nonzero. `W4` records `SEAL_VALIDATION|PASS` only when every observed count
holds.

- Targeted Biome: **no qualification TypeScript was changed** (the ACT adds
  `.dfy`, `.sh` and `.py` only), so there is nothing for Biome to check; this is
  recorded rather than claimed as a pass. Scoped `git diff --check` is clean.
- C11 historical note: the recorded C11 digest mentions two blank lines at EOF.
  Nothing in C11 history was mutated; any formatting-only residue there is
  **P2** and left frozen.
- Two commits: a **source** commit for the C12 qualification changes, then an
  **evidence-only** seal commit.
- Host gates `repository-hygiene` and `extension-typecheck` were run **last**,
  on the final clean committed subject `218d8310263510759cbfd9effcc8d8f38b5a36e8`
  / tree `9c5b63e169ecd9a56c581bdcf16fdd6ad3e89eb4`. Observed receipts:
  - `repository-hygiene` — **verified**, receipt
    `executable-evidence:cmd_my66dnxbyqnql71o`.
  - `extension-typecheck` — **unverified / fail**, receipt
    `executable-evidence:cmd_my66dtmulmn3w1if`. Reproduced directly:
    `bun x tsc --noEmit` in `apps/vscode` exits 2 with exactly ONE error,
    `src/sdk/slash-command-expansion.ts(203,16): error TS2339: Property
    'invocationMode' does not exist on type 'AvailableRuntimeCommand'`.
    This defect is **pre-existing at the entry subject and out of C12 scope**:
    `git diff --stat 4c251ff1a..HEAD` shows the two C12 commits add only this
    ACT directory plus the two `opd01c9c2c12.*.dfy` files — zero `apps/vscode`,
    `packages` or `sdk` changes. Its origin is another ACT:
    `git log -1 -- apps/vscode/src/sdk/slash-command-expansion.ts` =
    `0ef43ea0516991e70fdc306496116600e0a7f10c` "ACT-CLINEMM-MPS-02: portable
    skill invocation mode + description discovery", which changed both the
    consumer and the `AvailableRuntimeCommand` type/producer surface. C12 is
    qualification-only with `PRODUCTION_DELTA=NONE` and holds no authority to
    repair production, so it cannot clear this gate itself.

## 6. Disposition

**D1** is claimed **only** for this C12 bounded P+ source qualification, and only
because every predicate above was executed and satisfied. Overall OPD is **not**
promoted, `P-` stays deferred, canonical VTK/CQ is out of scope, and
artifact/live qualification remains operator-owned.
