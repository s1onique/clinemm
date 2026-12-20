# ACT-CLINEMM-HAA-02-P2-C1 — Seam map (including the file-read boundary)

Citations against SUBJECT_HEAD `9fea2ebb5dfda0104654403e7b9d1fbc577dd4f2` (TREE
`a5315024624a8309fe5dc6aa0764746b438cc419`).

## S1 — Selected retrospective source (unchanged)

`apps/vscode/src/sdk/v2-capture.ts#emitV2Capture` — incumbent host-generated
v2-capture diagnostic JSONL. Observes the composed host **POLICY** decision
(`hostDecision.compose.v2`) and request-scope entry/terminal markers; it does NOT
observe the runtime admission decision. Not modified by this ACT.

## S2 — Passive reader: the ACTUAL file-read boundary (I1 fix)

`apps/vscode/src/sdk/historical-admission-audit.ts`, `readHaa02p1AuditArchiveFromFile`.

**Predecessor contract (defect).** `lstatSync(path)` established eligibility and the
size ceiling, then `readFileSync(path, "utf8")` re-resolved the PATH. The eligibility
observation and the read were two separate path-based operations on a mutable
namespace: the object read was not tied to the object validated. Node.js documents
that a descriptor and the path it was opened from are not the same identity and
cautions against separating eligibility observations from subsequent file operations.

**Corrected contract (incumbent PRX-01-C1 pattern reused).** The defensive local-read
pattern already qualified in
`apps/vscode/src/sdk/provider-request-capture-export.ts#readCaptureCandidate` is
applied to this reader (no new dependency, no new filesystem framework):

| Step | Operation | Guarantee |
| --- | --- | --- |
| open | `openSync(path, constants.O_RDONLY \| O_NOFOLLOW)` | kernel refuses a final symbolic link (`ELOOP` → `not a regular file`); `ENOENT` → `absent` |
| eligibility | `fstatSync(descriptor).isFile()` | regular-file eligibility tested on the object actually OPENED |
| identity fallback | where `O_NOFOLLOW` is unavailable, descriptor `(dev, ino)` must equal the `lstatSync` identity of the candidate | a followed symlink is detected even without the flag; an unverifiable comparison is a refusal |
| resource ceiling | `stat.size > maxArchiveBytes` (4 MiB) → `incompatible` | the ceiling applies to the object actually opened, not an earlier estimate |
| bounded read | `readSync` loop over the same descriptor into a `stat.size` buffer | no unbounded read |
| completeness | accepted length must equal the opened size | a short read (concurrent truncation) is inconsistent input, never a complete archive |
| release | `closeSync(descriptor)` in `finally` | no residual handle on any branch |
| side effects | none — no write, rename, unlink, mkdir or temporary artifact | source artifact unchanged |

**Byte vs character.** `maxArchiveBytes` is a BYTE ceiling.
`readHaa02p1AuditArchiveFromText` checks the cheap UTF-16 character length AND
`Buffer.byteLength(raw, "utf8")`, so a multibyte artifact that passes the character
count still fails the byte ceiling. `maxArchiveLineLength` (8192) is a character
ceiling and is documented as such. `maxArchiveRecords` (5000) counts non-empty lines.

**Preserved P2 semantics.** 4 MiB archive / 5000 records / 8192-character line /
256 KiB observation remain; breaches stay non-positive (`absent` / `unreadable` /
`malformed` / `incompatible`), never a truncated trusted archive.

**Conservative limits recorded.** `O_NOFOLLOW` is platform-dependent; where it is
absent the descriptor-identity fallback is the active path (as on Windows). The
guarantee is a bounded local read on conventional filesystems for an
operator-selected file; it is NOT a universal claim across every filesystem or
concurrent environment, and network or FUSE filesystems may report identity/size
differently.

## S3 — Actual operator consumer (presentation clarified, structure unchanged)

`apps/vscode/src/hosts/vscode/diagnostics-quick-pick.ts`
(`HAA02P2_MAX_LISTED_IDENTITIES = 50`).

- Route unchanged: command palette → `ClineMM: Open Diagnostics` → `action: "audit"` →
  `showOpenDialog({ canSelectMany: false, filters: { jsonl } })` →
  `readHaa02p1AuditArchiveFromFile` → scope Quick Pick → `observeHaa02p1HistoricalAudit`
  → `formatHaa02p1ObservationForHuman` → `openTextDocument` + `showTextDocument`.
- **D1**: wording corrected. The selected source artifact is never modified; the
  readout is a GENERATED untitled text copy the operator may edit — it is not claimed
  to be an immutable/read-only editor. No virtual-document subsystem added.
- **D2**: when the selected artifact carries more than 50 distinct identities, the
  existing scope Quick Pick placeholder states
  `listing the first 50 of N request-scope identities (list truncated)`
  (`haa02p2ScopePlaceholder`). No pagination, search or second UI route.
- No execution, retry, resume, replay, recovery, release, approval, authority or
  persistence-producer semantics were added.

## S4 — Test seam

`apps/vscode/src/test/vscode-vitest-stub.ts` gained (test-only, no production logic)
`__testQuickPick.presentedQuickPickOptions` so a witness can observe the placeholder
the operator would see. The P2 `showOpenDialog` seam is unchanged.

## S5 — Substitutions (declared)

- **REAL_PRODUCTION_SEAM** — the real `emitV2Capture`, the real reader and the real
  `openDiagnosticsQuickPick` consumer run; K1–K4/K7 read real ordinary test-owned files.
- **UI_TRANSPORT_SUBSTITUTED** — `vscode` is the existing vitest stub; dialog and quick
  pick answers are injected. The consumer logic is production code.
- **SYNTHETIC_INERT** — synthetic identifiers only; `mkdtempSync(tmpdir())` root removed
  per case. No real session, provider, network, credential or adversarial activity.
- **COMPARISON_EXECUTION** (E1) — retrospective, isolated, test-only, NOT chronological RED.
- **UNAVAILABLE** — historical admission fact, occurrence/session/revision attribution,
  record-specific acknowledgment, durability, live installed extension UI.

## S6 — First unestablished edge

`ADMISSION_DECISION_UNOBSERVABLE_FROM_SELECTED_SOURCE`: the composed host policy
observation cannot establish a historical admission fact, occurrence/session/revision
attribution or a record-specific write acknowledgment.
