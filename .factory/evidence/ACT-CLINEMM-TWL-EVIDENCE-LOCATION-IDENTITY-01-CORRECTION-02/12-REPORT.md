# ACT-CLINEMM-TWL-EVIDENCE-LOCATION-IDENTITY-01-CORRECTION-02

Evidence-location destructive authority: a disposed descriptor and a re-grant must not
delete somebody else's directory.

- PRIMARY_ITEM: `EPIC-CLINEMM-IECR/REC-06`
- ENTRY_HEAD = REVIEWED_HEAD = `db26ba20`
- SOURCE_HEAD (bounded correction) = `7ce51bf2`
- Terminal disposition: **`PASS_DESTRUCTIVE_AUTHORITY_CONSERVED`**
- REC-06 acceptance remains **pending** (LIVE dogfood).

## 1. What was wrong

CORRECTION-01 made the grant a PIN (an open directory descriptor) and made removal require
HOST-ESTABLISHED OWNERSHIP. Both repairs were real. Both then tracked **ownership** and
**incarnation** as *separate* facts, and the invariant only holds when they are one fact.

### D1 — deletion after disposal

`removeTWLEvidenceLocation` checked the incarnation inside `if (record.pin !== null)`. After
`dispose()` the pin is `null`, so the check was **skipped entirely** while the retained
`owned` flag survived. Sequence: open (host creates), dispose, delete the granted
directory, create an unrelated directory at the same pathname, remove → the unrelated
directory was **deleted recursively**.

This is not a race: it is the documented session-deletion lifecycle. The predecessor's own
control asserted it — *"the session-deletion lifecycle disposes the binding ... BEFORE
cleanup runs, and cleanup still establishes ownership"*. Ownership was being established
from a **name**.

### D2 — ownership laundering through re-grant

`owned = createdByHost || previous?.owned === true`, keyed by session id. A re-grant closes
the previous pin (`forgetGrant`) and pins whatever is at the pathname **now**, and records
that new object's identity. So: open, replace the directory with unrelated contents,
reopen the same session identity → live pin + matching identity + inherited ownership —
three claims that all describe the **replacement** → removal deletes it.

### W3 — resource and disposition defects found on the way

- `closeTWLEvidenceLocationGrants()` cleared the record map **inside** the loop that
  released descriptors, so `disposeTWLEvidenceLocationGrant` found no record for every
  session after the first: only one descriptor was returned and the rest stayed **open and
  authorizing** after teardown was declared complete.
- removal reported `absent` for **any** `lstat` failure. `ENOENT` is the only fact that means
  "there is nothing here"; an unreadable entry was reported as already cleaned up.

## 2. The correction (one predicate, not two flags)

> Recursive deletion requires host-established ownership **and** continuous proof of the
> same directory incarnation.

1. **A disposed descriptor authorizes nothing.** Removal requires a live pin; `record.pin
   === null` → `refused_not_owned`. Continuous incarnation proof needs a held object, and a
   name is not a proof.
2. **Ownership is inherited only across a held identity.** `ownsPinnedIncarnation()` requires
   the previous record to have created the entry, to be about this exact entry pathname,
   to still hold an **open** descriptor, and that descriptor to still denote the identity
   just pinned. Since the old descriptor is open, its inode cannot be reallocated, so
   "identities agree" means "same directory" — not "a recycled allocation agrees".
3. **Unreadable ≠ absent.** `ENOENT` → `absent`; every other error → `failed`.
4. **Teardown returns every descriptor**, clearing the map once afterwards.

Deletion authority is now co-extensive with the observation grant. `removeTWLEvidenceLocation`
still deletes the host's own directory while the grant holds it, and **retains** it once the
descriptor is returned or the record is gone. That retention is the deliberate, authorized
trade (W2: *"prefer fail-closed retention over maintaining an additional long-lived
 deletion-authority subsystem"*); no retention service, durable ownership protocol, new
storage root or confinement architecture was introduced.

## 3. Necessity (ablation)

Reverting **only** `evidence-location.ts` to `db26ba20` reproduces exactly the RED shape with
the unchanged discriminator: **5 failed / 3 passed**. The same 8 controls against the
corrected file: **8 passed**. See `04-w3-ablation-necessity.txt`.

## 4. Gates

| Gate | Result | Receipt |
|---|---|---|
| RED at ENTRY_HEAD (D1, D2, teardown, ENOENT) | 5 failed / 3 passed, exit 1 | `02-w1-red-at-entry-head.txt` |
| Evidence-location suites (3 files) | 36 passed / 36, exit 0 | `03-w1-green-after-correction.txt` |
| Ablation (production reverted) | 5 failed / 3 passed, exit 1 | `04-w3-ablation-necessity.txt` |
| Full TWL suites | 27 files / 269 tests passed, exit 0 | `05-twlsuites-green.txt` |
| Both connected bridge suites | 9/9 and 4/4 passed, exit 0 | `06-connected-bridge.txt` |
| Extension typecheck (`bun run check-types`) | exit 0 | `07-typecheck.txt` |
| Bridge typecheck vs frozen baseline | 5 diagnostics match, exit 0, **not refreshed** | `08-bridge-baseline.txt` |
| Touched-file Biome check | exit 0 | `09-lint-format.txt` |
| Source identity | 3 files, +411/−35 | `10-source-identity.txt` |
| Execution-subject bindings | corrected + distinct | `11-evidence-subject-bindings.txt` |

## 5. Preserved

- every predecessor control (24 → 24 in the evidence-location suite, 4 incarnation
  discriminator controls unchanged); **no predecessor test was removed**;
- every predecessor evidence artifact and every accepted FVOR change; the contradictory
  CORRECTION-01 lint receipt is byte-for-byte preserved and superseded, not edited;
- legitimate observation (`roots()`), restore (rediscovery of the same entry), the
  workspace-only fallback (a refusal grants nothing), session isolation, and fail-closed
  grants — all unchanged and still exercised;
- no Elm, scheduler, completion, prompt or mutation-token change; the diagnostic baseline
  was not refreshed.

## 6. Stated limits

- The correction does not claim atomic filesystem confinement; sequential replacement is
  what is tested, as in CORRECTION-01.
- Ownership remains per process, and now also per held descriptor. Evidence whose grant was
  disposed, evicted, or created by an earlier process is **retained** in place (bounded,
  session-named). This is the authorized fail-closed disposition, not an oversight.
- One predecessor control changed its asserted disposition: cleanup-after-disposal (the D1
  shape) is now `refused_not_owned`, and cleanup on a live grant is proven separately in the
  same test.
