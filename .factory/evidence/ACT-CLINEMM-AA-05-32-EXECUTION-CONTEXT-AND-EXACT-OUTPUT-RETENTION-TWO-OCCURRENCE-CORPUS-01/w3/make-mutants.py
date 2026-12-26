#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32 W3 -- ONE-SITE SEMANTIC MUTANTS.

Each mutant replaces ONE load-bearing relation in an ISOLATED temp copy of the
model, then runs `dafny verify`. A mutant is KILLED only when dafny reports a
SEMANTIC verification error (not a parse/resolution/timeout/crash). The base
model digest is checked before and after and a fresh green verify is required.
"""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile

MODEL = "tools/formal-verification/verification/aa0532.execution-context-and-exact-output-retention.dfy"

MUTANTS = [
    ("prefix_collision",
     "predicate KeysAgree(a: AppendResult) {\n  KeysOf(a.appended) !! KeysOf(a.predecessor) &&\n  |KeysOf(a.predecessor)| == |a.predecessor| &&\n  |KeysOf(a.appended)| == |a.appended|\n}",
     "predicate KeysAgree(a: AppendResult) {\n  true\n}"),
    ("lookup_as_readiness",
     "function ReadinessFromLookup(l: ToolLookup): Readiness { R_Unknown }",
     "function ReadinessFromLookup(l: ToolLookup): Readiness { R_Available }"),
    ("label_only_context_equality",
     "predicate ContextMatches(a: Context, b: Context) {\n  a.environment == b.environment && a.packageIdentity == b.packageIdentity &&\n  a.configurationRevision == b.configurationRevision && a.owner == b.owner\n}",
     "predicate ContextMatches(a: Context, b: Context) {\n  a.environment == b.environment\n}"),
    ("stale_observation_accepted",
     "predicate AdmitsObservation(o: Obs, current: Context, now: int) {\n  ContextMatches(o.context, current) && IsFresh(o, now)\n}",
     "predicate AdmitsObservation(o: Obs, current: Context, now: int) {\n  ContextMatches(o.context, current)\n}"),
    ("attempts_as_starts",
     "function AttemptStarts(k: AttemptKind): nat { if IsStart(k) then 1 else 0 }",
     "function AttemptStarts(k: AttemptKind): nat { 1 }"),
    ("readiness_as_admission",
     "function ReadinessGrantsAdmission(r: Readiness): bool { false }",
     "function ReadinessGrantsAdmission(r: Readiness): bool { r == R_Available }"),
    ("truncation_as_complete",
     "predicate ExactArtifactClaim(r: Retained) {\n  r.completeness == C_Complete && !r.decodedOnly && r.ownershipOk && r.hasRawBytes\n}",
     "predicate ExactArtifactClaim(r: Retained) {\n  !r.decodedOnly && r.ownershipOk && r.hasRawBytes\n}"),
    ("count_only_as_content",
     "predicate ExactArtifactClaim(r: Retained) {\n  r.completeness == C_Complete && !r.decodedOnly && r.ownershipOk && r.hasRawBytes\n}",
     "predicate ExactArtifactClaim(r: Retained) {\n  r.completeness == C_Complete && !r.decodedOnly && r.ownershipOk\n}"),
    ("reference_as_write_grant",
     "predicate AdmitsWrite(r: Rights) { r.write }",
     "predicate AdmitsWrite(r: Rights) { r.write || r.reference }"),
    ("refusal_as_mutation",
     "function ApplyWrite(preMutations: nat, admitted: bool): nat {\n  if admitted then preMutations + 1 else preMutations\n}",
     "function ApplyWrite(preMutations: nat, admitted: bool): nat {\n  preMutations + 1\n}"),
    ("snapshot_scope_confusion",
     "predicate CompleteSnapshot(s: Snapshot) {\n  s.unstaged && s.staged && s.untracked\n}",
     "predicate CompleteSnapshot(s: Snapshot) {\n  s.unstaged\n}"),
]


def run_verify(path):
    res = subprocess.run(["dafny", "verify", path], capture_output=True, text=True)
    return res.returncode, res.stdout + res.stderr


def main():
    base = open(MODEL, encoding="utf-8").read()
    base_digest = hashlib.sha256(base.encode("utf-8")).hexdigest()
    tmp = tempfile.mkdtemp(prefix="aa0532-mut-")
    killed = 0
    failed = 0
    for name, old, new in MUTANTS:
        if old not in base:
            print("MUTANT %s: PATTERN_NOT_FOUND -> FAILED" % name)
            failed += 1
            continue
        mutated = base.replace(old, new, 1)
        path = os.path.join(tmp, "%s.dfy" % name)
        open(path, "w", encoding="utf-8").write(mutated)
        code, out = run_verify(path)
        semantic = (code != 0) and ("Error:" in out) and ("verified" in out)
        parse = "parse" in out.lower() or "resolution" in out.lower()
        if semantic and not parse:
            killed += 1
            print("MUTANT %s: KILLED_SEMANTIC (exit=%d)" % (name, code))
        else:
            failed += 1
            print("MUTANT %s: FAILED (exit=%d) %s" % (name, code, out[:400]))
    shutil.rmtree(tmp, ignore_errors=True)
    code, out = run_verify(MODEL)
    restored = (code == 0)
    after_digest = hashlib.sha256(open(MODEL, encoding="utf-8").read().encode("utf-8")).hexdigest()
    print("MUTANTS_TOTAL=%d MUTANTS_KILLED=%d MUTANTS_FAILED=%d" % (len(MUTANTS), killed, failed))
    print("BASE_RESTORED_GREEN=%s BASE_DIGEST_UNCHANGED=%s" % (restored, after_digest == base_digest))
    print("BASE_SHA256=%s" % base_digest)
    return 0 if (failed == 0 and restored and after_digest == base_digest) else 1


if __name__ == "__main__":
    raise SystemExit(main())
