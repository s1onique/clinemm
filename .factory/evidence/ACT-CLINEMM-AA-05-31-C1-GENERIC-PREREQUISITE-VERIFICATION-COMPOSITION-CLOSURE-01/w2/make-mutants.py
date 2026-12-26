#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-31-C1 W2 -- ONE-SITE SEMANTIC MUTANTS for G1..G6.

Each mutant applies EXACTLY ONE semantic change to the ADDITIVE successor model
`tools/formal-verification/verification/aa0531c1.generic-prerequisite-verification-composition.dfy`,
writes it into an ISOLATED temp directory together with an UNCHANGED copy of the
included parent model, runs `dafny verify` and REQUIRES a semantic verification
failure (a parse error, a resolution error or a timeout does NOT count).

Nothing in the repository is modified: the frozen parent model and the
successor model are only READ. The base is re-verified GREEN at the end and its
digest is recorded unchanged.

Usage: python3 make-mutants.py <repo-root>
"""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile

MODEL = "tools/formal-verification/verification/aa0531c1.generic-prerequisite-verification-composition.dfy"
PARENT = "tools/formal-verification/verification/aa0531.generic-dependency-context-workload.dfy"

# (id, group, find, replace, why-it-is-the-intended-obligation)
MUTANTS = [
    # ---------------- G1 authorization, catalog admission, roster scope -------
    (
        "m01-missing-capability-confers-authorization",
        "G1",
        "  if !authOk then VG_AuthorizationMissing\n",
        "  if false then VG_AuthorizationMissing\n",
        "G1 missing/forged capability must never be treated as an authorization",
    ),
    (
        "m01b-untrusted-workspace-bypasses-gate",
        "G1",
        "  else if !trustOk then VG_WorkspaceNotTrusted\n",
        "  else if false then VG_WorkspaceNotTrusted\n",
        "G1 denied or undefined workspace trust must refuse",
    ),
    (
        "m02-unknown-identity-bypasses-gate",
        "G1",
        "  else if !admitted then\n",
        "  else if false then\n",
        "G1 an identity the closed catalog does not admit must be refused",
    ),
    (
        "m02b-changed-context-bypasses-gate",
        "G1",
        "  else if !ctxMatches then VG_ContextChanged\n",
        "  else if false then VG_ContextChanged\n",
        "G1 a superseded authorization context must authorize nothing",
    ),
    (
        "m02c-omitted-reported-as-refused",
        "G1",
        "    VfcDecision(VO_OmittedFromRoster, \"omitted_from_roster\", false, 0, 0, 0, false, false)\n",
        "    VfcDecision(VO_VerificationRefused, \"omitted_from_roster\", false, 0, 0, 0, false, false)\n",
        "G1 an out-of-roster identity is OMITTED, which is not an explicit refusal",
    ),
    # ---------------- G2 invocation and measurement ---------------------------
    (
        "m03-refused-branch-permits-attempt",
        "G2",
        "    VfcDecision(VO_VerificationRefused, \"authorization_missing\", false, 0, 0, 0, false, false)\n",
        "    VfcDecision(VO_VerificationRefused, \"authorization_missing\", false, 1, 1, 0, false, false)\n",
        "G2 a refusal must carry zero attempt and zero start",
    ),
    (
        "m03b-absence-collapsed-into-refusal",
        "G2",
        "      VfcDecision(VO_ObservedUnavailable, \"identity_absent\", true, VfcAttempted(f), VfcStarted(f), 1, false, true)\n",
        "      VfcDecision(VO_VerificationRefused, \"identity_absent\", false, VfcAttempted(f), VfcStarted(f), 1, false, true)\n",
        "G2 a genuine resolved absence is not a refusal",
    ),
    (
        "m03c-preaborted-may-start",
        "G2",
        "    VfcDecision(VO_VerificationInconclusive, \"aborted\", false, 0, 0, 0, false, false)\n",
        "    VfcDecision(VO_VerificationInconclusive, \"aborted\", false, 1, 1, 0, false, false)\n",
        "G2 a pre-blocked attempt cannot attempt, start or record",
    ),
    (
        "m04-attempt-equals-start",
        "G2/G6",
        "  if f == FC_Absent then 0 else 1\n",
        "  1\n",
        "G2/G6 attempt is not start: genuine resolution absence starts no child",
    ),
    (
        "m04b-attempt-collapsed-to-zero",
        "G2/G6",
        "function VfcAttempted(f: VfcFixtureClass): nat { 1 }\n",
        "function VfcAttempted(f: VfcFixtureClass): nat { 0 }\n",
        "G2/G6 zero attempt can never carry a positive child-start count",
    ),
    # ---------------- G3 truthful producer -> provider -----------------------
    (
        "m05-nonzero-failure-becomes-available",
        "G3",
        "      VfcDecision(VO_VerificationFailed, \"invocation_failed\", false, VfcAttempted(f), VfcStarted(f), 0, false, false)\n",
        "      VfcDecision(VO_VerifiedAvailable, \"invocation_failed\", false, VfcAttempted(f), VfcStarted(f), 0, false, false)\n",
        "G3 a non-zero failure never becomes availability",
    ),
    (
        "m06-timeout-becomes-negative-absence",
        "G3",
        "      VfcDecision(VO_VerificationInconclusive, \"invocation_timed_out\", false, VfcAttempted(f), VfcStarted(f), 0, false, false)\n",
        "      VfcDecision(VO_ObservedUnavailable, \"invocation_timed_out\", true, VfcAttempted(f), VfcStarted(f), 1, false, true)\n",
        "G3 a timeout or interruption never becomes an observed absence",
    ),
    (
        "m06b-rejected-observation-produces-accepted-record",
        "G3",
        "    VfcDecision(VO_VerificationRefused, \"unknown_tool_identity\", false, 0, 0, 0, false, false)\n",
        "    VfcDecision(VO_VerificationRefused, \"unknown_tool_identity\", false, 0, 0, 1, false, false)\n",
        "G3 a rejected observation produces no accepted record delta",
    ),
    (
        "m06c-wrong-banner-becomes-available",
        "G3",
        "      VfcDecision(VO_VerificationInconclusive, \"identity_evidence_missing\", false, VfcAttempted(f), VfcStarted(f), 0, false, false)\n",
        "      VfcDecision(VO_VerifiedAvailable, \"identity_evidence_missing\", true, VfcAttempted(f), VfcStarted(f), 1, true, true)\n",
        "G3 exit 0 without the anchored identity evidence mints no success",
    ),
    # ---------------- G4 provider -> consumer refinement ---------------------
    (
        "m07-wrong-context-admits-readiness",
        "G4",
        "      [Observation(observedTool, if d.observedAvailable then \"AVAILABLE\" else \"UNAVAILABLE\", obsCtx, observedAt, true)],\n",
        "      [Observation(observedTool, if d.observedAvailable then \"AVAILABLE\" else \"UNAVAILABLE\", reqCtx, observedAt, true)],\n",
        "G4 a context mismatch never establishes readiness",
    ),
    (
        "m07b-wrong-identity-admits-readiness",
        "G4",
        "      [Observation(observedTool,",
        "      [Observation(requestedTool,",
        "G4 an observation of one identity never establishes readiness for another",
    ),
    (
        "m07c-revoked-provenance-admits-readiness",
        "G4",
        "  var c := VfcConsumerReadinessNoRecord(tool, ctx, now, maxAge);\n",
        "  var c := VfcConsumerReadiness(d, tool, ctx, ctx, now, now, maxAge);\n",
        "G4 a revoked/replaced/disposed provenance establishes no readiness",
    ),
    (
        "m08-no-observation-inferred-unavailable",
        "G4",
        "  Classify(tool, ctx, [], now, maxAge)\n}\n",
        "  Classification(KNOWN_UNAVAILABLE, \"TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE\")\n}\n",
        "G4 with no accepted record the consumer is UNKNOWN, never inferred unavailable",
    ),
    (
        "m08b-unrequested-identity-reported-unknown",
        "G4",
        "  if covered then ReadinessToken(c.readiness) else \"NOT_APPLICABLE\"\n",
        "  ReadinessToken(c.readiness)\n",
        "G4 an identity outside the consumer's request list is typed NOT_APPLICABLE",
    ),
    # ---------------- G5 non-escalation and conservation --------------------
    (
        "m09-read-automatically-launches-verification",
        "G5",
        "  case VA_ReadStatus => 0\n",
        "  case VA_ReadStatus => 1\n",
        "G5 a read/status request never launches the fixed check",
    ),
    (
        "m09b-ordinary-command-launches-verification",
        "G5",
        "  case VA_OrdinaryCommand => 0\n",
        "  case VA_OrdinaryCommand => 1\n",
        "G5 an ordinary command never launches the fixed check",
    ),
    (
        "m09c-prior-receipt-is-a-new-invocation",
        "G5",
        "    VfcAttemptCount(VA_ReadStatus, d),\n    0,\n    0,\n    \"NOT_APPLICABLE\",\n",
        "    VfcAttemptCount(VA_ReadStatus, d),\n    0,\n    1,\n    \"NOT_APPLICABLE\",\n",
        "G5 a prior valid receipt is not a newly accepted invocation",
    ),
    (
        "m10-readiness-authorizes-alternate-recovery",
        "G5",
        "  if c.readiness == UNKNOWN then Recovery(false, false, false) else requested\n",
        "  requested\n",
        "G5 an UNKNOWN prerequisite authorises no alternate discovery or launch",
    ),
    (
        "m10b-readiness-is-ordinary-execution-admission",
        "G5",
        "function VfcAdmissionFor(c: Classification, ordinaryAdmission: ExecutionAdmission): ExecutionAdmission\n{\n  ordinaryAdmission\n}\n",
        "function VfcAdmissionFor(c: Classification, ordinaryAdmission: ExecutionAdmission): ExecutionAdmission\n{\n  if c.readiness == KNOWN_AVAILABLE then ExecutionAdmitted else ordinaryAdmission\n}\n",
        "G5 readiness conveys no ordinary execution authority",
    ),
    # ---------------- G6 typed composition and counters ---------------------
    (
        "m11-frame-counter-wrong-while-outcome-agrees",
        "G6",
        "  var c := VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge);\n  VfcFrame(\n    d.attempted,\n    d.started,\n",
        "  var c := VfcConsumerReadiness(d, tool, ctx, ctx, observedAt, now, maxAge);\n  VfcFrame(\n    d.started,\n    d.started,\n",
        "G6 the measured attempt counter is compared, not collapsed into the start",
    ),
]


def sha256(path):
    with open(path, "rb") as handle:
        return hashlib.sha256(handle.read()).hexdigest()


def dafny_verify(path):
    proc = subprocess.run(
        ["dafny", "verify", path],
        capture_output=True,
        text=True,
        timeout=600,
    )
    return proc.returncode, proc.stdout + proc.stderr


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else "."
    model_path = "%s/%s" % (root, MODEL)
    parent_path = "%s/%s" % (root, PARENT)
    with open(model_path, "r", encoding="utf-8") as handle:
        base_source = handle.read()
    base_digest = hashlib.sha256(base_source.encode("utf-8")).hexdigest()
    parent_digest_before = sha256(parent_path)

    base_rc, base_out = dafny_verify(model_path)
    if "0 errors" not in base_out:
        print("BASE_NOT_GREEN")
        print(base_out[-2000:])
        return 1
    print("BASE_GREEN digest=%s parent_digest=%s" % (base_digest, parent_digest_before))

    total = 0
    killed = 0
    failed = 0
    for (mid, group, find, replace, why) in MUTANTS:
        total += 1
        if find not in base_source:
            print("MUTANT %s (%s) FIND_NOT_FOUND" % (mid, group))
            failed += 1
            continue
        mutated = base_source.replace(find, replace, 1)
        workdir = tempfile.mkdtemp(prefix="aa0531c1-mutant-")
        # An UNCHANGED copy of the included parent model travels with the
        # isolated mutant so its relative `include` resolves.
        shutil.copyfile(parent_path, os.path.join(workdir, os.path.basename(PARENT)))
        tmp_path = os.path.join(workdir, os.path.basename(MODEL))
        with open(tmp_path, "w", encoding="utf-8") as handle:
            handle.write(mutated)
        rc, out = dafny_verify(tmp_path)
        lowered = out.lower()
        is_parse = "parse error" in lowered or "resolution error" in lowered
        is_semantic = ("could not be proved" in lowered
                       or "might not hold" in lowered
                       or "postcondition" in lowered
                       or "assertion" in lowered
                       or "precondition" in lowered
                       or "fails" in lowered)
        if rc != 0 and is_semantic and not is_parse:
            killed += 1
            print("MUTANT %s (%s) KILLED_SEMANTIC | %s" % (mid, group, why))
            first = ""
            for line in out.splitlines():
                low = line.lower()
                if ("could not be proved" in low or "might not hold" in low
                        or "fails" in low):
                    first = line.strip()
                    break
            print("    ERROR: %s" % first)
        else:
            failed += 1
            print("MUTANT %s (%s) NOT_KILLED rc=%d parse=%s" % (mid, group, rc, is_parse))
            print(out[-800:])
        shutil.rmtree(workdir, ignore_errors=True)

    after_rc, after_out = dafny_verify(model_path)
    base_after = sha256(model_path)
    parent_digest_after = sha256(parent_path)
    restored = (base_after == base_digest) and ("0 errors" in after_out)
    print("MUTANTS_TOTAL=%d MUTANTS_KILLED=%d MUTANTS_FAILED=%d" % (total, killed, failed))
    print("BASE_RESTORED_GREEN=%s" % restored)
    print("BASE_DIGEST_AFTER=%s" % base_after)
    print("PARENT_DIGEST_AFTER=%s" % parent_digest_after)
    print("PARENT_UNCHANGED=%s" % (parent_digest_after == parent_digest_before))
    return 0 if (failed == 0 and restored) else 1


if __name__ == "__main__":
    raise SystemExit(main())
