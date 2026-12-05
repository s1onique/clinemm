# ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01

**Title:** TWL Machine-Condition Admission and Verification Authority Integrity
**Repository:** `s1onique/clinemm` @ `main`
**Class:** Bounded production correctness repair
**Predecessor:** ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-RECON-01 (disposition `VERIFICATION_AUTHORITY_DEFECT_REPRODUCED`)
**Authorization:** C1: GO
**Status:** CLOSED — `TWL_VERIFICATION_AUTHORITY_SOURCE_QUALIFIED_LIVE_PENDING`

## W0 — Repository authority

| Fact | Value |
| --- | --- |
| ENTRY_HEAD | `28aff864efae52370f4fbe7003a2cb78b18eeb5f` |
| ENTRY_TREE | `9717c8843fe7ce7dc509bff7aa3c4abc8278d9ee` |
| SUBJECT_HEAD | `e6060e4963fe6eba2d4dd2c4f83a85cb7ea0361e` |
| SUBJECT_TREE | `7d9440858a3e57f58543caed144cdfe0c1e0d7c8` |
| ACTIVE_BRANCH | `main` |
| LEAMAS_VERSION | `0.1.0+dev.2b8587fa8d6f.20261130T235101Z` (declared `dev`, commit `2b8587fa8d6f…`) |
| LEDGER_AUTHORITY | `LEDGER_AUTHORITATIVE` — canonical ledger `.leamas/ledger/`; `leamas ledger validate` → **PASSED** |
| CANONICAL_ITEM | `EPIC-CLINEMM-IECR/TWL-VERIFICATION-AUTHORITY-01` — lifecycle `closed`, acceptance `accepted`, evidence quality `verified` |
| CANONICAL_ACT | `ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01` — verdict `closed`, terminal disposition `TWL_VERIFICATION_AUTHORITY_SOURCE_QUALIFIED_LIVE_PENDING` |

The predecessor reconnaissance commits (`359a9460…`, `7f095df1…`), the historical
workaround artifact and the predecessor evidence tree
`.factory/evidence/ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-RECON-01/` are preserved
untouched. The literal composite artifact exists ONLY inside an isolated test
fixture.

## W1 — The regression

The machine-verification grammar is closed: `exists:<path>` and
`structure:<path>:<marker|marker>`. There is no conjunction, disjunction,
parentheses or escaping, and there never was.

The former parser read a compound-looking `exists:` operand as ONE **literal**
path. With all three intended artifacts absent and only a literal composite
artifact present, the host issued a `verified` receipt, the obligation became
`Verified`, and the parent's `attest_completion` committed — reproducing the
unauthorized verification-contract outcome on the real production seam.

That characterization witness has been CONVERTED into a regression witness for the
corrected contract. The historical behaviour remains in Git history.

## W2 — Bounded grammar repair

The grammar stays atomic. Logical composition is expressed through separate
mandatory child obligations.

The reserved token now lives in ONE authority module,
`apps/vscode/src/sdk/task-work-ledger/machine-condition-grammar.ts`; the anchored
prefix and the unanchored token are derived from a single token source, so the
classifier and the parser cannot drift apart.

**Token boundaries.** The token is the literal word `exists` or `structure`,
case-insensitive, optionally followed by whitespace, then a COLON; it must not be
preceded by a word character, `.`, `-` or `_`. A SECOND occurrence is
compound-shaped ONLY when it is attached to the first by a logical separator
(`|` or `&`) or directly follows the first token's own COLON.

Rejected as `malformed_machine_condition`:

```
exists:A|exists:B|exists:C      exists:A&exists:B        exists:exists:A
exists:A|structure:B:M1         structure:A:M1|exists:B   EXISTS:A|EXISTS:B
exists : A | exists : B         structure:A:M1|structure:B:M2
```

Preserved: `exists:literal|pipe.txt`, `exists:<root>/docs/structure:notes.txt`,
`structure:report.txt:M1|M2`, and every other single-predicate condition.

The rejected forms route through the EXISTING
`malformed_machine_verification_condition:<ids>` refusal and the existing
admission scan. The guidance now states one predicate per condition, forbids
chained predicates, and points at separate mandatory child obligations for
conjunction. The refusal does not rewrite the condition.

## W3 — Verification and restored-session authority

The same canonical classifier stays authoritative wherever the production runtime
derives a verification contract.

* **W3.1 (unsettled, restored):** a restored ambiguous condition cannot obtain a
  NEW verified receipt (the host observation is `unavailable`) and cannot be
  discharged by a semantic attestation.
* **W3.2 (previously verified, restored):** the historical receipt is preserved
  byte-for-byte and the state is not rewritten, but the host refuses a NEW
  parent-completion decision that would rely on it
  (`invalidly_settled_condition_blocks_completion:<ids>`). No Elm transition
  change, no migration, no reopened historical session.

## W4 — Qualification

| ID | Witness | Result |
| --- | --- | --- |
| V01 | Historical compound-shaped proposal | refused as malformed, nothing committed |
| V02 | Literal composite artifact present, intended artifacts absent | no verified authority |
| V03 | Rejected condition and parent completion | contributes no authority |
| V04 | Repeated and mixed reserved prefixes | contract-defined malformed refusal |
| V05 | Ordinary pipe-bearing filename / colon-bearing path segment | valid verification preserved |
| V06 | Normal `exists:` predicate | positive and negative outcomes preserved |
| V07 | `structure:` with multiple markers | marker semantics preserved |
| V08 | Malformed condition submitted for attestation | refused |
| V09 | Mixed valid and malformed proposal | atomic admission preserved |
| V10 | Restored unsettled ambiguous obligation | no new verified authority |
| V11 | Restored previously verified ambiguous obligation | no improper new parent completion |
| V12 | Three valid separate mandatory children | parent completes only after all settle |

**W4.2 Positive composition.** Three separate children (`exists:A`, `exists:B`,
`exists:C`) were verified through the canonical path; the parent completion was
REFUSED while `C` remained unresolved (`unresolved_children:root`, blockedBy
`[c]`); after `C` was produced and verified the parent completed with zero
outstanding obligations. The repair does not remove the ability to express
conjunctive work.

**W4.3 Necessity.** The new restriction is LOAD-BEARING. With only it disabled in
a controlled test context (the grammar module is mocked; the production module
has no flag, environment switch or diagnostic bypass) the historical regression
REAPPEARS on the real production path: the compound condition is admitted again,
the literal composite artifact verifies it and the obligation settles `verified`.

**W4.4 Conservation.** The existing focused suites were run rather than
recreated: 105/105 tests pass across verification admissibility, admissibility
conservation, assurance and evidence intent, legacy settlement, host assurance
authority, semantic completion, snapshot authority and failed-verification
ownership recovery.

## W5 — Receipts

* `bun run test:vitest` (11 focused files) → **105 passed (105)**.
* New witnesses → **17 passed (17)**.
* `bun run check-types` → **exit 0**.
* Scoped `biome check` (7 files) → **no errors**.
* No Elm gate was executed: the production change does not touch the Elm contract
  or implementation.
* Executable receipts are bound to SUBJECT_HEAD
  `e6060e4963fe6eba2d4dd2c4f83a85cb7ea0361e`.

Evidence: `.factory/evidence/ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01/`.

## W7 — Bounded terminal cleanup (grammar compatibility contract)

A single bounded cleanup pass reconciled the reserved-prefix-shaped **literal
structure marker** contract, which the W2 statement had left ambiguous. The
terminal disposition of W6 is UNCHANGED.

**W7.1 The two shapes, checked against both parsers.**

| Shape | Predecessor parser | Corrected parser (before this cleanup) | Now |
| --- | --- | --- | --- |
| `structure:report.txt:exists:present.txt` | one structure predicate, marker text literal | refused (`malformed_machine_condition`) — an OVER-refusal | **PRESERVED** — one structure predicate, marker `exists:present.txt` read literally |
| `structure:report.txt:HEAD\|exists:present.txt` | one structure predicate, marker text literal | refused | **INTENTIONALLY RESERVED** — refused as `malformed_machine_condition` |

**W7.2 The reconciled contract.** The marker region of a `structure:` condition
is the whole remainder after the grammar's own path/marker separator, and the
marker text there is literal. So a reserved-prefix-shaped marker is a
legitimate operand when no logical separator attaches it, and it is
INTENTIONALLY RESERVED (refused, not given a meaning) when a `|`/`&` separator
attaches it — such an element is indistinguishable from a chained second
predicate. One further ambiguous form stays reserved: `exists:A:exists:B`,
because the `exists:` grammar gives a second colon no defined role, and the
predecessor's literal-path reading of it is the same literal-composite-artifact
shape this ACT closed. The grammar remains ATOMIC; no composition syntax and
no second evaluator were introduced; the reserved token still lives in ONE
authority module.

**W7.3 V10 strengthened.** The V10 witness now creates the LITERAL COMPOSITE
ARTIFACT in the disposable workspace BEFORE requesting verification of the
restored malformed condition, asserts every intended artifact absent, asserts
the EXACT host observation (`unavailable` with a malformed-condition cause, not
`verified` and not `unverified`), and asserts the absence of new settlement
authority (`verifiedCount` 0, `attestedCount` 0, `terminal` null, the
obligation still in `mandatoryOutstanding`).

**W7.4 Receipts.** Focused verification suites **11 files / 107 tests passed**;
`bun run check-types` → **exit 0**; scoped `biome check` over the three touched
files → **0 errors, 13 infos** (all pre-existing style infos in the two witness
test files; the production module reports no finding at all). The 13 infos are
classified truthfully in
`.factory/evidence/ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01/terminal-cleanup-run-receipt-lint.txt`.
No Elm gate was executed: the production change touches no Elm contract. No
packaging and no installed-runtime qualification were performed.

Evidence:
`.factory/evidence/ACT-CLINEMM-TWL-VERIFICATION-AUTHORITY-01/terminal-cleanup-grammar-compatibility.txt`,
`…/terminal-cleanup-run-receipt-focused-suites.txt`,
`…/terminal-cleanup-run-receipt-typecheck.txt`,
`…/terminal-cleanup-run-receipt-lint.txt`.

The production change and every witness are bound to the source COMMITTED in
`dbec89881e2959e5ffade64780905a1bc3afa9c8` (the successor of the predecessor
commit `df0c52aca4bc863745a756c80ea0ab4d9643069e`), not to an uncommitted
working tree.

## W6 — Terminal disposition

**`TWL_VERIFICATION_AUTHORITY_SOURCE_QUALIFIED_LIVE_PENDING`**

Live installed-runtime (VSIX) qualification is operator-owned and remains
pending; packaging and installed-runtime qualification were not authorized here.
