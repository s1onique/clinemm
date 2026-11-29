# ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01 — correction 01

Terminal correction of the **public-response diagnostic's authorization and
acquisition boundaries**, before it is armed. Reviewed historical HEAD
`beb17e0e14dde33d76dbfcbd56ae946cdabd9d34`.

The accepted selective extraction objective and every predecessor repair are
preserved unchanged: the objective identity
`ACT-CLINEMM-PCK-SELECTIVE-EXTRACTION-EXPERIMENT-01/selective-objective-v1`,
`PCK_PREDECESSOR_EXTRACTION_OBJECTIVE`, the contract, the closed vocabulary,
the parser's semantics, the publication gate, the 4096-token ceiling, the
provider-policy parameters, the structured-output compatibility correction, the
180-second deadline and the one-physical-attempt policy. No VSIX build, no
compaction, no provider experiment, no budget increase.

## W1 — The authorization hole that was closed

The predecessor admitted a specimen when the **requested** policy environment
variable matched `qwen-strata-v1`. That is not authority. `resolvePckInferencePolicy`
refuses the policy for six observable reasons — wrong purpose, feature disabled,
no opt-in, unknown policy id, model not on the allowlist, provider not
compatible — and the request then runs **without** the qualified policy while
`CLINEMM_PCK_INFERENCE_POLICY` still reads `qwen-strata-v1`.

**The discriminator reproduces.** B′ selection depends only on the feature
flag, the parent authority, a non-empty projection, a resolved binding, decisive
tool-event evidence and the protocol-closure precheck; it does **not** depend on
the policy. So `CLINEMM_PCK_PREFIX_PRESERVING_ENABLED=1` +
`CLINEMM_PCK_INFERENCE_POLICY=qwen-strata-v1` with a summarizer that resolves to
a non-allowlisted provider/model (for example a direct `anthropic` provider, or
any model other than `qwen3.8-flash-next-q2_0`) yields **B′ selected, policy
requested, policy NOT applied**.

**Reachability is SOURCE-ESTABLISHED, not live-observed.** The refusal is proven
by the resolver's own gates and exercised by witness `W3.12b` through the real
`evaluatePckSpecimenAuthority` with the effective authority the resolver
produces. No live run was performed in this ACT (none is authorised), so
`COUNTEREXAMPLE_REACHABILITY = SOURCE_ESTABLISHED / NOT_LIVE_OBSERVED`.

### The effective authority now consumed

| Gate | Consumed from | Refusal |
|---|---|---|
| diagnostic opt-in | `CLINEMM_PCK_PUBLIC_RESPONSE_SPECIMEN === "1"` | `diagnostic_disabled` |
| B′ actually selected | the runtime's route | `route_not_b_prime` |
| policy actually applied | `resolvedPckInferencePolicyId` — set **only** when the resolver returned `applied: true` | `policy_not_applied` |
| authorized provider | `checkpointProviderConfig.providerId` ∈ `openai-compatible` | `provider_not_authorized` |
| authorized model | `checkpointProviderConfig.modelId` ∈ `qwen3.8-flash-next-q2_0` | `model_not_authorized` |
| authorized endpoint | `checkpointProviderConfig.baseUrl` origin = `http://192.168.50.239:8080` | `endpoint_not_authorized` |
| authority present | `effectivePckAuthority` reported by the transport | `authority_missing` |

Every refusal **fails closed**, and the six values are distinct, so a refusal is
diagnosable without weakening the gate. The authority crosses the seam as an
addition to the **existing** `PckGenerate` result — the same narrow seam the
predecessor used to forward terminal observations — so **no new policy or
routing subsystem** was introduced and no production decision reads it.

### `response.text` versus `publicText`

`publicText` is `response.text.trim()`; the size bound (`MAX_PCK_RESPONSE_CHARS`)
is applied to `response.text` first. The **specimen persists
`extractPublicResponseText(response.text)`**, which is now the *shared*
definition used by `extractCheckpointJson` itself: it removes every
`<think>…</think>` block, strips one outer fence and trims. Private reasoning
therefore cannot cross the boundary, and the parser's own reading of the text is
byte-identical to before (witness `W3.12k` proves a reasoning sentinel is
absent). `reasoningChars` is a count only and is never read.
`GENERATED_PUBLIC_TEXT_REMAINS_SENSITIVE` after this separation.

## W2 — Destination and acquisition

- **Fresh private destination**: a fresh `mkdtemp` directory per acquisition
  inside `pck-public-response-specimen/`, so the destination never pre-exists.
- **Exclusive creation**: the file is written with `flag: "wx"` and `mode:
  0o600`, so an existing path — including a symbolic link — is neither followed
  nor overwritten.
- **Existing unsafe destination is REFUSED, not corrected**: the base is
  `lstat`-ed, a symlink or non-directory is refused, and group/other permission
  bits cause a refusal. `mkdir`/`append` creation modes are no longer relied on
  to fix an existing path (witnesses `W3.12f`, `W3.12g`).
- **Complete public response**, inside the attempt's existing maximum
  response-size bound, replaces head/tail excerpts — an excerpt that fails to
  resolve the discriminator would spend the single authorised acquisition.
- **One selected attempt**: at most one specimen per process (`W3.12i`).
- Unchanged: default-off, failure isolation (`W3.12h`), no prompt / separate
  private reasoning / raw tool-result / credential capture, no response contents
  in Git, the ledger or ordinary evidence artifacts, and no additional

## W3 — Focused witnesses

Executed: the diagnostic witness and the existing focused PCK suite only.
`bun x vitest run --config vitest.config.ts
src/extensions/context/precompaction-knowledge-checkpoint/` → **32 files /
287 tests passed** (31 predecessor files with their 271 tests unchanged; plus
`pck-selective-extraction-experiment.w1.test.ts`, **16 tests**).

| Required control | Witness | Result |
|---|---|---|
| 1. requested policy matches, effective authority does not | `W3.12b` | `policy_not_applied`, nothing written |
| 2. unauthorized endpoint | `W3.12c` | `endpoint_not_authorized`, nothing written |
| 3. missing effective authority | `W3.12d` | `authority_missing`, nothing written |
| 4. legacy route | `W3.12e` | `route_not_b_prime`, nothing written |
| 5. default-off | `W3.12a` | nothing written; `"true"` refused |
| 6. existing unsafe destination | `W3.12f` | refused, permissions **not** repaired |
| 7. symbolic-link destination | `W3.12g` | refused, target empty |
| 8. diagnostic write failure | `W3.12h` | extraction outcome unchanged (`invalid_json`, 0 records) |
| 9. repeated acquisition | `W3.12i` | three calls → exactly one specimen |
| positive: one authorized attempt | `W3.12j` | one private specimen, complete response, exact correlation (`gw_1` / `d1`), effective authority recorded |
| reasoning boundary | `W3.12k` | `<think>` sentinel absent from the file, public content present |

The prompt experiment was **not** reopened: `W1.1`–`W1.5` still pass.

Gates: `tsc -p tsconfig.dev.json --noEmit` → 48 pre-existing diagnostics
elsewhere in the package, **zero** in `precompaction-knowledge-checkpoint/` and
`local-runtime-host.ts`; `biome check --diagnostic-level=error` clean on all six
touched files; `leamas ledger validate` and the generated-board drift gate pass.

## W4 — Handoff

**Final source HEAD** (after commit): recorded by the ledger checkpoint.
**Worktree**: clean.
**Gates actually run**: focused PCK suite (287 tests), touched-file typecheck,
biome hygiene, native ledger validation, generated-board `--check`.

**Exact diagnostic launch configuration** — all five variables are required, and
the summarizer must resolve to the qualified pair:

```
CLINEMM_PCK_CLOSED_ENABLED=1
CLINEMM_PCK_PREFIX_PRESERVING_ENABLED=1
CLINEMM_PCK_INFERENCE_POLICY=qwen-strata-v1
CLINEMM_PCK_PREFIX_CAPTURE=1
CLINEMM_PCK_PUBLIC_RESPONSE_SPECIMEN=1
```

with the checkpoint's effective provider `openai-compatible`, model
`qwen3.8-flash-next-q2_0`, base URL origin `http://192.168.50.239:8080`
(`/v1` or `//v1` both accepted — the comparison is on the origin).

The specimen is written to
`<CLINE_DATA_DIR|CLINE_DIR|~/.cline/data>/pck-public-response-specimen/specimen-*/public-response.json`
(mode `0600`, directory `0700`). It is inspected **locally**; only sanitized
findings may enter normal evidence, the ledger or Git.

**Removal trigger**: the first usable specimen, or `CAPTURE_INSUFFICIENT`.

`PCK_KNOWLEDGE_QUALITY` remains **NOT_EXECUTED**. Compact suffix rendering,
exact input-token decomposition, R2 cache displacement and post-compaction cache
recovery remain separate outstanding investigations.

EXIT: `SELECTIVE_EXTRACTION_EXPERIMENT_READY_FOR_DOGFOOD`

  inference.
