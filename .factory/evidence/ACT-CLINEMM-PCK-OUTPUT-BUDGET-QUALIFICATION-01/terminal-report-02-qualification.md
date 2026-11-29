# qualification — W3 / W4 (executed)

## W3 — focused executable qualification (executed 2026-11-29)

Runner: `cd sdk/packages/core && bun run test:unit <path>` (vitest 4.1.10).

New witness: `precompaction-knowledge-checkpoint/pck-output-budget-experiment.w1.test.ts`
— **18 tests, all passing**, using the REAL production transport
(`createHandlerAsync` → gateway → openai-compatible adapter → wire body; only
`fetch` is stubbed) and the REAL attempt seam (`runPckAttempt`), the REAL capture
seam (`recordPckPrefixCapture`, env-armed, JSONL read back) and the REAL
publication gate.

| Row | Requirement | Result |
|---|---|---|
| 1 | predecessor emits `max_tokens=1024` | PASS (W3.1) |
| 2 | experimental policy emits `max_tokens=4096` | PASS (W3.2) |
| 3 | `reasoning_effort` remains `none` | PASS (W3.3) |
| 4 | temperature and every other request property conserved | PASS (W3.4 — whole-body diff; only `max_tokens` differs) |
| 5 | accepted `response_format` omission effective for B′ | PASS (W3.5 — tools present → omitted; legacy keeps it) |
| 6 | ordinary requests unchanged | PASS (W3.6 — no policy fields, inherited 16 384 budget) |
| 7 | valid knowledge admissible | PASS (W3.7) |
| 8 | truncated/invalid JSON non-publishable | PASS (W3.8 → `invalid_json`, 0 records; W3.8b proves the extraction outcome is independent of a `max-tokens` termination) |
| 9 | unexpected model tool calls non-executable | PASS (W3.9 → `tool_call_attempted`) |
| 10 | exactly one physical request; no retry/fallback | PASS (W3.10 — fetch invoked once) |
| 11 | capture compatible with older records | PASS (W3.11 — predecessor record and new record coexist; old fields absent, not zero) |
| + | finish metadata conserved through the actual capture seam | PASS (W3.12 — `max-tokens` / `max_output_tokens` / 1024 / 0 / 13 bytes persisted; W3.12b proves unreported values stay absent) |

Existing PCK suite, unchanged in intent, re-run after the parameter change:
**30 files / 267 tests passed**, including
`pck-qwen-inference-policy.resolver01.test.ts` (16), `…transport01.test.ts` (8),
`pck-strata-structured-output-compatibility.test.ts` (13),
`pck-prefix-preserving.test.ts`, `pck-capture-publication.test.ts`,
`pck-real-transport.test.ts`, `pck-physical-request-cardinality.test.ts`,
`pck-generation-eligibility.repair01.test.ts` and `pck-default-off-equivalence.test.ts`.
The five suites that pinned the predecessor budget value were updated to pin the
experimental value (1024 → 4096); no assertion was weakened or removed.

## W4 — hygiene and gates

- Touched-file typecheck: `bun tsc -p tsconfig.dev.json --noEmit` reports **zero**
  diagnostics in `precompaction-knowledge-checkpoint/**`,
  `extensions/context/compaction.ts` and `extensions/context/summary-generation.ts`.
  Unrelated pre-existing diagnostics elsewhere in the package are untouched.
- Hygiene: `biome check` clean on every touched file (formatting applied).
- No VSIX build, no Kurchatov modification, no parser relaxation, no forced
  compaction, no unrelated full-suite sweep.

## Explicit non-claims

- **PCK_KNOWLEDGE_QUALITY remains NOT_EXECUTED.**
- **A 4096-token budget is NOT claimed to repair extraction.** Synthetic witnesses
  qualify implementation behaviour, not successful live extraction.
- The live specimen's reasoning-token consumption remains **UNKNOWN**.
- Rendered-token prefix equality and engine cache residency/reuse are not claimed
  by this ACT.

## Retained as separate outstanding work

1. The **additional-input-token** investigation (the 9 880 remaining input tokens
   beside 87 244 input / 77 364 cache-read) — NOT resolved here.
2. The **post-compaction cache-recovery** investigation — retained as
   `EPIC-CLINEMM-IECR/ACT-CLINEMM-PCK-NOV29-COMPACTION-LATENCY-PENALTY-01`, open.

EXIT: **OUTPUT_BUDGET_EXPERIMENT_READY_FOR_DOGFOOD.**
