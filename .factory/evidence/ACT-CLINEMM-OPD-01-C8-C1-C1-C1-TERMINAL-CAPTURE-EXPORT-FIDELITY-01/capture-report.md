# ACT-CLINEMM-OPD-01-C8-C1-C1-C1-TERMINAL-CAPTURE-EXPORT-FIDELITY-01

**Captured export-fidelity source qualification — D1
`TERMINAL_CAPTURE_EXPORT_FIDELITY_SOURCE_QUALIFIED`.**

## 1. Custody at entry

```
repo root : /Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth
HEAD      : db7afcc5596c6a06d3f4fd17b198ef4c21e19e37
tree      : e028e713c2f72eebcd589015f98f9105a965f3b4
branch    : main (tracking origin/main)
worktree  : clean (git status --porcelain = 0 entries), no staged delta,
            no MERGE/REBASE/CHERRY_PICK/BISECT state, single main worktree,
            four prunable /private/tmp detached worktrees untouched
stash     : stash@{0} "SEPAR01-baseline-vscode" PRESERVED, never applied
```

No switch, reset, fetch, merge or unrelated edit was performed.

## 2. Predecessor / source correspondence

The predecessor ACT-CLINEMM-OPD-01-C8-C1-C1-TERMINAL-PRODUCER-ATTRIBUTION-CAPTURE-01
evidence directory is unchanged (`SHA256SUMS` re-verified at this subject).

The P0 was confirmed in the production seam at this entry:

- `apps/vscode/src/sdk/sdk-session-event-coordinator.ts:2140-2152` stamps the
  seven bounded fields into the `terminal_occurrence_admission` CIFR `detail`.
- `apps/vscode/src/sdk/incident-evidence-inventory.ts:2334` projects that
  detail through `pickCifrBoundedScalars(r.detail, CIFR_DECISION_DETAIL_DOMAINS)`.
- `CIFR_DECISION_DETAIL_DOMAINS` declared **none** of the seven keys, so the
  closed-key projection omitted all seven and the parent capture contract never
  reached the operator's incident bundle.
- The upstream finite vocabularies live in
  `apps/vscode/src/sdk/terminal-occurrence-attribution.ts` (not modified).

## 3. W0 — RED (real archive, admitted source)

Witness extended (no second exporter, no new fixture framework):
`apps/vscode/src/sdk/__tests__/incident-evidence-export-fidelity01.ieef01.test.ts`
— the incumbent `captureManualIncident` → `collectEvidenceInventory` →
`buildAutomaticIncidentExportBundle` → `writeAutomaticIncidentZip` → `unzip`
→ parsed `evidence-completion-flight-recorder.jsonl` seam, asserted on the
REOPENED archive member.

```
$ cd apps/vscode && bun run test:vitest -- \
    src/sdk/__tests__/incident-evidence-export-fidelity01.ieef01.test.ts
exit 1 — Tests 4 failed | 11 passed (15)
```

All eleven incumbent IEEF-01 witnesses passed; the four new witnesses failed
with the missing-field failure (values present at source, `undefined` in the
reopened member). Transcribed in `witness-real-archive-red.txt`.

## 4. W1 — the single bounded correction

Only production seam edited: `apps/vscode/src/sdk/incident-evidence-inventory.ts`
(closed scalar key-and-value-domain projection).

1. The seven finite vocabularies are **imported** from
   `terminal-occurrence-attribution.ts`
   (`TERMINAL_EVENT_KIND_CLASSES`, `LEGACY_TERMINAL_REASON_CLASSES`,
   `TERMINAL_PRODUCER_ORIGIN_CLASSES`, `TERMINAL_PRODUCER_INGRESS_LINKAGES`,
   `RUNTIME_TERMINAL_STATUS_CLASSES`, `RUNTIME_STOP_REASON_CLASSES`,
   `RUNTIME_STAGNATION_OUTCOME_CLASSES`) — nothing re-declared, so producer and
   projection cannot drift apart. The bounded `UNKNOWN` / `REASON_REDACTED`
   sentinels are added only for the fields whose producer class union actually
   contains them (`terminalEventKind` / `terminalProducerOrigin` already carry
   `UNKNOWN`; the linkage list already carries `UNBOUND`).
2. The seven keys are registered in `CIFR_REASON_VOCABULARIES`, each against
   its OWN vocabulary, and declared in `CIFR_DECISION_DETAIL_DOMAINS` with the
   incumbent `"reason"` domain — the existing closed-vocabulary dispatch, no
   new domain kind, no relaxed domain, no other key touched.

No runtime, coordinator, C8 authority, scheduling, recovery, lifecycle,
provider, recorder, configuration, wire/protocol field or tool-execution
change. `RUNTIME_TERMINAL_RECORD` keeps its meaning (occurrence-bound retained
runtime observation, not proof of an actual emitter).

## 5. W1 — GREEN (same real archive witness)

```
$ cd apps/vscode && bun run test:vitest -- \
    src/sdk/__tests__/incident-evidence-export-fidelity01.ieef01.test.ts
exit 0 — Test Files 1 passed (1); Tests 15 passed (15)
```

Full output: `witness-real-archive-green.txt`.

- **Bound case**: all seven exact finite values survive into the reopened
  `evidence-completion-flight-recorder.jsonl` member, with their own type
  (`typeof === "string"`), no coercion, no fabricated value; the existing
  `acceptedOwnerGeneration` / `acceptedOwnerOccurrence` /
  `incomingTerminalOccurrence` are conserved beside them.
- **Unbound / absence case**: `UNKNOWN` / `UNBOUND` survive exactly; the
  absent optional runtime fields and the absent occurrence fields stay ABSENT
  (`Object.hasOwn === false`) — no manufactured association, status or reason.
- **Legitimate redaction**: `REASON_REDACTED` under `terminalReasonClass`,
  `runtimeStopReasonClass` and `runtimeStagnationOutcomeClass` is retained
  exactly, never substituted by `UNKNOWN` or the raw value.
- **Adversarial privacy**: free-form prose, a credential-shaped sentinel and a
  private filesystem path under each new allowed name, wrong types
  (array/number/boolean/stringified boolean/object/null), and other-field
  vocabulary values are ALL omitted from the reopened member; unknown detail
  names (`terminalRawReason`, `privateTerminalNote`) are never forwarded; the
  archive text read back from disk carries none of those sentinels or names.
  A legitimate bounded record beside them still survives (availability
  conserved).
- Existing IEEF-01 records, source bytes, privacy tests, loss accounting and
  archive member set are conserved (11 incumbent witnesses green).

## 6. Conservation gates

| Gate | Command | Exit |
| --- | --- | --- |
| Export fidelity (focused) | `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/incident-evidence-export-fidelity01.ieef01.test.ts` | 0 (15/15) |
| C8/C1 witnesses + bounded conservation | `cd apps/vscode && bun run test:vitest -- src/sdk/__tests__/incident-evidence-export-fidelity01.ieef01.test.ts src/sdk/__tests__/opd-01-c8-c1-c1-terminal-producer-attribution.capture.test.ts src/sdk/__tests__/opd-01-c8-c1-terminal-occurrence-admission.capture.test.ts src/sdk/__tests__/incident-evidence-bounded-conservation01.iebc01.test.ts` | 0 (37/37) |
| Extension typecheck | `cd apps/vscode && bun run check-types` (= `protos && tsc --noEmit && check-types:compat && check-types:webview`) | 0 |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | 0 |

`typecheck.txt` records a MANUALLY executed typecheck; it is not a
host-verified gate claim (the ledger's own executable-verification items are
settled by the host).

## 7. Tested source identity

RED/GREEN were first observed on the pre-format working-tree bytes:

| Path | sha256 (pre-format bytes) | git blob |
| --- | --- | --- |
| `apps/vscode/src/sdk/incident-evidence-inventory.ts` | `c8d34a67ec27bf180d6994a4204ffb225b77cd4dc0651f7636bff305e6ed1a00` | `e30c9d965233b66c7c818268c4876f2926c86041` |
| `apps/vscode/src/sdk/__tests__/incident-evidence-export-fidelity01.ieef01.test.ts` | `6d3fac701dca447e6b46cfd587bbdc42d53e6d8ecd00221ff8f3fb8176c02094` | `55504fe6cf1979f6b3fb5c0105cfcc26fdb40587` |

Subject at entry: HEAD `db7afcc5596c6a06d3f4fd17b198ef4c21e19e37` /
tree `e028e713c2f72eebcd589015f98f9105a965f3b4`.

The commit hook (`biome check --write --staged`) REFORMATTED both files at
commit time, so the committed bytes are re-tested and re-bound:

| Path | sha256 (COMMITTED bytes) | git blob |
| --- | --- | --- |
| `apps/vscode/src/sdk/incident-evidence-inventory.ts` | `3456876f30f820c1f5c675cb0f01a0412e8569d347cc0f69629c38c07b91e7fa` | `069ec3d1686831b128c75b6518b7f8b808f21220` |
| `apps/vscode/src/sdk/__tests__/incident-evidence-export-fidelity01.ieef01.test.ts` | `1d39978f214beaf6db9fc903a6a4fd245024a00f43734e034ace52f617dad319` | `ba89c3ff2b6142ab844fb118f623ead276729a9b` |

Re-run on the committed bytes (same four-suite command):

```
Test Files  4 passed (4) — Tests 37 passed (37)   exit 0
```

Output: `witness-real-archive-green-committed.txt`.

## 8. Limits

No live provider request, agent turn, command stimulus, incident induction,
packaging, release, push or VSIX was performed. Evidence class:
SYNTHETIC_REAL / REAL_PRODUCTION_SEAM — the fixture qualifies EXPORT FIDELITY
of the seven bounded fields, not runtime emitter production. Producer
causality for unidentified terminals stays UNBOUND, unchanged by this ACT.
