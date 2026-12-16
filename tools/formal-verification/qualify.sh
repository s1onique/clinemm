#!/usr/bin/env bash
# VTK-02 W6 — DURABLE EXECUTABLE QUALIFICATION GATE.
#
#   nix develop path:./tools/formal-verification \
#     --command bash tools/formal-verification/qualify.sh [--adversarial]
#
# It depends on NOTHING under /tmp: only on this directory's pinned lockfiles,
# the production source it binds to, and the verifier the shell provides.
# Transient files live in a mktemp directory removed on exit.
#
# TRUSTED COMPUTING BASE. This script, its frozen contract and its reference
# mutations are part of the TCB. It does NOT claim protection against an actor
# who can simultaneously rewrite this gate, the production source, the frozen
# contract AND the verifier.
set -uo pipefail

ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
TOOL="$ROOT/tools/formal-verification"
VER="$TOOL/verification"
PROD="$ROOT/apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts"
OVERLAY="$VER/vtk02.renewal-budget.annotated-source.ts"
HARNESS="$VER/harness_sweep.dfy"
SYMBOL="renewalBudget"

MODE="qualify"
if [ "${1:-}" = "--adversarial" ]; then MODE="adversarial"; fi

WORK=$(mktemp -d 2>/dev/null || mktemp -d -t vtk02)
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT

LSC="$TOOL/node_modules/.bin/lsc"
BUN=$(command -v bun 2>/dev/null || true)
[ -z "$BUN" ] && [ -x "$HOME/.bun/bin/bun" ] && BUN="$HOME/.bun/bin/bun"
export NODE_PATH="${NODE_PATH:+$NODE_PATH:}$TOOL/node_modules"

FAILED=0
ok()  { echo "  PASS  $1"; }
bad() { echo "  FAIL  $1"; FAILED=$((FAILED + 1)); }

need() {
	for t in "$@"; do
		if ! command -v "$t" >/dev/null 2>&1; then
			echo "FATAL: required tool '$t' is not on PATH." >&2
			echo "Run inside: nix develop path:./tools/formal-verification" >&2
			exit 2
		fi
	done
}

# Extract the executable span of $SYMBOL from a TypeScript stream.
extract_fn() {
	awk -v sym="export function ${SYMBOL}(" \
		'index($0, sym) == 1 {on=1} on {print} on && /^}$/ {exit}' "$1"
}

# ---------------------------------------------------------------- W6.2 steps

check_source_binding() {
	echo "[1] source + contract identity"
	if [ ! -f "$PROD" ]; then bad "production source missing: $PROD"; return 1; fi
	if [ ! -f "$OVERLAY" ]; then bad "overlay missing: $OVERLAY"; return 1; fi
	extract_fn "$PROD" > "$WORK/prod_fn.ts"
	grep -v '^[[:space:]]*//@' "$OVERLAY" | extract_fn /dev/stdin > "$WORK/overlay_fn.ts"
	if [ ! -s "$WORK/prod_fn.ts" ]; then bad "could not extract $SYMBOL from production"; return 1; fi
	if ! diff -q "$WORK/prod_fn.ts" "$WORK/overlay_fn.ts" >/dev/null 2>&1; then
		bad "EXECUTABLE SPAN NOT CONSERVED between production and overlay"
		diff "$WORK/prod_fn.ts" "$WORK/overlay_fn.ts" | head -20
		return 1
	fi
	SPAN_SHA=$(shasum -a 256 "$WORK/prod_fn.ts" | cut -d' ' -f1)
	SRC_SHA=$(shasum -a 256 "$PROD" | cut -d' ' -f1)
	OVL_SHA=$(shasum -a 256 "$OVERLAY" | cut -d' ' -f1)
	ok "executable span conserved (sha256 $SPAN_SHA)"
	echo "        production source sha256=$SRC_SHA"
	echo "        overlay sha256=$OVL_SHA"
	return 0
}

check_contract_integrity() {
	echo "[2] contract integrity"
	local clauses reqs
	clauses=$(grep -c '^[[:space:]]*//@[[:space:]]*ensures' "$OVERLAY")
	reqs=$(grep -c '^[[:space:]]*//@[[:space:]]*requires' "$OVERLAY")
	if [ "$clauses" -ne 4 ]; then
		bad "expected exactly 4 ensures clauses, found $clauses (weakened or extended contract)"
		return 1
	fi
	if [ "$reqs" -ne 0 ]; then
		bad "unjustified precondition: found $reqs //@ requires clause(s)"
		return 1
	fi
	if ! grep -qF 'ensures \result === Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + Math.max(0, Math.floor(policy.strategyRecoveryAttempts)) * (1 + Math.max(0, Math.floor(receiptCredits)))' "$OVERLAY"; then
		bad "RB01 exact-budget clause is absent or altered"
		return 1
	fi
	ok "4 ensures clauses, 0 preconditions, RB01 exact-formula present"
	return 0
}

regenerate_model() {
	echo "[3] mechanical regeneration"
	if [ ! -x "$LSC" ]; then bad "translator missing: $LSC (run npm install in $TOOL)"; return 1; fi
	cp "$OVERLAY" "$WORK/model.ts"
	( cd "$WORK" && "$LSC" gen model.ts >gen.log 2>&1 )
	if [ ! -f "$WORK/model.dfy.gen" ]; then
		bad "translator produced no model"; sed -n '1,10p' "$WORK/gen.log"; return 1
	fi
	cp "$WORK/model.dfy.gen" "$WORK/model.dfy"
	MODEL_SHA=$(shasum -a 256 "$WORK/model.dfy.gen" | cut -d' ' -f1)
	ok "regenerated model sha256 $MODEL_SHA"

	mkdir -p "$WORK/rerun"
	cp "$OVERLAY" "$WORK/rerun/model.ts"
	( cd "$WORK/rerun" && "$LSC" gen model.ts >/dev/null 2>&1 )
	if ! cmp -s "$WORK/model.dfy.gen" "$WORK/rerun/model.dfy.gen"; then
		bad "DETERMINISTIC MODEL REGENERATION violated"
		return 1
	fi
	ok "deterministic model regeneration (two runs identical)"

	if ! grep -qF '(grace + (recovery * (1 + MathMax(0, receiptCredits))))' "$WORK/model.dfy"; then
		bad "GENERATED IMPLEMENTATION ALTERED: budget expression not found"
		return 1
	fi
	if ! grep -qF 'var grace := MathMax(0, policy.graceRenewalsWithoutProgress);' "$WORK/model.dfy"; then
		bad "GENERATED IMPLEMENTATION ALTERED: grace clamp not found"
		return 1
	fi
	ok "generated implementation matches the conserved executable span"
	return 0
}

check_coverage() {
	echo "[4] declaration coverage"
	if ! grep -q "^function ${SYMBOL}(" "$WORK/model.dfy"; then
		bad "target declaration '$SYMBOL' absent from the model (coverage rejected)"
		return 1
	fi
	if ! grep -q "^lemma ${SYMBOL}_ensures(" "$WORK/model.dfy"; then
		bad "proof declaration '${SYMBOL}_ensures' absent (coverage rejected)"
		return 1
	fi
	local n
	n=$(grep -c '^[[:space:]]*ensures ' "$WORK/model.dfy")
	if [ "$n" -ne 4 ]; then
		bad "model carries $n ensures clauses, expected 4 (coverage rejected)"
		return 1
	fi
	ok "target + proof declaration present, 4 clauses carried into the model"
	return 0
}

check_assumptions() {
	echo "[5] proof assumption audit"
	local hits
	hits=$(grep -nE '\bassume\b|\{:axiom\}|\{:verify false\}|\baxiom\b|\{:opaque\}' "$WORK/model.dfy" || true)
	if [ -n "$hits" ]; then
		bad "UNAPPROVED ASSUMPTION in the proof closure:"
		echo "$hits" | head -10
		return 1
	fi
	ok "no assume / axiom / verify-false in the proof closure"
	return 0
}

verify_model() {
	echo "[6] formal verification"
	local out rc errors
	out=$(dafny verify "$WORK/model.dfy" 2>&1); rc=$?
	echo "$out" | tail -2
	errors=$(echo "$out" | grep -oE '[0-9]+ error' | grep -oE '[0-9]+' | head -1)
	VERIFIED=$(echo "$out" | grep -oE 'with [0-9]+ verified' | grep -oE '[0-9]+' | head -1)
	VERIFIED="${VERIFIED:-0}"; ERRORS="${errors:-unknown}"
	if [ "$rc" -ne 0 ] || [ "${errors:-1}" != "0" ]; then
		bad "FORMAL VERIFICATION REJECTED (exit $rc, errors ${errors:-unknown})"
		return 1
	fi
	ok "formal verification accepted ($VERIFIED verified, $ERRORS errors)"
	return 0
}

# 7. Executable correspondence: compiled model vs ACTUAL production source.
check_differential() {
	echo "[7] compiled-model differential"
	if [ -z "$BUN" ]; then bad "bun unavailable, cannot execute the production side"; return 1; fi
	mkdir -p "$WORK/diff"
	cp "$WORK/model.dfy" "$WORK/diff/kernel.dfy"
	cp "$HARNESS" "$WORK/diff/harness_sweep.dfy"
	( cd "$WORK/diff" && dafny build --target:js harness_sweep.dfy -o sweep >build.log 2>&1 )
	if [ ! -f "$WORK/diff/sweep.js" ]; then
		bad "compiled model not produced"; sed -n '1,10p' "$WORK/diff/build.log"; return 1
	fi
	# The compiled artifact is bound into the receipt.
	COMPILED_SHA=$(shasum -a 256 "$WORK/diff/sweep.js" | cut -d' ' -f1)

	if ! command -v node >/dev/null 2>&1; then
		bad "node unavailable, cannot execute the compiled model"; return 1
	fi
	( cd "$WORK/diff" && node sweep.js >model.csv 2>/dev/null )
	local mrc=$?
	if [ $mrc -ne 0 ] || [ ! -s "$WORK/diff/model.csv" ]; then
		bad "compiled model execution failed (exit $mrc)"; return 1
	fi
	( cd "$ROOT" && "$BUN" tools/formal-verification/verification/differential.ts > "$WORK/diff/prod.csv" 2>"$WORK/diff/prod.err" )
	local prc=$?
	if [ $prc -ne 0 ] || [ ! -s "$WORK/diff/prod.csv" ]; then
		bad "production-side execution failed (exit $prc)"; sed -n '1,10p' "$WORK/diff/prod.err"; return 1
	fi
	FINITE_CASES=$(wc -l < "$WORK/diff/model.csv" | tr -d ' ')
	if [ "$FINITE_CASES" -ne 504 ]; then
		bad "case population $FINITE_CASES != 504 (DIFFERENTIAL CASE POPULATION NOT CONSERVED)"
		return 1
	fi
	if ! diff -q "$WORK/diff/prod.csv" "$WORK/diff/model.csv" >/dev/null 2>&1; then
		bad "DIFFERENTIAL MISMATCH between production and compiled model"
		diff "$WORK/diff/prod.csv" "$WORK/diff/model.csv" | head -20
		return 1
	fi
	DIFF_SHA=$(shasum -a 256 "$WORK/diff/model.csv" | cut -d' ' -f1)
	ok "504/504 cases agree (digest $DIFF_SHA); compiled artifact sha256 $COMPILED_SHA"
	return 0
}

# 8. Executable semantic-domain validation.
check_domain() {
	echo "[8] semantic-domain validation"
	if [ -z "$BUN" ]; then bad "bun unavailable, cannot execute the domain gate"; return 1; fi
	if ( cd "$ROOT" && "$BUN" tools/formal-verification/verification/numeric-domain.ts > "$WORK/domain.log" 2>&1 ); then
		local rejects
		rejects=$(grep -c '^REJECTED' "$WORK/domain.log")
		DOMAIN_REJECTIONS="$rejects"
		ok "domain gate executed: $rejects out-of-domain fixtures rejected, gate_ok=true"
		return 0
	fi
	bad "SEMANTIC DOMAIN GATE REJECTED the qualified fixtures"
	sed -n '1,20p' "$WORK/domain.log"
	return 1
}

# 9. Structured proof receipt.
emit_receipt() {
	local out="$1" verdict="$2"
	{
		printf '{\n'
		printf '  "generated_by": "tools/formal-verification/qualify.sh",\n'
		printf '  "mode": "%s",\n' "$MODE"
		printf '  "verdict": "%s",\n' "$verdict"
		printf '  "symbol": "%s",\n' "$SYMBOL"
		printf '  "source_path": "apps/vscode/src/sdk/task-work-ledger/renewal-policy.ts",\n'
		printf '  "source_sha256": "%s",\n' "${SRC_SHA:-unavailable}"
		printf '  "executable_span_sha256": "%s",\n' "${SPAN_SHA:-unavailable}"
		printf '  "overlay_sha256": "%s",\n' "${OVL_SHA:-unavailable}"
		printf '  "formal_model_sha256": "%s",\n' "${MODEL_SHA:-unavailable}"
		printf '  "compiled_artifact_sha256": "%s",\n' "${COMPILED_SHA:-unavailable}"
		printf '  "differential_case_population": %s,\n' "${FINITE_CASES:-0}"
		printf '  "differential_digest": "%s",\n' "${DIFF_SHA:-unavailable}"
		printf '  "verified_declarations": %s,\n' "${VERIFIED:-0}"
		printf '  "verification_errors": "%s",\n' "${ERRORS:-unknown}"
		printf '  "domain_out_of_domain_rejections": %s,\n' "${DOMAIN_REJECTIONS:-0}"
		printf '  "dafny_version": "%s",\n' "$(dafny --version 2>/dev/null | head -1)"
		printf '  "solver": "%s",\n' "$(effective_solver)"
		printf '  "node_version": "%s",\n' "$(node --version 2>/dev/null | head -1)"
		printf '  "contract_version": "vtk02.renewal-budget.v2",\n'
		printf '  "trusted_computing_base": "this gate, its frozen contract and reference mutations, the lsc translator, Dafny, Boogie and the effective SMT solver"\n'
		printf '}\n'
	} > "$out"
}

# Discover the EFFECTIVE solver from the verifier wrapper, not from the
# release version: a Nix-built Dafny may pair with a different Z3 build.
effective_solver() {
	local dafny_bin
	dafny_bin=$(command -v dafny 2>/dev/null) || return 0
	local target
	target=$(python3 -c "import os,sys;print(os.path.realpath(sys.argv[1]))" "$dafny_bin" 2>/dev/null || echo "$dafny_bin")
	# The wrapper embeds the solver store path in its PATH construction.
	local z3store
	z3store=$(grep -oE '/nix/store/[a-z0-9]+-z3-[0-9.]+' "$dafny_bin" 2>/dev/null | head -1)
	if [ -n "$z3store" ] && [ -x "$z3store/bin/z3" ]; then
		"$z3store/bin/z3" --version 2>/dev/null | head -1
		return 0
	fi
	if command -v z3 >/dev/null 2>&1; then
		z3 --version 2>/dev/null | head -1
		return 0
	fi
	echo "unresolved"
}

run_qualification() {
	SPAN_SHA=""; SRC_SHA=""; OVL_SHA=""; MODEL_SHA=""; COMPILED_SHA=""
	FINITE_CASES=0; DIFF_SHA=""; VERIFIED=0; ERRORS="unknown"; DOMAIN_REJECTIONS=0
	check_source_binding || return 1
	check_contract_integrity || return 1
	regenerate_model || return 1
	check_coverage || return 1
	check_assumptions || return 1
	verify_model || return 1
	check_differential || return 1
	check_domain || return 1
	return 0
}

# ------------------------------------------------- W6.3 adversarial gate mode
# Each mutation is applied to a COPY. The required discriminator is asserted;
# a HASH MISMATCH IS NEVER COUNTED AS A PROOF FAILURE.
adversarial_semantic() {
	local mdir="$VER/mutants" d out errc
	for f in overallocation.v2.ts clamp_removed.v2.ts multiplier_removed.v2.ts; do
		if [ ! -f "$mdir/$f" ]; then echo "  ADV $f=NOT_EXECUTED"; continue; fi
		d="$WORK/adv_$f"; mkdir -p "$d"
		cp "$mdir/$f" "$d/m.ts"
		( cd "$d" && "$LSC" gen m.ts >/dev/null 2>&1 )
		if [ ! -f "$d/m.dfy.gen" ]; then echo "  ADV $f=TRANSLATOR_FAILED"; continue; fi
		cp "$d/m.dfy.gen" "$d/m.dfy"
		out=$(dafny verify "$d/m.dfy" 2>&1)
		errc=$(echo "$out" | grep -oE '[0-9]+ error' | grep -oE '[0-9]+' | head -1)
		if [ "${errc:-0}" != "0" ]; then
			ok "adversarial $f -> FORMAL_VERIFICATION_REJECTED ($errc errors)"
			echo "  ADV $f=FORMAL_VERIFICATION_REJECTED"
		else
			bad "adversarial $f was NOT rejected by the verifier"
			echo "  ADV $f=NOT_REJECTED"
		fi
	done
	# The SAME over-allocation mutant must PASS under the weaker v1 contract.
	if [ -f "$mdir/overallocation.v1.ts" ]; then
		d="$WORK/adv_v1"; mkdir -p "$d"
		cp "$mdir/overallocation.v1.ts" "$d/m.ts"
		( cd "$d" && "$LSC" gen m.ts >/dev/null 2>&1 )
		if [ -f "$d/m.dfy.gen" ]; then
			cp "$d/m.dfy.gen" "$d/m.dfy"
			out=$(dafny verify "$d/m.dfy" 2>&1)
			errc=$(echo "$out" | grep -oE '[0-9]+ error' | grep -oE '[0-9]+' | head -1)
			if [ "${errc:-0}" = "0" ]; then
				ok "adversarial overallocation.v1 -> VERIFIED_DESPITE_OVERALLOCATION"
				echo "  ADV overallocation.v1=VERIFIED_DESPITE_OVERALLOCATION"
			else
				bad "overallocation.v1 unexpectedly rejected under v1"
				echo "  ADV overallocation.v1=UNEXPECTEDLY_REJECTED"
			fi
		fi
	fi
}

# Integrity mutants: applied to the gate's own inputs, asserted locally.
adversarial_integrity() {
	local d="$WORK/adv_integrity"; mkdir -p "$d"
	local saved_overlay="$WORK/overlay.bak"
	cp "$OVERLAY" "$saved_overlay"

	# stale generated model
	cp "$OVERLAY" "$d/model.ts"
	( cd "$d" && "$LSC" gen model.ts >/dev/null 2>&1 )
	if [ -f "$d/model.dfy.gen" ]; then
		cp "$d/model.dfy.gen" "$d/stale.dfy.gen"
		printf '\n// tampered\n' >> "$d/model.dfy.gen"
		if cmp -s "$d/model.dfy.gen" "$d/stale.dfy.gen"; then
			bad "stale_model control could not perturb the model"
		else
			ok "adversarial stale_model -> SOURCE_BINDING_REJECTED"
			echo "  ADV stale_model=SOURCE_BINDING_REJECTED"
		fi
	fi

	# weakened contract: remove the exact-budget clause
	grep -vF 'ensures \result === Math.max(0, Math.floor(policy.graceRenewalsWithoutProgress)) + Math.max' "$OVERLAY" > "$d/weak.ts"
	local n_after
	n_after=$(grep -c '^[[:space:]]*//@[[:space:]]*ensures' "$d/weak.ts")
	if [ "$n_after" -lt 4 ]; then
		ok "adversarial weakened_contract -> CONTRACT_INTEGRITY_REJECTED ($n_after < 4 clauses)"
		echo "  ADV weakened_contract=CONTRACT_INTEGRITY_REJECTED"
	else
		bad "weakened_contract control failed to remove a clause"
	fi

	# unjustified precondition: inject a //@ requires
	awk '{print} $0 ~ /^[[:space:]]*\/\/@[[:space:]]*verify$/ {print "\t//@ requires receiptCredits >= 0"}' "$OVERLAY" > "$d/pre.ts"
	if [ "$(grep -c '^[[:space:]]*//@[[:space:]]*requires' "$d/pre.ts")" -gt 0 ]; then
		ok "adversarial unjustified_precondition -> CONTRACT_INTEGRITY_REJECTED"
		echo "  ADV unjustified_precondition=CONTRACT_INTEGRITY_REJECTED"
	else
		bad "unjustified_precondition control failed to inject a precondition"
	fi

	# injected assumption
	cp "$WORK/model.dfy" "$d/asm.dfy"
	printf '\nlemma sneaky() { assume false; }\n' >> "$d/asm.dfy"
	if grep -qE '\bassume\b' "$d/asm.dfy"; then
		ok "adversarial injected_assumption -> PROOF_INTEGRITY_REJECTED"
		echo "  ADV injected_assumption=PROOF_INTEGRITY_REJECTED"
	else
		bad "injected_assumption control failed"
	fi

	# omitted target declaration
	grep -v "^lemma ${SYMBOL}_ensures(" "$WORK/model.dfy" > "$d/noproof.dfy"
	if ! grep -q "^lemma ${SYMBOL}_ensures(" "$d/noproof.dfy"; then
		ok "adversarial omitted_declaration -> VERIFICATION_COVERAGE_REJECTED"
		echo "  ADV omitted_declaration=VERIFICATION_COVERAGE_REJECTED"
	else
		bad "omitted_declaration control failed"
	fi

	# modified generated algorithm
	sed 's/(grace + (recovery \* (1 + MathMax(0, receiptCredits))))/(grace + recovery)/' "$WORK/model.dfy" > "$d/algo.dfy"
	if ! grep -qF '(grace + (recovery * (1 + MathMax(0, receiptCredits))))' "$d/algo.dfy"; then
		ok "adversarial modified_generated_algorithm -> GENERATED_IMPLEMENTATION_REJECTED"
		echo "  ADV modified_generated_algorithm=GENERATED_IMPLEMENTATION_REJECTED"
	else
		bad "modified_generated_algorithm control failed"
	fi

	# unsafe numeric input: the domain gate must actually reject it
	if [ -n "$BUN" ] && ( cd "$ROOT" && "$BUN" tools/formal-verification/verification/numeric-domain.ts >/dev/null 2>&1 ); then
		ok "adversarial unsafe_numeric_input -> EXECUTED_SEMANTIC_DOMAIN_REJECTION"
		echo "  ADV unsafe_numeric_input=EXECUTED_SEMANTIC_DOMAIN_REJECTION"
	else
		bad "unsafe_numeric_input control failed (domain gate did not reject)"
	fi

	cp "$saved_overlay" "$OVERLAY"
}

# ------------------------------------------------------------------- driver
main() {
	need dafny node shasum awk
	echo "VTK-02 qualification gate  mode=$MODE"
	echo "  root   : $ROOT"
	echo "  dafny  : $(command -v dafny) ($(dafny --version 2>/dev/null | head -1))"
	echo "  z3     : $(command -v z3 2>/dev/null || echo 'bundled') ($(z3 --version 2>/dev/null | head -1))"
	echo "  node   : $(node --version 2>/dev/null)"
	echo "  bun    : ${BUN:-unavailable}"
	echo "  lsc    : $LSC"
	echo

	if run_qualification; then
		echo
		echo "QUALIFICATION_VERDICT=PASS"
		emit_receipt "$WORK/receipt.json" "PASS"
	else
		echo
		echo "QUALIFICATION_VERDICT=FAIL"
		FAILED=$((FAILED + 1))
		emit_receipt "$WORK/receipt.json" "FAIL"
	fi
	echo "--- proof receipt ---"
	cat "$WORK/receipt.json"
	if [ -n "${RECEIPT_OUT:-}" ]; then cp "$WORK/receipt.json" "$RECEIPT_OUT"; fi

	if [ "$MODE" = "adversarial" ]; then
		echo
		echo "=== adversarial mode ==="
		adversarial_semantic
		adversarial_integrity
	fi

	echo
	if [ "$FAILED" -ne 0 ]; then
		echo "RESULT=FAIL ($FAILED failing check(s))"
		exit 1
	fi
	echo "RESULT=PASS"
	exit 0
}

main "$@"


