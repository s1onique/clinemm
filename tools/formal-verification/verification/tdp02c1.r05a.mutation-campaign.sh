#!/usr/bin/env bash
# ACT-CLINEMM-RCT-01-C1-C1-C1-C1-R05A-FINAL-EXECUTABLE-QUALIFICATION-01
# W1b — ACTUAL MODEL-SIDE SEMANTIC MUTATION CAMPAIGN.
#
# Each variant is ONE semantic fault applied to an ISOLATED SCRATCH COPY of the
# verified R05-A contract model (the committed production subject is NEVER
# modified). KILLED = `dafny verify` FAILS with a VERIFICATION error (never a
# parser/type error, timeout or crash) AT the mapped intended obligation.
# The paired production mutant for every variant is executed by
# tdp02c1.r05a.production-mutants.ts against the real TS selector/recorder.
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
MODEL="tdp02c1.evolution-timeline-contract.dfy"
DAFNY="${DAFNY_BIN:-dafny}"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/rct01-r05a-mut.XXXXXXXX")"
trap 'rm -rf "$WORK"' EXIT

sha() { shasum -a 256 "$1" | awk '{print $1}'; }

M0="$(sha "$HERE/$MODEL")"
echo "R05A_MODEL_MUT|baseline|modelSha256=$M0"

decl_at() {
  awk -v L="$1" 'NR<=L && /^  (lemma|method|function|predicate) /{
      n=$2; sub(/\(.*/,"",n); last=n } END{ print last }' "$2"
}

TOTAL=0
KILLS=0

run_case() {
  local key="$1" desc="$2" expr="$3" want="$4"
  local dir="$WORK/$key"
  mkdir -p "$dir"
  cp "$HERE/$MODEL" "$dir/$MODEL"
  perl -0pi -e "$expr" "$dir/$MODEL"
  TOTAL=$((TOTAL + 1))
  if cmp -s "$HERE/$MODEL" "$dir/$MODEL"; then
    echo "R05A_MODEL_MUT|$key|mutation=$desc|status=SITE_MISSING|killed=NO|expected=$want"
    return
  fi
  local msha
  msha="$(sha "$dir/$MODEL")"
  local out
  out="$(cd "$dir" && "$DAFNY" verify --function-syntax:3 --quantifier-syntax:3 "$MODEL" 2>&1)"
  local code=$?
  local kind="OTHER"
  case "$out" in
    *"resolution/type errors"*) kind="PARSE_OR_TYPE" ;;
    *"Error:"*) kind="VERIFICATION" ;;
  esac
  local decls=""
  local ln
  for ln in $(printf '%s\n' "$out" | grep -o "$MODEL([0-9]*," | grep -o '[0-9]*' | head -8); do
    decls="$decls,$(decl_at "$ln" "$dir/$MODEL")"
  done
  decls="${decls#,}"
  local diagnostic
  diagnostic="$(printf '%s\n' "$out" | grep -m1 'Error:' | cut -c1-160)"
  local killed="NO"
  if [ "$code" -ne 0 ] && [ "$kind" = "VERIFICATION" ]; then
    case ",$decls," in *",$want,"*) killed="YES" ;; esac
  fi
  if [ "$killed" = "YES" ]; then KILLS=$((KILLS + 1)); fi
  echo "R05A_MODEL_MUT|$key|mutation=$desc|mutantSha256=$msha|exit=$code|kind=$kind|killed=$killed|declarations=$decls|expected=$want|diagnostic=$diagnostic"
}

# ---- M-A1..M-A8 (split variants) ------------------------------------------

# M-A1 — initialization / restored baseline becomes a substantive decomposition.
run_case M-A1 "IsSubstantiveE also accepts initialize/restore_snapshot" \
  's/(predicate IsSubstantiveE\(e: SEvent\) \{\n)    e\.fam == FamProposeBreakdown \|\| e\.fam == FamDecomposeItem \|\| e\.fam == FamAdmitRel\n  \}/$1    e.fam == FamProposeBreakdown || e.fam == FamDecomposeItem || e.fam == FamAdmitRel ||\n    e.fam == FamInit || e.fam == FamRestore\n  }/' \
  InitializeAndRestoreAreNotDecomposition

# M-A2a — accept original / no-decomposition from observedStart == 0 alone.
run_case M-A2a "ClassifyOrigin accepts the original from chain[0].before==0 (no justified prefix)" \
  's/      \(if PrefixThroughOriginal\(obs\) then KnownOriginal else EarliestRetained\)/      (if (if |obs.chain| > 0 then obs.chain[0].before == 0 else false) then KnownOriginal else EarliestRetained)/' \
  KnownOriginalRequiresJustifiedPrefix

# M-A2b — promote a later-only decomposition / earliest retained to known original.
run_case M-A2b "CandidateOrigin ignores the specific-original-kept boolean" \
  's/    case InKnownOriginal => if originalKept then KnownOriginal else OmittedForExport/    case InKnownOriginal => KnownOriginal/' \
  KnownOriginalRequiresSpecificOriginalKept

# M-A3 — collapse the refusal/recovery and committed-terminal anchor classes.
run_case M-A3 "CorrectAnchorClass collapses refusal/recovery into the terminal class" \
  's/    else if IsRefusalRecoveryCls\(e\) then AcRefusalRecovery\n    else if TerminalAuthority\(e\) then AcTerminal/    else if IsRefusalRecoveryCls(e) || TerminalAuthority(e) then AcTerminal/' \
  RefusalRecoveryIsSeparateAnchorClass

# M-A4 — terminal family alone admits noncommit / non-advancing attempts.
run_case M-A4 "TerminalAuthority drops the committed+advancing requirement" \
  's/    IsCommittedE\(e\) && IsTerminalFamilyM\(e\) && AdvE\(e\)/    IsTerminalFamilyM(e)/' \
  TerminalFamilyAloneInsufficient

# M-A5 — stop the walk at the first infeasible anchor.
run_case M-A5 "WalkByAdmissible stops at the first infeasible anchor (prefix stop)" \
  's/        WalkByAdmissible\(admissible, priority\[1\.\.\], chosen\)\n  \}/        chosen\n  }/' \
  WalkByAdmissibleSkipsInfeasible

# M-A6a — exclude required metadata from admissibility (metadata-free fit).
run_case M-A6a "FitsSet drops the required-metadata base overhead" \
  's/    base \+ SumChosen\(weights, chosen\) <= cap\n  \}/    SumChosen(weights, chosen) <= cap\n  }/' \
  RequiredMetadataIsPartOfAdmissibility

# M-A6b — carry stale/duplicate current priority metadata on rebudget.
run_case M-A6b "CurrentPriorityTokens emits a stale applied token next to the current one" \
  's/    if omitted > 0 then \[if anchorKept then PrioApplied else PrioNotRetained\] else \[\]/    if omitted > 0 then [PrioApplied, if anchorKept then PrioApplied else PrioNotRetained] else []/' \
  CurrentPriorityOutcomeUnambiguous

# M-A7a — corrupt the emitted/omitted counts (prior omission dropped).
run_case M-A7a "OmittedCount drops the previously-charged omission" \
  's/    if \|chosen\| <= total && total <= retained then \(retained - total\) \+ \(total - \|chosen\|\) else 0/    if |chosen| <= total then total - |chosen| else 0/' \
  ConservationSound

# M-A7b — partial emission upgraded to complete.
run_case M-A7b "ClassifyEmitted promotes an omitted (partial) emission to Complete" \
  's/    else if e\.observationComplete && e\.omitted == 0 then Complete/    else if e.observationComplete then Complete/' \
  EmittedCoverageSound

# M-A8 — rebudget restores previously omitted (filtered) evidence.
run_case M-A8 "RebudgetSelection drops the previously-emitted restriction" \
  's/    WalkByAdmissible\(admissible, FilterIn\(priority, prev\), \[\]\)/    WalkByAdmissible(admissible, priority, [])/' \
  RebudgetNeverRestores

echo "R05A_MODEL_MUT|summary|total=$TOTAL|kills=$KILLS|modelSha256After=$(sha "$HERE/$MODEL")"

# ---- Restoration: the pristine committed model is byte-identical + GREEN. ----
M1="$(sha "$HERE/$MODEL")"
if [ "$M0" != "$M1" ]; then
  echo "R05A_MODEL_MUT|restore|status=MISMATCH|before=$M0|after=$M1"
  exit 1
fi
base_out="$(cd "$HERE" && "$DAFNY" verify --function-syntax:3 --quantifier-syntax:3 "$MODEL" 2>&1)"
base_code=$?
base_summary="$(printf '%s\n' "$base_out" | grep -o 'Dafny program verifier finished with [0-9]* verified, [0-9]* errors' | head -1)"
echo "R05A_MODEL_MUT|restore|modelSha256=$M1|baselineExit=$base_code|baseline=$base_summary"
if [ "$base_code" -ne 0 ]; then exit 1; fi
if [ "$KILLS" -ne "$TOTAL" ]; then exit 1; fi
exit 0
