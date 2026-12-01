# ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01

**Primary epistemic purpose:** `TWL-TERMINAL-LIFECYCLE-INTEGRATION` (the missing half
of the telemetry feature — unsuccessful outcomes, availability authority, footer contract)

**Authorization:** operator ACT (CORRECTION-01), `main` @ `562aab12a99c613a49cf1b3d1e51745f56234311` (REVIEWED_HEAD)

**Predecessor:** `ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01` — registered retroactively with its
actual disposition `PARTIAL_TELEMETRY_INTEGRATION`.

**Verdict:** `PASS_TWL_TERMINAL_TELEMETRY_QUALIFIED`

**Terminal disposition (ADDENDUM A):** `PASS_TWL_TERMINAL_TELEMETRY_READY_FOR_LIVE`.
Formal work-item acceptance remains **pending** installed-extension LIVE
qualification — no criterion in this report claims it.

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
| H6 | Anomaly collisions | dedupe happened after truncation, so two distinct defects with a shared long prefix collapsed into one and the total under-reported |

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

**Correction (ADDENDUM A / W3).** Both of those changes live in
`terminal-telemetry-projection.ts`, which this ACT **intentionally modified**
(`+29 / -9` lines against REVIEWED_HEAD: the bracket neutralisation and the
RAW-identity dedupe before truncation). Any reading of this report — or of the
receipt table in §4 — that treats that module as byte-untouched is wrong and is
corrected here. The projection's *contract* (pure, deterministic, bounded,
read-only) is unchanged; its escaping and dedupe implementation is not.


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

**ADDENDUM A** adds a second receipt set under
`.factory/evidence/ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01-ADDENDUM-A/`
(bounded discriminators, webview hostile rendering, associated suites, the baseline
ablation, the re-measured typechecks and lint). See §6.4. The table above is the
first pass and is unchanged byte-for-byte; §6 supersedes nothing in it except the
misattributions reconciled in §6.2.

## 5. Installed-extension LIVE qualification

Not performed here. It remains an operator obligation.



---

## 6. ADDENDUM A — evidence integrity, criterion reconciliation, bounded discriminators

Addendum A does **not** reopen the telemetry architecture, the publication seams,
the separate message metadata, the shared footer, the model-default activation
policy, the Elm kernel or REC-06. It closes the evidence-integrity and bounded
qualification gaps that the first pass left open, and it repairs exactly two
defects that reproduced.

### 6.1 W0 — the evidence-integrity discrepancy (measured, not inferred)

| Fact | Value |
| --- | --- |
| Ledger-recorded artifact | `.factory/acts/ACT-CLINEMM-TWL-TERMINAL-TELEMETRY-01-CORRECTION-01.md` |
| Ledger-recorded `byte_size` / `sha256` prefix | `8615` / `0529ab8a` |
| Independently measured at `ac6711ec2` | `9057` / `6db27035199c23d0167a2cd5f03269b858d264b724936017d442da96de2fe317` |
| Independently reconstructed Git blob | `a68ca64a41a29d652f4d7d441485f00592c62030` |
| The recorded identity was the artifact as of | `be99219c1` (`8615` / `0529ab8a…`, blob `187f72039`) |

Root cause: the report was measured and bound at `be99219c1`, then legitimately
edited in `029668f7e` (the L criterion was rewritten to disclose the shared
`TerminalTelemetryFooter` consumer, and the webview dual-consumer receipt row was
added). The edit was correct; the binding was not re-measured.

Why `leamas ledger validate` passed — measured by probing a throwaway copy of the
ledger (Leamas itself was not modified):

| Probe | Result |
| --- | --- |
| `sha256` replaced with `f…f` and `byte_size` with `1` | `ledger validation PASSED` |
| `relative_path` repointed at a file that does not exist | `ledger validation PASSED` |

`validate` checks the canonical record *structure* (schema, identity, lifecycle,
reference grammar, non-canonical ACT paths). It does **not** open the artifact, so
size/digest drift — and even a dangling path — are outside its scope. Ledger
validation is therefore not evidence of evidence-integrity, and this ACT does not
claim it is.

Remediation: the incorrect association was **withdrawn** natively (conserving the
historical record) and the artifact was **re-bound** to its independently measured

### 6.2 W1 — evidence-to-criterion reconciliation

All fourteen criteria were inspected against the artifact each evidence record
actually carries. The first pass contained five kinds of misleading association:

| Misleading association | Why it does not establish the criterion | Correction |
| --- | --- | --- |
| `-LINT` / `-LINT-WEBVIEW` → *repeated publication does not accumulate or drift* | Biome proves style, not behaviour | withdrawn; the J witness is re-bound |
| `-TYPECHECK-EXT` → *…scheduling and completion semantics are conserved* | a typecheck proves types, not conservation | withdrawn; suites re-bound |
| `-TYPECHECK-WEB` → *display and copy/export carry equivalent telemetry* | a typecheck proves types, not equivalence | withdrawn; consumer witnesses re-bound |
| `-RED` → *actual terminal failure publication carries incomplete telemetry* | a RED receipt establishes **reproduction**, not repair | withdrawn; the GREEN G witness is re-bound |
| `-PREDECESSOR` → *exactly one footer from the committed revision* | a predecessor ACT report is not execution evidence | withdrawn; the A/B witness is re-bound |
| `-REPORT` → *required but absent produces unavailable telemetry* | the report is the claim, not the evidence | withdrawn; the D/E witnesses are re-bound |

Hygiene gates (typechecks, lint) are retained as **unbound** gate records: they are
real receipts, they are simply not acceptance evidence for any behavioural
criterion. Criteria without honest evidence stay **pending** — a successful
`validate` is not acceptance, and this report does not claim fourteen satisfied
criteria.

Execution subject, ablation subject and publication identity are kept distinct:
each receipt names the source HEAD it ran against, the ablation receipt names the
reverted subject explicitly, and the packaging subject is recorded in §6.5.

### 6.3 W2 — bounded discriminators (and the two defects that reproduced)

New witnesses, all driving production seams (no re-implementation, no new
lifecycle, cache, scheduler or activation registry):

`apps/vscode/src/sdk/__tests__/terminal-telemetry-bounded-discriminators.correction01.test.ts`

| # | Question | Measured answer |
| --- | --- | --- |
| 1 | Delayed publication while the active session changes | the footer is the **subject that initiated the cancellation** (`sessionId` + revision) even though the task view switched to a second, independently enabled session during the abort await; replacing the binding under the **same** session id invalidates the captured snapshot, so the applicable revision is the live one, never the stale capture |
| 2 | Projection failure at the publication boundary | a snapshot that failed only at **projection** time threw a `TypeError` out of the resolver — the footer was lost, and on the real publication path the abnormal row could be lost with it. **Repaired** (§6.3.1) |
| 3 | Persisted reader + restored report after the live ledger advances | `readUiMessages` restores the **original** revision and byte-identical markdown while the live ledger reports a newer revision — restoration never re-resolves |
| 4 | Hostile distribution identifiers through the **actual** Markdown renderer | literal URL, `*emphasis*`/`_underscores_`, `![img](…)`, `[link](…)`, backticks and control characters all rendered as **live Markdown structure** (`<a>`, `<em>`) in the distribution line. **Repaired** (§6.3.2) |
| 5 | Failure stamping restricted to genuinely terminal abnormal outcomes | a **recoverable** error never reaches the chat (the production translator drops it), so nothing is stamped; a **paused/cancelled** run publishes `aborted`, never `failed`, and no completion row is fabricated. No production change — an existing invariant |
| 6 | Activation-policy fixture isolation | the unknown-authority witness used a session id earlier witnesses positively enable; it now uses an id nothing else binds, asserts the **reason**, and every witness clears the policy map. Test-only fix |

Two further bounds were confirmed against existing invariants with **no production
change**: blank-subject publication (`I`) and the byte-identical repeat (`J`).


#### 6.3.1 Repair 1 — the boundary converts a projection failure into `unavailable`

`resolveTerminalTelemetryAvailability` validated the snapshot and then projected it
outside any guard, although the resolver documents "it never throws". A schema-v2
snapshot that predates `completionPolicy` passes the host's own `snapshotValid`
(the policy gate is v3-only) and then fails inside the projection. Measured RED:
`TypeError: Cannot read properties of undefined (reading 'replace')` propagating out
of `resolveTerminalTelemetryReportForSession`.

The repair sits at the boundary that already owns validation: the projection is
wrapped and a failure becomes `unavailable` with the distinct reason
`the ledger snapshot for this session could not be projected` — **null counts**,
footer present, runtime outcome untouched. The projection is not "repaired" and no
number is fabricated: a snapshot the consumer cannot state is not stated.

#### 6.3.2 Repair 2 — the distribution line uses a literal rendering context

`sanitizeTelemetryText` neutralised brackets, but a ledger-controlled item id still
reached the Markdown consumer outside an inline-code span, where GFM autolinking
turned a literal URL into a live link and `*`/`_` became emphasis. Each distribution
entry is now rendered inside **one inline-code span** — the simple literal context,
not a new parsing layer. The backtick is already rewritten by the sanitizer, so the
span cannot be closed from inside; a hostile identifier shows its escaped form
instead of becoming interactive.

Hostile-identifier witness (real `react-markdown` pipeline, `MarkdownRow`
deliberately **not** mocked):
`apps/vscode/webview-ui/src/components/chat/TerminalTelemetryFooter.hostile-identifiers.test.tsx`
— zero `<a>`, zero `<img>`, zero `<em>`, zero `<script>`, exactly one `<strong>`
(the footer heading), and the distribution still visibly rendered.

### 6.4 W3 — affected gates

| Gate | Result |
| --- | --- |
| Terminal telemetry suites (5 files) | **55 passed** (16 projection + 11 report + 4 success integration + 14 outcome integration + **10 bounded discriminators**) |
| Webview consumer suites (3 files) | **33 passed** (4 shared footer + 23 closing report + **6 hostile identifiers**) |
| `check-types` (extension host) | **PASS**, exit 0 |
| `check-types` (webview) | **PASS**, exit 0 |
| Biome (4 touched files, `--diagnostic-level=error`) | **clean**, exit 0 |

Associated suites: `sdk-task-control-coordinator` (24), `SdkController` (44),
`SdkController.task-telemetry-wiring` (6) — all pass. `sdk-session-event-coordinator`
keeps its **two pre-existing** failures (`CPL02`, `OWN01 RED`); the ablation receipt
re-runs that file with this ACT's production change reverted and reproduces **the
same two failures identically**, so they are conserved, not refreshed.

Frozen receipts are unchanged byte-for-byte (`receipt-terminal-telemetry-suites.txt`,
`receipt-red-pre-repair-behaviour.txt`, both lint receipts, both typecheck receipts,
`receipt-webview-dual-consumer.txt`): their recorded sizes and digests still match
the committed tree. No whitespace was normalised.

The stale `gate-summary.json` schema is known nonblocking residue and was not
touched. REC-06 remains **CLOSED**; the Elm kernel, scheduling, quantum policy,
model defaults and activation authority were not touched.

### 6.5 W4 — packaging handoff

The bounded correction and the evidence reconciliation are committed as this ACT's
final subject. Remaining acceptance limitations, stated plainly:

- **No LIVE qualification.** The feature is qualified in-process and at real
  production seams (kernel, durable sidecar, coordinator, translator, cancel and
  history-reopen seams, the real Markdown consumer) — **not** in an installed
  extension. Formal acceptance stays pending that operator gate.
- **A projection failure is reported, not rendered.** A snapshot the projection
  cannot state yields `unavailable`, by design; it is not silently "fixed".
- **Hostile identifiers show their escaped form.** Inside the literal context the
  sanitizer's entity escapes are visible for ids containing brackets/backticks. The
  alternative — an interactive link built from ledger data — is strictly worse.
- **Ledger validation is not evidence integrity.** W0 proved it ignores artifact
  content; digests must be re-measured at binding time.

Terminal disposition: `PASS_TWL_TERMINAL_TELEMETRY_READY_FOR_LIVE`. Do not package
inside the sandbox; the canonical operator build is
`python3 scripts/build-dogfood-vsix.py --force`.

size and SHA-256, after the report was finalised. Nothing else was rewritten.
