# ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-01

PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
AUTHORITY: native FWL (`LEDGER_AUTHORITATIVE`)
ENTRY_HEAD: `8b66e616a33338fad29252fe15f4d71d4534a3d8`
REVIEWED_HEAD: `e32fead29019767d2685e952abcfb0a4782a43a2` (ancestor; its
`evidence-location.ts` blob `026421a0…` is byte-identical to the entry head's)

TERMINAL DISPOSITION: **`PASS_EVIDENCE_INCARNATION_AND_DELETION_AUTHORITY_REPAIRED`**

The four previously repaired counterexamples (A: cross-session symlink, B: alias
onto internal data, C: removed/replaced entry, D: refusal created nothing) and
their witnesses are PRESERVED: the suite went 17 → 24 controls with **no
predecessor control removed** (`01-entry-head.txt`). No Elm file, no transition, no
scheduling, no completion authority was touched.

## W1 — Sequential grant incarnation conservation

### The counterexample

The reviewed head decided authority arithmetically: the pathname's
`lstat().dev/.ino` had to equal the NUMBERS recorded at grant time. Numbers are
not an incarnation. Remove the granted directory, create a DIFFERENT directory at
the same pathname, and if the allocator hands the new directory the old identity,
the recorded numbers describe the REPLACEMENT and the old grant authorizes a
directory it never granted.

### Why the real filesystem cannot demonstrate it (and what does)

Measured on this checkout (`02-w1-allocator-probe.txt`):

```
A) allocator recycling WITHOUT a pin: 0/300 recreated directories kept the old inode
B) descriptor opened: path ino == fstat ino -> true
C) after removing the directory the descriptor is still valid
D) recreated directory ino != pinned object's ino
```

"the allocator did not recycle today" is not an invariant, so the fix is not a
stronger comparison — it is an OBJECT, not a number. The grant now:

1. PINS the entry with an OPEN DIRECTORY DESCRIPTOR (`openPin`), before the grant
   is published; failing to pin is a REFUSAL (`evidence_location_not_pinnable`),
   never a weaker grant;
2. derives its authority from `fstat(descriptor)`, the object it holds;
3. requires the pathname to claim THAT object's identity
   (`evidenceEntryIsSameIncarnation`) and to still canonicalize to itself.

While the descriptor is open the pinned inode stays allocated, so a replacement
CANNOT obtain that identity — the guarantee does not depend on allocator
behaviour. The deterministic supplement the ACT requires is the pure predicate,
driven by a differential (`03-w1-deterministic-discriminator.txt`) that applies
the reviewed-head rule and the corrected rule to the SAME fabricated recycled
identity:

```
reviewedHeadRuleAuthorizes({7,42}, {7,42}) === true   // the defect
evidenceEntryIsSameIncarnation({7,42}, {7,42}, null) === false
evidenceEntryIsSameIncarnation({7,42}, {7,42}, {7,99}) === false
```

Real-filesystem controls: deletion/recreation BETWEEN two observations and
deletion OBSERVED before recreation both leave the grant authorizing nothing.

### Disposal and restore

Descriptors are a resource, so disposal is first-class:
`location.dispose()` (idempotent), `disposeTWLEvidenceLocationGrant(sessionId)`
(rides the existing `disposeTaskWorkLedgerBinding` lifecycle — the ONLY production
call site added), and `closeTWLEvidenceLocationGrants()` for teardown. The grant
RECORD (identity + ownership) is retained after disposal, because revocation ends
observation authority but must not erase what the host created. A disposed grant
authorizes nothing for ever; a legitimate restore opens a NEW grant over the same
entry.

Explicitly NOT claimed: atomic artifact-read confinement (a rename racing between
the identity check and the read is not eliminated — that would require reading
through the descriptor, which the existing observation interface does not do).


## W2 — Deletion authority

Removal derived the entry from `(canonical pathname, session id)` and deleted it
recursively. That is OWNERSHIP INFERRED FROM A NAME: a refused admission, an
unrelated pre-existing directory, or another party's entry at that pathname would
all have been deleted. Removal now requires ALL of:

- a grant record for the session exists (the host opened the location at the
  identity boundary);
- the record says the host **created** the entry (an adopted pre-existing
  directory is not the host's to delete);
- the entry is a real directory at the exact canonical pathname, or absent;
- while pinned, the descriptor still denotes this incarnation.

Everything else is `refused_not_owned`. A symbolic link is no longer unlinked —
the link is not ours either — so its target survives and the disposition is
distinguishable from absence. A filesystem refusal is `failed`, not `absent`.

| Required control | Control in the suite | Result |
|---|---|---|
| refused admission cannot authorize deletion | "a refused admission cannot authorize deleting pre-existing contents" | PASS |
| unrelated pre-existing contents survive | same + "an adopted pre-existing directory is observed but never deleted" | PASS |
| another session's evidence survives | "another session's evidence and this session's runtime data survive" | PASS |
| runtime data survives | same (internal session dir + durable sidecar) | PASS |
| legitimately owned evidence is cleaned through the actual session lifecycle | "a host-created entry is cleaned by the session lifecycle and the grant is revoked for ever" | PASS |
| symlink targets survive | "session deletion … never follows a link" (link REFUSED, target intact) | PASS |
| failed deletion is distinguishable from absence | "a filesystem refusal is reported as failure, not as absence" | PASS |
| revoked grants remain revoked | disposal + re-create-at-same-pathname controls | PASS |

STATED LIMIT: ownership is remembered per PROCESS. Evidence created by an earlier
process has no record here and is LEFT IN PLACE (fail closed, session-named,
bounded) rather than deleted on a name. Within one process the ordinary
session-deletion lifecycle cleans it. No retention subsystem was added.

## W3 — Evidence subject correction

Every FVOR-01 addendum receipt had been recorded with `source_head = ENTRY_HEAD`,
including the GREEN receipts that were executed against the CORRECTED tree. The
execution subject of those receipts is `ed62cfc16` — verified independently: the
committed blob of `session-host.ts` at that commit is `19257b45…`, the exact
sha256 the GREEN receipt records.

Corrected with native ledger operations only (`12-evidence-subject-correction.txt`):

- the two receipts whose subject IS the entry head are unchanged
  (`…-ENTRY-HEAD`, `…-Q1-RED`);
- the other nine were `evidence withdraw`n (retained, revoked, with the actor and
  the reason recorded) and re-added as `…-SOURCE-BOUND` with
  `source_head = ed62cfc16` and `publication_head = 8b66e616a` (the commit that
  published the artifact);
- every re-added record points at the SAME artifact path with the SAME sha256 and
  byte size, so historical evidence BYTES and IDENTITIES are conserved.

## Gates executed

| Gate | Result |
|---|---|
| Evidence-location suite at the reviewed head (RED) | 5 failed / 19 passed — every predecessor control still GREEN |
| Evidence-location suite + incarnation discriminator (GREEN) | 28/28 |
| TWL suites (base config) | 26 files, 261/261 |
| Connected lifecycle witness (real `AgentRuntime`/`LocalRuntimeHost`) | 5/5 |
| `bun run check-types` | exit 0 (0 `error TS`) |
| `bun run check-types:c2-4-c-bridge` | exit 0, frozen baseline match, baseline NOT refreshed |
| biome check (touched files) | clean |

## Source identity

| File | Role | sha256 |
|---|---|---|
| `…/task-work-ledger/evidence-location.ts` | the correction | `7d0efb09…` |
| `…/task-work-ledger/session-host.ts` | disposal wiring (8 lines) | `7de9a6a7…` |
| `…/__tests__/task-work-ledger.evidence-location-incarnation01.test.ts` | W1 discriminator (new) | `51231f92…` |
| `…/__tests__/task-work-ledger.verification-admissibility01-correction01.evidence-location.test.ts` | W1/W2 controls | `75f643c4…` |

## Not done

No general retention subsystem; no new storage root; no atomic-confinement claim;
no POSIX-only guard bolted on — a platform that cannot open a directory descriptor
REFUSES the grant (`evidence_location_not_pinnable`), leaving the pre-existing
workspace-only authority exactly as it was. No Elm/kernel/transition change, no
scheduling change, no completion-authority change, no baseline refresh.

## Handoff

REC-06 acceptance remains **PENDING** (LIVE dogfood). The FVOR addendum is
committed (`ed62cfc16` + `8b66e616a`); this correction is the combined
evidence-subject and evidence-authority repair. Next: exact-head VSIX packaging,
then the sixth dogfood. No new P0 appeared, so no further review cycle is opened.
