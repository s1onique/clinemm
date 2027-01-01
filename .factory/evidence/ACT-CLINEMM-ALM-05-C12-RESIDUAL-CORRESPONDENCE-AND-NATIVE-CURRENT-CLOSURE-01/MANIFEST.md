# ACT-CLINEMM-ALM-05-C12 — D2 CHECKPOINT MANIFEST (NOT A D1 SEAL)

This is the scoped manifest of an **incomplete** run. It is **not** a D1 seal and
does not attest qualification.

## Expected evidence roster (this checkpoint)

| Member | Content |
| --- | --- |
| `TERMINAL-REPORT.md` | D2 terminal account (identity, established items, unmet items, cell accounting, limits, prerequisites) |
| `MANIFEST.md` | this manifest |
| `SHA256SUMS` | self-excluding digest list over the durable members |
| `w0/CUSTODY.md` | W0 custody, lineage reconciliation, frozen identities, manifests, inventories, baseline RED |
| `w1/ACCEPTANCE-FIXTURE.md` | W1a RED → GREEN fixture repair |
| `w1/PHASE-INTEGRATION.md` | W1b orchestration adversaries at the real coverage predicate |
| `w1/INDEPENDENT-ACCEPTANCE.md` | W1c comparator recomputation + rejection roster |
| `w3/REPLAY-CONSERVATION.md` | W3e replay rosters + adjudication against the owning contract |
| `w3/fresh-observation-run/observations.jsonl` | raw 22-row fresh observation artifact (sha256 `4c4fada2…bf6b3fa`) |
| `w3/fresh-observation-run/summary-observation-production.json` | producer summary, `complete: true`, sourceDigest `2fcb4774…d41d956` |

## Corpus / stash custody at delivery

- protected stashes: `cb839fdfc7e47df720c924c98b9ec6a744b0226d`,
  `7e501263a5a52a1793458e4d273ab29f9622461d` — list-only observation, untouched.
- frozen corpus/model/oracle/Learn-asset/`Domain.elm` — byte-identical (digests in
  `TERMINAL-REPORT.md` §1). Corpus schema-level 108/108 count remains UNVERIFIED.
- predecessor C11 evidence: `SHA256SUMS` 14/14 OK and
  `SHA256SUMS.c11-checkpoint` 178/178 OK, verified from the repository root.

## Explicit exemptions (not staged, not deleted)

- Transient invocation-root products outside the repository
  (`/tmp/c12-w5-run-b/*` incl. `observation-child.*` logs and
  `observation-binding.preload.ts`) — not source inputs, not secrets, not staged.
- No pre-existing C11 exempt file was deleted; none is present in this checkout.
- No oracle C#/Python build products were created (the oracle was never executed
  in C12 — the native toolchain is blocked).

## Identity binding

The **qualifying** native subject does not exist for C12 (no native campaign was
run), so no qualifying/final pair is claimed. The delivery subject is the commit
that introduces this manifest; its measured HEAD/tree and the post-commit
tracked-status readback are recorded in the ledger handoff and in the final
answer, not embedded here as a guessed future SHA.
