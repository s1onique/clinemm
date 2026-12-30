#!/bin/bash
# ACT-CLINEMM-ALM-02-C4 W3 — C4 semantic mutant catalog against the ADDITIVE
# observed relation model (alm02c4.observed-relation.dfy). Isolated copies under
# /tmp only; repository bytes are NEVER mutated. Catalog frozen before results.
set -u
SRC=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/tools/formal-verification/verification
ROOT=/tmp/alm02c5-c4-mut
DAFNY=/run/current-system/sw/bin/dafny
mkdir -p "$ROOT"

run_mutant() {
  id="$1"; desc="$2"; expr="$3"
  d="$ROOT/$id"
  rm -rf "$d"; mkdir -p "$d"
  cp "$SRC"/alm02c4.observed-relation.dfy "$d"/
  perl -0777 -pi -e "$expr" "$d/alm02c4.observed-relation.dfy"
  if cmp -s "$SRC/alm02c4.observed-relation.dfy" "$d/alm02c4.observed-relation.dfy"; then
    echo "=== $id ($desc) === mutation DID NOT APPLY"
    return
  fi
  echo "=== $id ($desc) ==="
  "$DAFNY" verify "$d/alm02c4.observed-relation.dfy" > "$d/out" 2>&1
  echo "model_exit=$?"
  grep -E "verified,|Error:" "$d/out" | head -8
}

# M4.1 interactions / handled-no treated as consent (consent replaced by click count)
run_mutant M4.1 'interactions/handled-no treated as consent' 's/o\.matchedYes >= 1 && o\.explicitApprovals >= 1/o.matchedYes + o.matchedNo >= 1/'

# M4.2 foreign/stale occurrence accepted as an authorization signal
run_mutant M4.2 'foreign/stale occurrence accepted' 's/o\.matchedYes >= 1 && o\.explicitApprovals >= 1/(o.matchedYes >= 1 || o.foreignAttempts >= 1) && o.explicitApprovals >= 1/'

# M4.3a absent/failed prepare accepted (prepare guard removed from the human path)
run_mutant M4.3a 'absent/failed prepare accepted' 's/o\.cardPublished && o\.matchedYes >= 1 && o\.explicitApprovals >= 1 && o\.prepareAttempts >= 1 &&\n    o\.prepareFailures == 0/o.cardPublished \&\& o.matchedYes >= 1 \&\& o.explicitApprovals >= 1/'

# M4.3b wrong start order accepted (chronology guard removed)
run_mutant M4.3b 'wrong start order accepted' 's/predicate ChronologyHolds\(o: TraceOccurrence\) \{\n  o\.observedStarts == 0 \|\|\n    \(o\.prepareAttempts >= 1 && o\.prepareFailures == 0 && o\.prepareSeqPresent && o\.spawnSeqPresent &&\n      o\.prepareBeforeSpawn\)\n\}/predicate ChronologyHolds(o: TraceOccurrence) { true }/'

# M4.4a failed Learn reservation admitted (succeeded guard removed)
run_mutant M4.4a 'failed Learn reservation admitted' 's/o\.reservationAttempted &&\n    o\.reservationSucceeded && /o.reservationAttempted \&\& /'

# M4.4b missing Learn reservation admitted (attempt + success guards removed)
run_mutant M4.4b 'missing Learn reservation admitted' 's/o\.reservationAttempted &&\n    o\.reservationSucceeded && //'

# M4.5 Learn revocation guard removed
run_mutant M4.5 'Learn revocation guard removed' 's/!o\.cardPublished && o\.learnEligible && o\.learnOn && o\.consentBound && o\.reservationAttempted &&/!o.cardPublished \&\& o.learnEligible \&\& o.consentBound \&\& o.reservationAttempted \&\&/'

# M4.6 ordinary approved route constrained by Learn-only prerequisites
run_mutant M4.6 'human route conflated with Learn-only prerequisites' 's/o\.cardPublished && o\.matchedYes >= 1 && o\.explicitApprovals >= 1 && o\.prepareAttempts >= 1 &&\n    o\.prepareFailures == 0/o.cardPublished \&\& o.matchedYes >= 1 \&\& o.explicitApprovals >= 1 \&\& o.prepareAttempts >= 1 \&\& o.prepareFailures == 0 \&\& o.learnOn \&\& o.reservationSucceeded/'

# M4.7 positive approval reuse (one approval licenses two starts)
run_mutant M4.7 'positive approval reuse allowed' 's/  then 1\n  else 0\n\}/  then 2\n  else 0\n}/'

# M4.8 trace relation disconnected from the observed start (bound always true)
run_mutant M4.8 'trace relation disconnected from observed start' 's/predicate StartsWithinBound\(o: TraceOccurrence\) \{\n  o\.observedStarts <= PermittedStarts\(o\)\n\}/predicate StartsWithinBound(o: TraceOccurrence) { true }/'

echo "=== pristine digest ==="
shasum -a 256 "$SRC/alm02c4.observed-relation.dfy" "$SRC/alm02c4.relation-harness.dfy"
