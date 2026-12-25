#!/usr/bin/env bash
# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17 -- bounded ACT-owned formal
# qualification: dafny verify AND dafny audit over the full transitive include
# closure of the F5 harness on the committed candidate bytes.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../../../../.." && pwd)"
LOGDIR="$ROOT/docs/acts/ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-17-F5-STATEFUL-EXECUTABLE-CORRESPONDENCE-01/evidence/formal"
export XDG_CACHE_HOME="${XDG_CACHE_HOME:-/tmp/opd17-nix-cache}"

nix develop "path:$ROOT/tools/formal-verification" --command bash -c '
set -uo pipefail
cd "'"$ROOT"'"
LOGDIR="'"$LOGDIR"'"
FILES=(
  opd01c9c1c17.f5.harness.dfy
  opd01c9c1c10.composed-owner-lifecycle.dfy
  opd01c9c1c7.composed-owner-lifecycle.dfy
  opd01c9c1c6.composed-owner-lifecycle.dfy
  opd01c9c1c5.composed-owner-lifecycle.dfy
  opd01c9c1c4.composed-owner-lifecycle.dfy
  opd01c9c1.accepted-owner-lifecycle.dfy
  opd01c3c8.terminal-admission-atomicity.dfy
  opd01c3c3.terminal-application-authority.dfy
)
VF=0; AF=0
for f in "${FILES[@]}"; do
  dafny verify "tools/formal-verification/verification/$f" > "$LOGDIR/verify-$f.log" 2>&1; ve=$?
  dafny audit "tools/formal-verification/verification/$f" > "$LOGDIR/audit-$f.log" 2>&1; ae=$?
  [ "$ve" -ne 0 ] && VF=$((VF+1))
  [ "$ae" -ne 0 ] && AF=$((AF+1))
  echo "$f verify_exit=$ve audit_exit=$ae"
done
echo "VERIFY_FAIL=$VF AUDIT_FAIL=$AF"
'
