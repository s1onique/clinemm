# ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 — terminal report

Bounded experiment on `EPIC-CLINEMM-IECR/CMP-04`. Entry HEAD
`025ca12e559b75f7614ffd6ba49c240e3ea0b8e5`. No Kurchatov modification, no
vocabulary expansion, no parser relaxation, no publication-authority expansion,
no Factory infrastructure development, no VSIX build, no forced compaction, no
live-provider experiment, no output-budget increase.

## W0 — Entry and correction

The six authorized predecessor changes were preserved (item summary/evidence
association, the reconnaissance terminal report, the successor decision, the
reconnaissance evidence record and the two knowledge records) and **corrected
before commit** through the native ledger CLI (`knowledge add`, `decision add`,
`update --summary`, `evidence add`). The predecessor artifact is preserved
byte-exactly (sha256 `88ad4bcd…`, 9 029 bytes); the correction is a separate
companion artifact, so the registered digest stays valid and nothing is
withdrawn.

| Corrected constant | Value |
|---|---|
| `CACHE_READ_COUNT_MATCH` | **EXACT** (82 293 + 141 = 82 434) |
| `PARENT_CACHE_DONOR` | **INFERRED** |
| `RENDERED_PREFIX_IDENTITY` | **NOT_ESTABLISHED** |
| `NEW_CONVERSATION_TOKEN_COUNT` | **NOT_ESTABLISHED** |
| Remaining input tokens | **14 975** |
| 12 080 bytes | reconstructed suffix **measurement** |
| 7 552 bytes | offline compact-rendering **measurement** |
| 37.5 % reduction | **bytes**, not tokens |
| ≈ 4 100 suffix tokens | **heuristic estimate** |
| ≈ 10 800 remaining unattributed tokens | **estimated residual** |
| Actual suffix token contribution | **UNKNOWN** |
| `SUFFIX_NOT_DOMINANT` | **NOT_ESTABLISHED** |
| 1-of-7 representability | **sample-level qualitative assessment**, not a general knowledge-quality metric |
| Generic-record fan-out | **hypothesis** |

Reconnaissance was not reopened; no measured population changed.

## W1 — The single semantic change

`PCK_EXTRACTION_OBJECTIVE` (`prefix-preserving-route.ts`) is replaced by the
selective objective. Identity:
`ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01/selective-objective-v1`.
The broad predecessor string is conserved verbatim as
`PCK_PREDECESSOR_EXTRACTION_OBJECTIVE`.

Selected wording (rendered into the `--- EXTRACTION OBJECTIVE ---` section of
the suffix): at most three high-value records from the authorized source
interval; only findings faithfully representable in the available closed
vocabulary; omit what cannot be represented and invent no vocabulary value,
field or evidence reference; prefer consequential reusable observations over
routine tool-execution facts; do not enumerate, repeat or reproduce source
contents; use the minimum evidence references necessary; `{"records":[]}` when
no eligible finding exists; one JSON object, no commentary, stop.

CONSERVED, unchanged by this experiment: the parent system prompt, the parent
message projection, the visible tool schema, the narrowed source-reference
authority (the canonical ∩ B′ intersection), private reasoning's non-authorizing
status, the reference bindings and observation metadata, the closed vocabulary,
`PREFIX_PRESERVING_EXTRACTION_CONTRACT` (every prohibition), the parser
(`extractCheckpointJson`), the publication gate, the 4096-token ceiling, the
`qwen-strata-v1` provider policy (`reasoning_effort: none`, `temperature: 0.1`,
`json_object`), the structured-output compatibility correction, the 180-second
deadline and the one-physical-attempt policy.

NOT implemented here: compact rendering, reference aliases, a relocated terminal
directive, any cardinality enforcement.

## W2 — One-shot generation discriminator

No existing local seam can produce the ALREADY-FAILED public text: the attempt
boundary is the only place that ever holds it, and it was not retained. A
bounded reuse of the existing PCK capture subsystem is therefore added rather
than a new subsystem:

`recordPckPublicResponseSpecimen()` in `pck-capture.ts`, wired at the single
`executePckAttempt` public-text boundary, AFTER the attempt's own size,
emptiness and parse checks.

- env opt-in `CLINEMM_PCK_PUBLIC_RESPONSE_SPECIMEN=1` (DEFAULT_OFF; `"true"` is refused)
- at most ONE specimen per process (one selected PCK attempt)
- refused unless the route is `b_prime` AND the operator selected `qwen-strata-v1`
- public text only: byte size, character count, head and tail excerpts of 512
  characters each, and the attempt's own parse result
- reached only after `MAX_PCK_RESPONSE_CHARS`, so the existing response bound holds
- directory `0o700`, file `0o600`, under the shared data directory
- no prompt, no reasoning, no tool-result body, no tool argument, no credential
- no Git, evidence-bundle or ledger publication of the contents
- `void` return, no caller state mutated, no decision reads it, all filesystem
  errors swallowed ⇒ no state-semantic delta, no additional inference, and a
  diagnostic failure cannot change extraction or publication behaviour
- removal trigger: first usable specimen or `CAPTURE_INSUFFICIENT`

**No adapter or transport change was required**, so the "broad adapter change"

## W3 — Focused qualification

Reused production composition, transport, runtime and publication witnesses.
Focused suite: `bun x vitest run --config vitest.config.ts
src/extensions/context/precompaction-knowledge-checkpoint/` → **32 files / 281
tests passed** (31 predecessor files, 271 tests, unchanged; plus the new
`pck-selective-extraction-experiment.w1.test.ts`, 10 tests).

| # | Property | Witness |
|---|---|---|
| 1 | the experimental objective reaches the actual B′ suffix | new `W1.1` |
| 2 | ordinary inference is unchanged | `pck-output-budget…w1` `W3.6` |
| 3 | legacy extraction is unchanged | `pck-default-off-equivalence` `G5.2` |
| 4 | only the authorized extraction instruction differs semantically | new `W1.3`, `W1.4` |
| 5 | parent, tool and citation authorities are conserved | `pck-prefix-preserving`, `pck-publication-authority` `P0.1`–`P0.4`, `W5.1` |
| 6 | provider-policy parameters are unchanged | `W1.2`, `W3.1`–`W3.5` |
| 7 | valid admissible records remain publishable | `W3.7`, `P0.4` |
| 8 | invalid / unauthorized records remain non-publishable | `W3.8`, `W3.9b`, `P0.2`, `P0.3` |
| 9 | unexpected tool calls remain non-executable | `W3.9` |
| 10 | exactly one physical attempt | `W3.10`, `G1.1` |
| 11 | empty proposal collections cannot fabricate committed knowledge | `pck-closed-contract` / `pck-publication-authority` gate paths (unchanged; `gate_rejected` is reachable only after a successful parse) |
| 12 | the diagnostic is default-off, bounded and non-interfering | new `W3.12a`–`W3.12e` |

The three-record instruction is a **prompt-level constraint**: no schema,
parser or gate enforcement was added (`W1.4` asserts the contract carries no
`maxItems` and no `at most three`), so **no deterministic cardinality
enforcement is claimed**. Empty-result classification is unchanged: an empty
collection still parses and then reaches the gate, which is why the observed
behaviour is recorded in W4 rather than redefined here.

Touched-file typecheck: `bun tsc -p tsconfig.dev.json --noEmit` — 48
pre-existing diagnostics elsewhere in the package, **zero** in
`precompaction-knowledge-checkpoint/`. Hygiene: `biome check
--diagnostic-level=error` clean on all four touched files.

## W4 — Live qualification contract (not executed here)

One ordinary natural compaction after the operator installs the exact-head
VSIX. Not forced; no live-provider experiment was launched.

Required observations: exact installed extension identity; effective PCK route
and policy; input tokens and cache reads; physical attempt cardinality;
physical duration; output and reasoning counters (with the existing accounting
limitations: the raw provider finish reason and a public-text token count are
not exposed by the seam and stay UNKNOWN); public-text byte size; generation
termination; parse outcome; proposal cardinality where observable;
gate-admitted and committed record counts; material utility of admitted
records; failure classification if extraction fails.

Interpretation is fixed in advance:

- valid empty collection → format adherence established for this specimen;
  useful knowledge extraction **not** established
- valid nonempty collection, all rejected → generation format improved;
  admissibility **not** established
- admitted but generic records → publication established; material utility
  **still questionable**
- admitted consequential records → **positive extraction specimen**
- `max tokens` or invalid JSON → the selective experiment is insufficient;
  classify the actual output (the W2 specimen exists for exactly this) before
  changing anything else

The budget is not increased again. No controlled same-input comparison may be
claimed from unrelated natural compactions.

## W5 — Limitations and remaining obligations

- `PCK_KNOWLEDGE_QUALITY` remains **NOT_EXECUTED**.
- Compact suffix rendering (the 7 552-byte offline candidate) remains a
  **separate** investigation; its 37.5 % figure is a byte measurement only.
- Exact input-token decomposition of the 14 975 remaining input tokens remains
  **unresolved**; no candidate term is established as dominant.
- R2 cache displacement and post-compaction cache recovery remain **separate**
  outstanding investigations.
- Representability is sample-level; generic-record fan-out remains a
  hypothesis.
- Nothing here establishes that the selective objective repairs extraction.
  The experiment is READY FOR DOGFOOD, not qualified.

EXIT: `SELECTIVE_EXTRACTION_EXPERIMENT_READY_FOR_DOGFOOD`

stop condition did not fire.
