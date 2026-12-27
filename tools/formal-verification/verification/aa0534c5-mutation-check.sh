#!/usr/bin/env bash
# ACT-CLINEMM-AA-05-34-C5 -- W4 C5-SPECIFIC PROOF-SENSITIVITY CHECK (separate
# numerator from the mandatory 11 C4 mutants). Mutates ISOLATED temp copies of
# the ACT-OWNED C5 adapter to prove its NEW invariants are load-bearing. The
# frozen C5 adapter and C4 model are NEVER modified; the temp copy is removed on
# exit and never committed.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="aa0534c5.correspondence-adapter.dfy"
MUT="_aa0534c5_mut_.dfy"
cleanup() { rm -f "$HERE/$MUT"; }
trap cleanup EXIT

sha() { shasum -a 256 "$1" | awk '{print $1}'; }
S0="$(sha "$HERE/$SRC")"
echo "AA0534C5_MUT|baseline|adapterSha256=$S0"

lemma_at() {
  awk -v L="$1" 'NR<=L && /^lemma /{ n=$2; sub(/\(.*/,"",n); last=n } END{ print last }' "$2"
}

run_c5() {
  local key="$1" desc="$2" expr="$3" want="$4"
  rm -f "$HERE/$MUT"
  cp "$HERE/$SRC" "$HERE/$MUT"
  perl -0pi -e "$expr" "$HERE/$MUT"
  if cmp -s "$HERE/$SRC" "$HERE/$MUT"; then
    echo "AA0534C5_MUT|$key|mutation=$desc|status=SITE_MISSING|killed=NO|expected=$want"; return
  fi
  local out code kind lemmas ln killed
  out="$( cd "$HERE" && dafny verify "$MUT" 2>&1 )"; code=$?
  kind="OTHER"
  case "$out" in *"resolution/type errors"*) kind="PARSE_OR_TYPE";; *"parse errors"*) kind="PARSE_OR_TYPE";; *"Error:"*) kind="VERIFICATION";; esac
  lemmas=""
  if [ "$kind" = "VERIFICATION" ]; then
    for ln in $(printf '%s\n' "$out" | grep -o '\.dfy([0-9]*,' | grep -o '[0-9]*' | head -80); do
      lemmas="$lemmas,$(lemma_at "$ln" "$HERE/$MUT")"
    done
    lemmas="${lemmas#,}"
  fi
  killed="NO"
  if [ "$code" -ne 0 ] && [ "$kind" = "VERIFICATION" ]; then
    case ",$lemmas," in *",$want,"*) killed="YES" ;; esac
  fi
  echo "AA0534C5_MUT|$key|mutation=$desc|exit=$code|kind=$kind|killed=$killed|expected=$want"
}

# CM1: remove the label-only discriminator branch (label-only falls through).
run_c5 CM1 "label-only branch removed" \
  's/if req\.effective\.C5_LabelOnly\? then DS_Unknown\("WRONG_EFFECTIVE_CONTEXT"\)/if false then DS_Unknown("WRONG_EFFECTIVE_CONTEXT")/' \
  C5LabelOnlyNeverPromotes

# CM2: break the conservation carrier (DE_Bound maps to unestablished).
run_c5 CM2 "C5FromC4 loses bound binding" \
  's/  case DE_Bound\(b\) => C5_Bound\(b\)/  case DE_Bound(b) => C5_Unestablished/' \
  C5Conservation

# baseline restore + verify
S1="$(sha "$HERE/$SRC")"
out2="$( cd "$HERE" && dafny verify "$SRC" 2>&1 )"; c2=$?
echo "AA0534C5_MUT|restored|adapterSha256=$S1|unchanged=$([ "$S0" = "$S1" ] && echo YES || echo NO)"
printf '%s\n' "$out2" | tail -1 | sed 's/^/AA0534C5_MUT|restored_verify|/'
