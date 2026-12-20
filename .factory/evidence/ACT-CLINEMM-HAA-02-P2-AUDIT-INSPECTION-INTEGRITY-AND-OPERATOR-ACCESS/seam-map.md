# ACT-CLINEMM-HAA-02-P2 — Seam map

Citations against SUBJECT_HEAD `b7835e891663cffb0aad4fed0b5b4e58f8551e5e`.

## S1 — Selected retrospective source (unchanged from P1)

`apps/vscode/src/sdk/v2-capture.ts#emitV2Capture` — the incumbent host-generated
v2-capture diagnostic JSONL. Not modified by this ACT. It observes the composed host
**POLICY** decision (`hostDecision.compose.v2`: allow/ask/deny + source) plus the
request-scope entry/terminal markers. It does NOT observe the runtime admission
decision (in-memory only; HAA-02-06/07/08/10).

## S2 — Hardened passive reader (production module)

`apps/vscode/src/sdk/historical-admission-audit.ts` (single import `node:fs`).

| Property | Repair (bounded) | Location |
| --- | --- | --- |
| I1 readback coherence | `validateObservationCoherence` cross-checks availability ↔ counts ↔ semantics ↔ policyDecision ↔ attribution ↔ ambiguity; canonical conflict set; readable requires no reason, unavailable requires one. | `validateObservationCoherence`; called from `validateObservationDocument` |
| I2 conservative identity | new `attribution.duplicateObservation` (a code point appears >1× for the selected scope) makes `correlation` `AmbiguousIdentity`; reuse/conflict also ambiguous. | `observeHaa02p1HistoricalAudit` |
| I3 privacy/minimization | `evidence.reason` restricted to an explicit allowlist of internal diagnostics (`isBoundedAuditReason`); `unknown` must equal the constant non-claim list; input allowlists preserved. | `EXACT_AUDIT_REASONS` / `LINE_AUDIT_REASON_PATTERNS` / `isBoundedAuditReason`; `validateObservationDocument` |
| I4 bounded inspection | `HAA02P2_INSPECTION_LIMITS` (archive bytes 4 MiB, records 5000, line 8192, observation bytes 256 KiB) enforced in text/file readers and observation readback; breaches are non-positive. | limits const; `readHaa02p1AuditArchiveFromText`; `readHaa02p1AuditArchiveFromFile`; `readHaa02p1ObservationFromText` |
| I5 authorized local source | `lstatSync` (no symlink follow) refuses non-regular files (dir/FIFO/device/symlink) before any byte read; size bound checked from metadata. Operator selects the artifact via the incumbent file dialog. | `readHaa02p1AuditArchiveFromFile` |
| I6 conservation | module remains read-only (only `node:fs` `lstatSync`/`readFileSync`); no write/dispatch/emit; no admission/effect/durability fabrication. | whole module |

The human readout (`formatHaa02p1ObservationForHuman`) now states the scope
(policy observation vs NOT runtime admission) and includes `duplicateObservation`.

## S3 — Actual operator consumer (W2)

`apps/vscode/src/hosts/vscode/diagnostics-quick-pick.ts` — the incumbent
`ClineMM: Open Diagnostics` quick pick.

- New primary entry `action: "audit"` → `inspectHistoricalAdmissionAudit()`.
- Handler: `vscode.window.showOpenDialog({ canSelectMany:false, filters:{ jsonl } })`
  → `readHaa02p1AuditArchiveFromFile(path)` → (if readable) an operator quick-pick of
  the request-scope correlation identities present in that selected artifact (bounded
  to 50) → `observeHaa02p1HistoricalAudit(archive,{correlationId})` →
  `formatHaa02p1ObservationForHuman` shown via `openTextDocument` + `showTextDocument`.
- Non-readable artifact → a single bounded `showInformationMessage` (non-positive); no
  document opened.
- Cancellation at any step → no inspection, no action.
- No retry/replay/resume/recover/dispatch/continuation action is added; existing
  entries and the separate confirmed `delete` action are unchanged.

## S4 — Test seam

`apps/vscode/src/test/vscode-vitest-stub.ts` gained `window.showOpenDialog` (default
`undefined` = cancel) and `__testQuickPick.openDialogAnswer/openDialogCalls/
presentedOpenDialogOptions`. This is the existing mocked VS Code UI-transport boundary;
it does not change any production logic.

## S5 — Substitutions and source limitations (declared)

- **REAL_PRODUCTION_SEAM** — C0 runs the real `emitV2Capture` → real reader; C5 runs
  the real `openDiagnosticsQuickPick` consumer + real hardened reader.
- **SOURCE_SUBSTITUTED** — the live `SdkController` approval call-site is not run; tests
  write synthetic inert JSONL in the exact emitter shape.
- **UI_TRANSPORT_SUBSTITUTED** — `vscode` is the vitest stub; the file dialog and quick
  pick answers are injected. The consumer logic itself is production code.
- **SYNTHETIC_INERT** — all identifiers are synthetic (`SYNTHCORR01`, `a1b2c3d4e5f6`,
  `synthetic_probe`); no real task/session/provider/network/credential.
- **UNAVAILABLE** — historical admission decision, occurrence/session/revision binding,
  record-specific acknowledgment and durability are NOT observable from the selected
  source and remain constant non-claims.

## S6 — First unestablished edge

`ADMISSION_DECISION_UNOBSERVABLE_FROM_SELECTED_SOURCE` (carried from HAA-02-P1/09/10):
the composed host policy observation cannot establish a historical admission fact,
occurrence/session/revision attribution, or a record-specific write acknowledgment.

## Provenance of the reader consumer

Static scan (C9) confirms `historical-admission-audit` is imported ONLY by its own test
files and by `apps/vscode/src/hosts/vscode/diagnostics-quick-pick.ts` — no agent,
execution controller, policy engine, scheduler or recovery mechanism imports it.
