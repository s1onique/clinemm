# ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01

**Primary epistemic purpose:** `TWL-TERMINAL-LIFECYCLE-INTEGRATION` (the missing half
of the telemetry feature — unsuccessful outcomes, availability authority, footer contract)

**Authorization:** operator ACT (CORRECTION-01), `main` @ `562aab12a99c613a49cf1b3d1e51745f56234311` (REVIEWED_HEAD)

**Predecessor:** `ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01` — registered retroactively with its
actual disposition `PARTIAL_TELEMETRY_INTEGRATION`.

**Verdict:** `PASS_TWL_TERMINAL_TELEMETRY_QUALIFIED`

> **Scope discipline.** REC-06 stays CLOSED. The accepted projection architecture,
> the separate `ClineMessage` metadata, the successful-completion integration, the
> display/copy implementation and the model-default activation architecture are
> NOT redesigned — they are extended. Nothing here touches the Elm kernel,
> scheduling, quantum policy, model defaults, activation authority or REC-06.

---

## 1. Problem (measured, not inferred)

`ACT-…-01` attached telemetry at exactly one seam — the C10 completion
authorization — and inferred activation from binding presence. Three
production-reachable consequences followed:

| # | Path | Outcome at REVIEWED_HEAD |
| --- | --- | --- |
| H1 | Cancel a running TWL task (`SdkTaskControlCoordinator.cancelTask` publishes `ask:"resume_task"`) | NO telemetry on the one row the operator reads to decide what to resume |
| H2 | Terminal provider/agent failure (`translateSessionEvent` publishes `say:"error"` + `ask:"api_req_failed"`) | NO telemetry at all |
| H3 | TWL required, binding absent/disposed (`getTaskWorkLedgerBinding` misses) | `undefined` — i.e. presented as a KNOWN OFF, when the truth is "required but unavailable" |
| H4 | Publication after `disposeTaskWorkLedgerBinding` | the revision the run actually reached was unrecoverable |
| H5 | Footer content | completion policy, root/non-root counts, zero-round settled, per-verdict receipts, the distribution entries and the terminal reason were absent; the distribution line claimed to show entries that were never rendered |

## 2. Repair

### 2.1 One runtime outcome, published as a separate fact (W1)

`ClineMessage.terminalTelemetryReport` gained `runtimeOutcome: "completed" |
"aborted" | "failed"`. It is deliberately NOT the ledger's
`successfulCompletion`: a cancelled run may leave a non-terminal ledger, and a
completed ledger disposition must never make a failed run read as a success.

The footer states the incompleteness FIRST, before any number, for `aborted` and
`failed`:

```
- runtime outcome: `failed` — incomplete telemetry — the run FAILED; the counts
  below are the ledger state this run reached and are NOT a terminal settlement
```

### 2.2 Telemetry rides the host's EXISTING terminal presentation (W1/F/G)

No second terminal lifecycle authority was introduced.

| Outcome | Publication seam | Row |
| --- | --- | --- |
| completed | `promoteCompletionAuthorityMarker` (C10, unchanged) | `say:"completion_result"` |
| aborted | `SdkTaskControlCoordinator.cancelTask` | the `ask:"resume_task"` row it already publishes |
| failed | `SdkSessionEventCoordinator.handleSessionEvent` → `stampTerminalTelemetryOnAbnormalRows` | the translator's `ask:"api_req_failed"` / `say:"error"` row |

Hard limits encoded at the failure seam: it never calls successful-completion
promotion, never sets `isAuthoritativelyCompletedResult`, never mutates the
ledger, stamps at most one row per batch, skips a row that already carries a
footer, and does nothing when the batch contains an authoritative completion
row.

History reopen (`appendFreshResumeMessage`,
`appendLegacyTaskWarningAndResumeMessage`) never passes through either seam, so
pause/resume cannot fabricate a terminal report and a restored transcript keeps
the ORIGINAL bytes and revision.

### 2.3 Availability authority, not binding presence (W2)

`resolveTerminalTelemetryReportForSession(sessionId, runtimeOutcome)` now resolves
in authority order:

1. live binding → project its committed snapshot;
2. **captured last-committed snapshot** → project THAT;
3. retained requirement → `unavailable` (required, absent);
4. the session's ESTABLISHED execution policy (`peekSessionExecutionPolicy`) →
   positive OFF ⇒ no footer; positive ON ⇒ `unavailable` (no snapshot yet);
5. none of the above ⇒ `unavailable` (authority unknown) — never "off".

A blank session identity publishes nothing (absence of SUBJECT, not a positive
OFF), which is also how publication is bound to the actual subject session
rather than to "whichever session is active later".

`disposeTaskWorkLedgerBinding` now CAPTURES `binding.coordinator.model()` before
disposing, into a bounded (64) session-keyed cache that a NEW binding invalidates.
The captured value is still validated by the host's own `snapshotValid` at the
consumer boundary.

### 2.4 Footer contract (W3)

The footer now carries: ledger revision + schema + status + disposition;
completion policy; bounded terminal reason; total/verified/attested/withdrawn/
outstanding/blocked obligations; charged rounds with root and non-root counts and
root share; zero-round settled obligations; recorded yields; verification
receipts by verdict in their own namespace; the BOUNDED per-item distribution
(actually rendered); aggregated omitted counts; accounting defects with bounded
details; and the charged-rounds interpretation note.

Anomalies are deduplicated by their RAW structured identity before truncation and
escaping, so distinct defects whose rendered values collide still count as
distinct. `sanitizeTelemetryText` additionally neutralises `[` / `]` so ledger
data cannot render as an interactive link in the distribution line (which sits
outside an inline-code span).


## 3. Witnesses (W4 — replacement A–N matrix)

`apps/vscode/src/sdk/__tests__/terminal-telemetry-terminal-outcome.integration.test.ts`
drives the REAL kernel, store, coordinator, resolver, translator, cancel seam and
history-reopen seam. The telemetry resolver is never injected.

| Criterion | Witness |
| --- | --- |
| A | one footer, committed revision, `ledger revision <n>` |
| B | distinct verified/attested/withdrawn/outstanding/blocked + conservation |
| C | positive OFF ⇒ `undefined` (no field, no footer) |
| D | positive ON without snapshot ⇒ `unavailable`, counts `null` |
| E | unknown authority ⇒ `unavailable`; never zeros |
| F | real `cancelTask` ⇒ `runtimeOutcome:"aborted"`, "ledger not terminal" |
| G | real `handleSessionEvent(error)` ⇒ `runtimeOutcome:"failed"` on `api_req_failed`, no completion marker |
| H | history reopen appends a resume ask with NO telemetry |
| I | a second session cannot borrow the subject's ledger; blank subject publishes nothing |
| J | repeated publication: one footer each, byte-identical |
| K | captured revision + bytes preserved after disposal and after JSON round-trip |
| L | `TerminalTelemetryFooter` — ONE shared consumer, 4 witnesses: it renders exactly one footer through the sanitizing `MarkdownRow`, exposes availability, and renders the incomplete-telemetry statement; `CompletionOutputRow` (23 witnesses) renders it and includes it in the copy text; `ChatRow` renders it for the non-`completion_result` rows, so the aborted/failed footers are DISPLAYED rather than merely persisted |
| M | colliding truncated anomaly identities keep `anomaliesTotal`; hostile strings escaped |
| N | model-authored text, provider-bound conversation, ledger state and completion semantics unchanged |

RED→GREEN: the failure/cancel/availability witnesses were written against the
pre-repair seams and failed there (no `terminalTelemetryReport` on the cancel or
`api_req_failed` rows; `undefined` for a required-but-unbound session); they pass
after the repair. Baseline failures in `sdk-session-event-coordinator.test.ts`
(`CPL02`, `OWN01 RED`) were measured to be PRE-EXISTING: both fail identically
with the new failure seam disabled, so they are preserved, not refreshed.

## 4. Executable receipts

`.factory/evidence/ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01/`

| Receipt | Result |
| --- | --- |
| `receipt-terminal-telemetry-suites.txt` | 4 files / 45 tests passed (16 projection + 11 report + 4 success integration + 14 outcome integration) |
| `receipt-typecheck-extension.txt` | `check-types (extension host): PASS` |
| `receipt-typecheck-webview.txt` | `check-types (webview): PASS` |
| `receipt-webview-dual-consumer.txt` | 2 files / 27 tests passed (shared footer consumer 4 + closing report 23) |

Also green: `sdk-task-control-coordinator.test.ts` (24), `SdkController.test.ts`
(44), `SdkController.task-telemetry-wiring.test.ts` (6),
`CompletionOutputRow.test.tsx` (23). Touched-file Biome check: clean.

## 5. Installed-extension LIVE qualification

Not performed here. It remains an operator obligation.

| H6 | Anomaly collisions | dedupe happened after truncation, so two distinct defects with a shared long prefix collapsed into one and the total under-reported |
