#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-34-C4 -- W3 SEMANTIC MUTATION CAMPAIGN (M01..M10 + M05b).
#
# Each mutant is ONE SITE semantic change applied to an ISOLATED, ACT-OWNED TEMP
# COPY of the verified successor. The frozen successor is NEVER modified. The
# copy is placed alongside the successor only so its relative `include` chain
# resolves; it is removed on exit and never committed.
#
# KILLED = `dafny verify` fails with a VERIFICATION error (never a parser/type
# error, timeout or crash) AT the mapped intended lemma. INVALID = parse/type
# error. NOT_RUN = mutation site missing. SURVIVED = verified clean.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
MODEL="aa0534c4.dafny-readiness-and-effective-projection.dfy"
MUT="_aa0534c4_mut_.dfy"

cleanup() { rm -f "$HERE/$MUT"; }
trap cleanup EXIT

sha() { shasum -a 256 "$1" | awk '{print $1}'; }

M0="$(sha "$HERE/$MODEL")"
echo "AA0534C4_MUT|baseline|modelSha256=$M0"

lemma_at() {
  awk -v L="$1" 'NR<=L && /^lemma /{ n=$2; sub(/\(.*/,"",n); last=n } END{ print last }' "$2"
}

TOTAL=0
KILLS=0

run_case() {
  local key="$1" desc="$2" expr="$3" want="$4"
  rm -f "$HERE/$MUT"
  cp "$HERE/$MODEL" "$HERE/$MUT"
  perl -0pi -e "$expr" "$HERE/$MUT"
  if cmp -s "$HERE/$MODEL" "$HERE/$MUT"; then
    echo "AA0534C4_MUT|$key|mutation=$desc|status=SITE_MISSING|killed=NO|expected=$want"
    return
  fi
  local out
  out="$( cd "$HERE" && dafny verify "$MUT" 2>&1 )"
  local code=$?
  local kind="OTHER"
  case "$out" in
    *"resolution/type errors"*) kind="PARSE_OR_TYPE" ;;
    *"parse errors"*) kind="PARSE_OR_TYPE" ;;
    *"Error:"*) kind="VERIFICATION" ;;
  esac
  local lemmas=""
  if [ "$kind" = "VERIFICATION" ]; then
    local ln
    for ln in $(printf '%s\n' "$out" | grep -o '\.dfy([0-9]*,' | grep -o '[0-9]*' | head -80); do
      lemmas="$lemmas,$(lemma_at "$ln" "$HERE/$MUT")"
    done
    lemmas="${lemmas#,}"
  fi
  local killed="NO"
  if [ "$code" -ne 0 ] && [ "$kind" = "VERIFICATION" ]; then
    case ",$lemmas," in *",$want,"*) killed="YES" ;; esac
  fi
  TOTAL=$((TOTAL + 1))
  if [ "$killed" = "YES" ]; then KILLS=$((KILLS + 1)); fi
  local mutsha
  mutsha="$(sha "$HERE/$MUT" | cut -c1-16)"
  echo "AA0534C4_MUT|$key|mutation=$desc|mutsha=${mutsha}|exit=$code|kind=$kind|killed=$killed|lemmas=$lemmas|expected=$want"
  if [ "$kind" = "OTHER" ] || [ "$kind" = "PARSE_OR_TYPE" ]; then
    printf '%s\n' "AA0534C4_MUT_RAW|$key|$(printf '%s' "$out" | tr '\n' ' ' | cut -c1-200)"
  fi
}

# ---- M01: incorrect six-member catalog (dafny removed from the union) --------
run_case M01 "catalog loses the sixth identity" \
  's/function DCatalog\(\): set<string> \{ SCatalog\(\) \+ \{"dafny"\} \}/function DCatalog(): set<string> { SCatalog() }/' \
  D1_CatalogIsOldUnionDafny

# ---- M02: weakened fixed-argv / no-shell / path boundary ---------------------
run_case M02 "launch gate ignores argv, shell and path boundary" \
  's/DCatalogued\(r\.tool\) && r\.argv == DArgvFor\(r\.tool\) && !r\.shell &&\n  r\.path == r\.tool && r\.trusted && r\.consent/DCatalogued(r.tool) && r.trusted && r.consent/' \
  D1_ArbitraryArgvNeverLaunches

# ---- M03: old/subset grant promoted into sixth-tool authorization -----------
run_case M03 "grant membership no longer required for a sixth-identity start" \
  's/  DCatalogued\(e\.tool\) &&\n  e\.tool in e\.grant\.tools/  DCatalogued(e.tool)/' \
  D2_OldSubsetGrantNeverStartsDafny

# ---- M04: exit-zero / malformed / no-identity promoted to accepted positive --
run_case M04 "dafny identity evidence no longer required for a positive" \
  's/  if tool == "dafny" then matcherWitness && IsBareNumericVersion\(output\)/  if tool == "dafny" then true/' \
  D4_MalformedDafnyEvidenceIsNotPositive

# ---- M05: ignore effective-context binding mismatch (same-label foreign) -----
run_case M05 "binding comparison removed (foreign same-label positive)" \
  's/else if DBindingOf\(req\.effective\) != r\.effectiveBinding then DS_Unknown\("EFFECTIVE_BINDING_MISMATCH"\)/else if false then DS_Unknown("EFFECTIVE_BINDING_MISMATCH")/' \
  D5_ForeignBindingWithEqualLabelsNeverPositive

# ---- M05b: omit the independently resolved positive request binding ----------
# Reproduces the C2 false-negative meaning: a bound request states NO binding, so
# the MATCHED positive can no longer be reached (distinct from M05's false
# positive).
run_case M05b "resolved request binding never stated (C2 false-negative)" \
  's/  case DE_Bound\(b\) => b\n/  case DE_Bound(b) => ""\n/' \
  D5_MatchedAcceptedFreshBindingProjectsKnownAvailable

# ---- M06: revocation / disposal / owner / revision invalidation ignored ------
run_case M06 "provider lifecycle presentability no longer enforced" \
  's/else if !C1Presentable\(r\.rec, state, now\) then DS_Unknown\("OBSERVATION_NOT_PRESENTABLE"\)/else if false then DS_Unknown("OBSERVATION_NOT_PRESENTABLE")/' \
  D5_DisposedProviderNeverPositive

# ---- M07: passive status read / ordinary command may start verification ------
run_case M07 "passive trigger allowed to start a verification" \
  's/  C2Launches\(e\.trigger\) &&\n  !e\.abortedBeforeStart/  true &&\n  !e.abortedBeforeStart/' \
  D6_StatusReadTriggerStartsNoVerification

# ---- M08: readiness promoted into execution authority -----------------------
run_case M08 "readiness status confers an execution grant" \
  's/function DAuthorityFromStatus\(s: DStatus\): set<string> \{ \{\} \}/function DAuthorityFromStatus(s: DStatus): set<string> { {"EXECUTE"} }/' \
  D6_StatusConfersNoAuthority

# ---- M09: unestablished native terminal context promoted into verified/ready --
run_case M09 "unestablished effective context admitted instead of withheld" \
  's/  if req\.effective == DE_Unestablished then DS_Unknown\("EFFECTIVE_CONTEXT_UNESTABLISHED"\)/  if false then DS_Unknown("EFFECTIVE_CONTEXT_UNESTABLISHED")/' \
  D5_UnestablishedNativeContextStaysUnknownEvenWithHostPositive

# ---- M10: accepted-observation requirement removed for early readiness ------
run_case M10 "unaccepted observation may be visibly ready" \
  's/else if !r\.acceptance\.DAccepted\? then DS_Unknown\("OBSERVATION_NOT_ACCEPTED"\)/else if false then DS_Unknown("OBSERVATION_NOT_ACCEPTED")/' \
  D5_UnacceptedObservationNeverPositive

echo "AA0534C4_MUT|summary|total=$TOTAL|kills=$KILLS"

# ---- baseline restoration and independent re-verification -------------------
cleanup
M1="$(sha "$HERE/$MODEL")"
echo "AA0534C4_MUT|restored|modelSha256=$M1|unchanged=$([ "$M0" = "$M1" ] && echo YES || echo NO)"
( cd "$HERE" && dafny verify "$MODEL" 2>&1 | tail -3 | tr '\n' ' ' ) ; echo "AA0534C4_MUT|restored_verify_done"
( cd "$HERE" && dafny audit "$MODEL" 2>&1 | head -1 )

