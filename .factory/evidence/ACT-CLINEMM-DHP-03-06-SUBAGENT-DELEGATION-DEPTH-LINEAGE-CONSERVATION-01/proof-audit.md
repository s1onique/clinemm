# Proof audit (W2F) — D2 DEFER_UNESTABLISHED_RESTRICTION

## Formal obligation: F1–F6

Status: **NOT_PRODUCED (D2)** — no Dafny model, harness, or compiled oracle was
constructed. This is deliberate and required by the ACT and its branch:

- The ACT instructs: *"If the current owner, authoritative lineage, effective
  cap or existing decision boundary cannot be established, record the missing
  prerequisite and settle D2 without speculative production changes."*
- The ACT also states: *"No abstract model of otherwise unimplemented
  functionality qualifies as a product capability."*
- And: *"Do not manufacture a positive contract."*

Because the W0 inventory established that **no** delegation-depth restriction
exists in ClineMM production source (no depth field, no cap, no owner, no
numeric domain, no enforcement boundary), a Dafny model of an
"established depth restriction" would model an **unimplemented** restriction —
which the ACT explicitly disqualifies. Modeling an invented numeric cap would
also violate *"do not invent a numeric default cap"* and *"selecting a new
limit is outside this ACT."*

## Dafny toolchain

- Approved toolchain discovered: `dafny --version` → **4.11.0** (matches prior
  toolchain 4.11.0). Recorded, **not invoked** — no model exists to verify.
- No toolchain change, install, or network access.

## Why each invariant was not dischargeable

| ID | Requirement | Why it cannot be discharged against a non-existent restriction |
| --- | --- | --- |
| F1 | Identity and provenance of a certified lineage judgment | No depth restriction exists; root convention `isRootSessionRecord` exists but carries no depth dimension |
| F2 | Depth consistency under the actual root/lineage convention | No depth field exists to relate to ancestry |
| F3 | Limit conservation against the actual established ceiling | No established ceiling exists (see W0 §4) |
| F4 | Refusal / authority separation | No depth verdict exists to separate from authorization |
| F5 | Reentry and retention of depth | No retained depth exists to conserve |
| F6 | Nonvacuity and composition | No supported depth contract exists to show reachable states |

## Proof refinement map

Not applicable (D2). No model → no refinement map → no compiled oracle.

## Nonvacuity

Not applicable (D2). No accepted/refused/unknown depth states exist in
production to demonstrate.

## Missing prerequisite (recorded for reopen)

See `qualification.json` `missing_prerequisite` and `reopen_condition`.

## Environmental assumptions stated explicitly

- Authority provenance: the session lineage fields are derived from
  `sessionMetadata` / persisted rows; no depth authority exists.
- Numeric domain: no integer depth field exists.
- Effective configuration identity: no configured ceiling exists.
- Reader/decoder behavior: `SessionManifestSchema` / `patchSqliteRow` decode
  lineage fields; no depth decode.
- Dafny verification does not itself prove a filesystem, host, concurrency,
  crash-safety, or real-world authorization implementation.

## Verdict

The formal qualification cannot be truthfully completed for a depth
restriction because none is implemented. This is recorded as a D2 proof gap,
per the disposition definition ("unestablished limit … missing existing seam …
proof/correspondence/gate gap").
