# ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01

**Primary epistemic purpose:** `TWL-TERMINAL-TELEMETRY` (host-generated closing-report telemetry)

**Authorization:** operator ACT, `main` @ `562aab12a99c613a49cf1b3d1e51745f56234311` (REVIEWED_HEAD)

**Verdict:** `PARTIAL_TELEMETRY_INTEGRATION`

> **Registration note (CORRECTION-01 W0).** This record was missing from the
> canonical ledger and is registered here, retroactively, *preserving the
> disposition the execution actually reached*. Nothing in it is promoted to
> acceptance: the projection architecture, the separate `ClineMessage`
> metadata, the successful-completion integration, the display/copy
> implementation and the model-default activation architecture were delivered
> and are accepted as architecture; the TERMINAL LIFECYCLE half was not
> integrated, which is exactly what `PARTIAL_TELEMETRY_INTEGRATION` records.

---

## 1. What the execution delivered

| Element | State at REVIEWED_HEAD |
| --- | --- |
| Pure projection (`terminal-telemetry-projection.ts`) | delivered, bounded, deterministic, escaped |
| Consumer-boundary validation (`terminal-telemetry-report.ts`) | delivered (`available` / `unavailable` / `disabled`) |
| Separate `ClineMessage.terminalTelemetryReport` metadata | delivered — model-authored bytes and provider-bound messages untouched |
| Webview display + row copy/export | delivered (`CompletionOutputRow`, `ChatRow`) |
| Successful-completion integration | delivered at `promoteCompletionAuthorityMarker` (the C10 seam) |
| Model-default activation architecture | delivered (`activation-policy.ts`), closed under `TWL-ACTIVATION-AUTHORITY-CORRECTION01` |

Twelve projection witnesses, three report witnesses and four integration
witnesses were delivered and pass.

## 2. The measured gap that makes this PARTIAL

The feature was integrated for exactly ONE runtime outcome — an AUTHORIZED
completion. Everything else was missing:

1. **No unsuccessful-outcome publication.** Cancellation and terminal failure
   published their normal terminal rows (`ask:"resume_task"` with
   `status:"cancelled"`, and the translator's `ask:"api_req_failed"`) with NO
   telemetry at all. The witness that appeared to cover this manually invoked
   *successful* promotion for a non-terminal ledger, which is not cancellation
   evidence: the runtime outcome was never a published fact.
2. **The resolver conflated "no binding" with "TWL disabled".**
   `resolveTerminalTelemetryReportForSession` returned `undefined` whenever
   `getTaskWorkLedgerBinding(sessionId)` missed — i.e. a session for which TWL
   was REQUIRED but whose binding was absent (or already disposed) published
   *silence* instead of the honest `unavailable` footer. Positive OFF and
   unknown authority were indistinguishable.
3. **The last committed revision was lost at disposal.** Because resolution
   re-read the live coordinator, a publication that happened after
   `disposeTaskWorkLedgerBinding` could not report the revision the run had
   actually reached.
4. **The footer did not carry the contract.** Completion policy, root/non-root
   round counts, zero-round settled obligations, per-verdict receipt counts, the
   bounded per-item distribution and the bounded terminal reason were absent.
   The distribution line claimed to be "showing" entries that were never
   rendered.
5. **Anomaly deduplication happened AFTER truncation/escaping**, so two
   genuinely distinct defects whose rendered prefixes collide collapsed into
   one and `anomaliesTotal` under-reported the defects that existed.

## 3. Disposition

`PARTIAL_TELEMETRY_INTEGRATION` — the projection, presentation and success-path
integration are conserved; the terminal lifecycle integration, the availability
authority correction and the footer contract are carried forward as
`ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01`.

Nothing here reopened REC-06, the Elm kernel, scheduling, quantum policy, model
defaults or activation authority.
