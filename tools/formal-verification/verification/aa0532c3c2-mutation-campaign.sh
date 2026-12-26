#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-32-C3-C2 -- W4 SEMANTIC MUTATION CAMPAIGN.
#
# Each mutant is ONE SITE semantic change applied to an ISOLATED TEMP COPY of
# the verified relation model. KILLED = `dafny verify` fails with a VERIFICATION
# error (never a parser/type error, timeout or crash) AT the mapped intended
# lemma. The frozen parent model is never modified: the baseline is re-verified
# and re-audited at the end and its SHA-256 is compared with the start value.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
MODEL="aa0532c3c2.actual-execution-context-composition.dfy"
HARNESS="aa0532c3c2.correspondence-harness.dfy"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/aa0532c3c2-mut.XXXXXXXX")"
trap 'rm -rf "$WORK"' EXIT

sha() { shasum -a 256 "$1" | awk '{print $1}'; }

M0="$(sha "$HERE/$MODEL")"
H0="$(sha "$HERE/$HARNESS")"
echo "AA0532C3C2_MUT|baseline|modelSha256=$M0|harnessSha256=$H0"

lemma_at() {
  awk -v L="$1" 'NR<=L && /^lemma /{ n=$2; sub(/\(.*/,"",n); last=n } END{ print last }' "$2"
}

TOTAL=0
KILLS=0

run_case() {
  local key="$1" desc="$2" expr="$3" want="$4"
  local dir="$WORK/$key"
  mkdir -p "$dir"
  cp "$HERE/$MODEL" "$dir/$MODEL"
  cp "$HERE/$HARNESS" "$dir/$HARNESS"
  perl -0pi -e "$expr" "$dir/$MODEL"
  if cmp -s "$HERE/$MODEL" "$dir/$MODEL"; then
    echo "AA0532C3C2_MUT|$key|mutation=$desc|status=SITE_MISSING|killed=NO|expected=$want"
    return
  fi
  local out
  out="$(cd "$dir" && dafny verify "$MODEL" 2>&1)"
  local code=$?
  local kind="OTHER"
  case "$out" in
    *"resolution/type errors"*) kind="PARSE_OR_TYPE" ;;
    *"error"*) kind="VERIFICATION" ;;
  esac
  if [ "$kind" = "OTHER" ]; then
    printf '%s\n' "AA0532C3C2_MUT_RAW|$key|$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-220)"
  fi
  local lemmas=""
  if [ "$kind" = "VERIFICATION" ]; then
    local ln
    for ln in $(printf '%s\n' "$out" | grep -o '\.dfy([0-9]*,' | grep -o '[0-9]*' | head -6); do
      lemmas="$lemmas,$(lemma_at "$ln" "$dir/$MODEL")"
    done
    lemmas="${lemmas#,}"
  fi
  local killed="NO"
  if [ "$code" -ne 0 ] && [ "$kind" = "VERIFICATION" ]; then
    case ",$lemmas," in *",$want,"*) killed="YES" ;; esac
  fi
  TOTAL=$((TOTAL + 1))
  if [ "$killed" = "YES" ]; then KILLS=$((KILLS + 1)); fi
  echo "AA0532C3C2_MUT|$key|mutation=$desc|exit=$code|kind=$kind|killed=$killed|lemmas=$lemmas|expected=$want"
}

# ---- M01..M09 -------------------------------------------------------------
run_case M01 "absent-binding fallback removed (label-only equality)" \
  's/else if ctx\.binding != MB_Some\(obs\.binding\) then R_Unknown/else if false then R_Unknown/' \
  F3_LabelOnlyCannotMatchBound

run_case M02 "divergent/re-read launch: capture ignores material" \
  's/case MM_Some\(cm\) => SameMaterial\(cm, m\)/case MM_Some(cm) => true/' \
  F2_CaptureWithoutObservableRouteIsWithheld

run_case M03 "ignore cwd and material (route-only material equality)" \
  's/function SameMaterial\(a: EnvMaterial, b: EnvMaterial\): bool \{\n  a == b\n\}/function SameMaterial(a: EnvMaterial, b: EnvMaterial): bool {\n  a.route == b.route\n}/' \
  F2_CaptureWithoutObservableRouteIsWithheld

run_case M04 "stale receipt re-stamp (freshness check removed)" \
  's/else if now - obs\.at > maxAge then R_Unknown/else if false then R_Unknown/' \
  F4_StaleObservationRefuses

run_case M05 "future observation accepted (clock skew check removed)" \
  's/else if now < obs\.at then R_Unknown/else if false then R_Unknown/' \
  F4_FutureObservationRefuses

run_case M06 "owner omission (receipt owner not checked)" \
  's/else if obs\.owner != ctx\.owner then R_Unknown/else if false then R_Unknown/' \
  F4_OwnerChangeRefuses

run_case M07 "revocation omission (grant flag not checked)" \
  's/else if !obs\.granted then R_Unknown/else if false then R_Unknown/' \
  F4_RevokedGrantRefuses

run_case M08 "attempts == starts (start counted as attempt)" \
  's/ensures Frame\(1, 0, 0, "OBSERVED_UNAVAILABLE", R_KnownUnavailable\)\.started == 0/ensures Frame(1, 0, 0, "OBSERVED_UNAVAILABLE", R_KnownUnavailable).started == 1/' \
  F5_AttemptIsNotStart

run_case M09 "failed/absent becomes available" \
  's/else if obs\.available then R_KnownAvailable else R_KnownUnavailable/else if obs.available then R_KnownAvailable else R_KnownAvailable/' \
  F3_SameContextPositiveAndAbsenceAreDistinct

# ---- M10..M14 -------------------------------------------------------------
run_case M10 "sanitized complete becomes ambient merge" \
  's/  ensures m != ambient/  ensures m == ambient/' \
  F6_CompleteNotMerged

run_case M11 "readiness grants admission/write authority" \
  's/  case R_KnownAvailable => false/  case R_KnownAvailable => true/' \
  F6_ReadinessGrantsNothing

run_case M12 "shared/declared token falsely sufficient (any binding matches)" \
  's/else if ctx\.binding != MB_Some\(obs\.binding\) then R_Unknown/else if ctx.binding == MB_None then R_Unknown/' \
  F3_IndependentContextsWithIdenticalLabelsAreIsolated

run_case M13 "unobservable context accepted (no withholding)" \
  's/  if ctx\.unestablished then R_Unknown/  if false then R_Unknown/' \
  F2_UnobservableRouteMayNotInheritPositive

run_case M14 "configured resolution failure falls back to a launch" \
  's/case R_Resolved\(_, _, _\) => true\n  case R_Unavailable\(_\) => false/case R_Resolved(_, _, _) => true\n  case R_Unavailable(_) => true/' \
  F1_ConfiguredFailureCannotLaunchOrRecord

# ---- X01..X04 extra discriminators ----------------------------------------
run_case X01 "revision ignored (stale revision accepted)" \
  's/else if obs\.revision != ctx\.revision then R_Unknown/else if false then R_Unknown/' \
  F4_RevisionChangeRefuses

run_case X02 "equivalent valid control always withheld" \
  's/  else if obs\.available then R_KnownAvailable else R_KnownUnavailable/  else R_Unknown/' \
  F2_EquivalentControlIsReachable

run_case X03 "read/status frame launches" \
  's/ensures Frame\(0, 0, 0, "STATUS_ONLY", R_Unknown\)\.attempted == 0/ensures Frame(0, 0, 0, "STATUS_ONLY", R_Unknown).attempted == 1/' \
  F6_ReadStatusLaunchesNothing

run_case X04 "absent capture accepted (no capture required)" \
  's/     case MM_None => false/     case MM_None => true/' \
  F2_CaptureWithoutObservableRouteIsWithheld

# ---- baseline restore: frozen parent unchanged, verify + audit GREEN ------
echo "AA0532C3C2_MUT|SUMMARY|cases=$TOTAL|killed=$KILLS"

MB="$(sha "$HERE/$MODEL")"
HB="$(sha "$HERE/$HARNESS")"
VOUT="$(cd "$HERE" && dafny verify "$MODEL" 2>&1)"
VEXIT=$?
AOUT="$(cd "$HERE" && dafny audit "$MODEL" 2>&1)"
AEXIT=$?
HOUT="$(cd "$HERE" && dafny verify "$HARNESS" 2>&1)"
HEXIT=$?
HAOUT="$(cd "$HERE" && dafny audit "$HARNESS" 2>&1)"
HAEXIT=$?
echo "AA0532C3C2_MUT|RESTORE|modelSha256Unchanged=$([ "$MB" = "$M0" ] && echo YES || echo NO)|harnessSha256Unchanged=$([ "$HB" = "$H0" ] && echo YES || echo NO)|verifyExit=$VEXIT|auditExit=$AEXIT|harnessVerifyExit=$HEXIT|harnessAuditExit=$HAEXIT"
echo "AA0532C3C2_MUT|RESTORE_VERIFY|$(printf '%s' "$VOUT" | tr '\n' ' ' | sed 's/  */ /g' | cut -c1-120)"
echo "AA0532C3C2_MUT|RESTORE_AUDIT|$(printf '%s' "$AOUT" | head -1)"


