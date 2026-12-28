# c4-dafny — F01–F07 verification, audit and executable harness receipts

Toolchain: `dafny --version` → **4.11.0** (host PATH). No `assume`, no `axiom`,
no `verify false`, no suppression. Each obligation is stated as a `lemma` whose
`ensures` is DERIVED from the model functions; no reflexive/expected-constant
assertion and no `{ }`-with-`assume` shortcut.

Subject (committed with this receipt):

| Artifact | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/twl-tac01.task-applicability-and-conversational-completion.dfy` | `5dad65ebdb9fc08756e7ab56f4e82c06c057d2a11e5d5a8955492c6eb96a119a` |
| `tools/formal-verification/verification/twl-tac01.task-applicability-and-conversational-completion.harness.dfy` | `308fd7b9a9f569c7f7926b473e6d4b23c2f10306759da38cc7c4a171dad909ba` |
| `tools/formal-verification/verification/opd01c1.pause-occurrence-authority.dfy` (incumbent R03 model) | `79ec39aa5437335ef612e7b95e10d7d9469ad83541b865084ea0d17da879163b` |
| `.factory/evidence/twl-tac01-c4/dafny-oracle-rows.txt` (raw compiled oracle stream, 43 rows) | `6da6441d1fd1dd9cd81d4dfb036a2ce9ee63f86347f9fc7e69d68c0cfc1518f8` |

## Verification (zero errors)

| Command | Result | Receipt |
| --- | --- | --- |
| `dafny verify twl-tac01.task-applicability-and-conversational-completion.dfy` | exit 0 — **21 verified, 0 errors** | `cmd_my7xbmixwjkru1up` |
| `dafny verify twl-tac01.task-applicability-and-conversational-completion.harness.dfy` | exit 0 — **3 verified, 0 errors** | `cmd_my7xbmixjgcc2omr` |
| `dafny verify opd01c1.pause-occurrence-authority.dfy` | exit 0 — **34 verified, 0 errors** | `cmd_my7xam03rdhbl6c8` |

## Audit (zero findings)

| Command | Result | Receipt |
| --- | --- | --- |
| `dafny audit twl-tac01.task-applicability-and-conversational-completion.dfy` | **0 findings** | `cmd_my7xbmix3f4cwkms` |
| `dafny audit twl-tac01.task-applicability-and-conversational-completion.harness.dfy` | **0 findings** | `cmd_my7xbmixhyot25rp` |
| `dafny audit opd01c1.pause-occurrence-authority.dfy` | **0 findings** | `cmd_my7xam03cbhyvlab` |

## Executable harness (compiled oracle, NOT a handwritten mirror)

`dafny run --target:py twl-tac01.task-applicability-and-conversational-completion.harness.dfy`
→ exit 0, **43 rows** (`C4_01` … `C4_43`), captured raw to
`.factory/evidence/twl-tac01-c4/dafny-oracle-rows.txt` (`cmd_my7xcb353xwx0v7e`,
`cmd_my7xc484v9fznkdg` digests). Every emitted field is computed by the verified
model functions; the harness contains no expected-value table.

Host note: `dafny run` with the default C# backend cannot compile in this
sandbox (`~/.dotnet/8.0.424.toolpath.sentinel` — `System.UnauthorizedAccessException`),
so the oracle route is the incumbent `--target:py` route already used by
`aar01c1`/`aar01c3` correspondence checks. This is an environment limitation of
the C# backend only; it is not a green build claim for C#.

## F01–F07 lemma map (all verified)

| Lemma | Load-bearing property |
| --- | --- |
| `F01_TrustedPerRequestScopeOnly` | Only a trusted per-request positive scope yields ENGINEERING; absent request ⇒ UNESTABLISHED and 0 automatic checks; second start cannot consume/transfer a grant; distinct equal-valued owners differ (`token` minted per binding); late-owner and ownerless release conserve the live binding while valid owned release clears it; valid restore conserves scope; missing/inconsistent restore mints nothing and never re-reads the request. |
| `F02_CommittedObligationsAndConflict` | Committed obligations are conserved under every scope decision; ANSWER_ONLY + explicit mandate schedules 0 checks and cannot qualify; a mandate alone is never evidence; engineering + settled evidence + satisfied qualification qualifies. |
| `F03_AcceptedAnswerOccurrenceEvidence` | A resolution implies accepted ∧ nonempty ∧ current ∧ exact occurrence/owner/epoch ∧ AnswerDelivery condition; unaccepted, empty, superseded, wrong-epoch, wrong-occurrence, foreign-owner and absent candidates are inadmissible; C10 implies settled; publication implies C10 ∧ committed. |
| `F04_SemanticDeliveryConditionAndDependencies` | Only AnswerDelivery with resolved evidence, settled dependencies, authorized actor and exact revision settles; a transcript cannot discharge artifact/machine/engineering/prose conditions; unresolved child, unauthorized actor and inexact revision cannot settle. |
| `F05_AppliedCompletionDeadEndCause` | Applied current dead-end ⇒ cause 3; requested-only, wrong authority, missing canonical prefix and unknown evidence ⇒ 0; operator (1) and stagnation (2) causes conserved; an earlier cause is preserved by `ComposeCause`; a stop never commits success. |
| `F06_C10PrecedenceAndSinglePublication` | Publication rows are ≤ 1; one row requires C10 ∧ committed; C10 implies settlement; an accepted answer or a stop cannot independently assert success. |
| `F07_OptionalTelemetryIndependence` | Differential theorem: for every authority input, all four telemetry dispositions produce the identical outcome; telemetry never creates authority (absent grant stays UNESTABLISHED with 0 checks). |

## Declared abstraction limits

The model abstracts English factual correctness, real UI/runtime behaviour,
concurrency, storage durability and hashing. It proves the DECISION CONTRACT;
executable obligations live in the repository witnesses and in the compiled
correspondence oracle (c4-correspondence).
