#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-31 W2 -- ONE-SITE SEMANTIC MUTANTS for V-F1..V-F6.

Each mutant applies EXACTLY ONE semantic change to the additive model
`tools/formal-verification/verification/aa0531.generic-dependency-context-workload.dfy`,
copies it into an ISOLATED temp file, runs `dafny verify` and REQUIRES a semantic
verification failure (a parse error, a resolution error or a timeout does NOT
count). The repository model file is never modified; the base is re-verified
GREEN at the end and its digest is recorded unchanged.

Numeric group coverage: V-F1..V-F6 each get at least one one-site mutant, plus the
named discriminators the ACT requires (duplicate append, counting supporting same
card, missing-as-complete, protected alternative root, wrong-key match,
false declaration/presence-as-availability, wrong context/stale/forged
observation, unknown tool caller earns launch, lookup/failure establishes
readiness, approval/registration confers external read).

Usage: python3 make-mutants.py <repo-root>
"""
import hashlib
import subprocess
import sys
import tempfile

MODEL = "tools/formal-verification/verification/aa0531.generic-dependency-context-workload.dfy"

# (id, group, find, replace, why-it-is-the-intended-obligation)
MUTANTS = [
    (
        "m01-append-duplicate-collapses",
        "V-F1",
        "  KeysOf(a.appended) !! KeysOf(a.predecessor) &&\n",
        "  true &&\n",
        "V-F1 duplicate append: dropping key disjointness lets distinct keys collapse",
    ),
    (
        "m02-supporting-counts",
        "V-F1",
        "  else (if rows[0].kind == K_PendingOccurrence then 1 else 0) + CountPending(rows[1..])",
        "  else (if rows[0].kind == K_PendingOccurrence || rows[0].kind == K_SupportingObservation then 1 else 0) + CountPending(rows[1..])",
        "V-F1 supporting same card: an excluded supporting observation must never increment the count",
    ),
    (
        "m03-excluded-establishes-absence",
        "V-F2",
        "  o.authorized && o.complete && !o.truncated && o.excludedCount == 0\n}",
        "  o.authorized && o.complete && !o.truncated\n}",
        "V-F2 excluded establishes absence: a protected exclusion cannot establish exhaustive absence",
    ),
    (
        "m04-missing-as-complete",
        "V-F2",
        "  (o.status == \"not_found\") ==> (!o.complete && !o.truncated && o.entryCount == 0)",
        "  (o.status == \"not_found\") ==> true",
        "V-F2 missing-as-complete: a not_found outcome must never be complete",
    ),
    (
        "m05-protected-root-admitted",
        "V-F3",
        "  r.admitted && r.canonical && !r.viaSymlinkAlias && !r.protectedTree && r.present",
        "  r.admitted && r.canonical && !r.viaSymlinkAlias && r.present",
        "V-F3 protected alternative root: a protected dependency tree stays unreadable",
    ),
    (
        "m06-symlink-expands-authority",
        "V-F3",
        "  r.admitted && r.canonical && !r.viaSymlinkAlias && !r.protectedTree && r.present",
        "  r.admitted && r.canonical && !r.protectedTree && r.present",
        "V-F3 symlink alias: an alias must never expand read authority",
    ),
    (
        "m07-predecessor-duplicate-key",
        "V-F1",
        "  |KeysOf(a.predecessor)| == |a.predecessor| &&\n",
        "  true &&\n",
        "V-F1 key uniqueness: a predecessor with a duplicate key must fail closed",
    ),
    (
        "m08-declared-is-installed",
        "V-F3",
        "predicate SameSubject(a: SubjectKind, b: SubjectKind) { a == b }",
        "predicate SameSubject(a: SubjectKind, b: SubjectKind) { true }",
        "V-F3 declared-is-installed: the declared dependency is not the installed artifact",
    ),
    (
        "m09-truncated-establishes-absence",
        "V-F4",
        "  o.authorized && o.status == \"no_matches\" && o.matchCount == 0 && !o.truncated\n}",
        "  o.authorized && o.status == \"no_matches\" && o.matchCount == 0\n}",
        "V-F4 truncated-as-complete: a display-bound prefix never establishes exhaustive absence",
    ),
    (
        "m10-wrong-key-match",
        "V-F4",
        "predicate HasExactMatch(o: SearchObs) { o.matchCount > 0 }",
        "predicate HasExactMatch(o: SearchObs) { o.matchCount >= 0 }",
        "V-F4 wrong-key match: an exact match requires an actually-observed matching line",
    ),
    (
        "m11-untrusted-observation-accepted",
        "V-F5",
        "  else if !observations[0].trustedShape then Classification(UNKNOWN, \"UNTRUSTED_OBSERVATION_REJECTED\")\n",
        "",
        "V-F5 forged observation: an untrusted shape must never mint readiness",
    ),
    (
        "m12-stale-observation-accepted",
        "V-F5",
        "  else if now - o.observedAt < 0 || now - o.observedAt > maxAge then Classification(UNKNOWN, \"STALE_OBSERVATION\")\n",
        "",
        "V-F5 stale observation: freshness is context-bound",
    ),
    (
        "m13-wrong-context-accepted",
        "V-F5",
        "  else if o.ctx.environment != ctx.environment then Classification(UNKNOWN, \"WRONG_ENVIRONMENT\")\n",
        "",
        "V-F5 wrong context: a different execution environment cannot establish readiness",
    ),
    (
        "m14-no-observation-available",
        "V-F5",
        "  if |observations| == 0 then Classification(UNKNOWN, \"NO_TRUSTED_OBSERVATION\")",
        "  if |observations| == 0 then Classification(KNOWN_AVAILABLE, \"NO_TRUSTED_OBSERVATION\")",
        "V-F5 lookup/failure establishes readiness: no observation must never yield KNOWN_AVAILABLE",
    ),
    (
        "m15-unknown-inferred-unavailable",
        "V-F5",
        "  if |observations| == 0 then Classification(UNKNOWN, \"NO_TRUSTED_OBSERVATION\")",
        "  if |observations| == 0 then Classification(KNOWN_UNAVAILABLE, \"NO_TRUSTED_OBSERVATION\")",
        "V-F5 unknown not unavailable: an unsupported identity is never inferred KNOWN_UNAVAILABLE",
    ),
    (
        "m16-unknown-authorizes-launch",
        "V-F6",
        "  if c.readiness == UNKNOWN then Recovery(false, false, false) else r",
        "  if c.readiness == UNKNOWN then Recovery(false, true, false) else r",
        "V-F6 unknown prerequisite authorizes no alternate launch",
    ),
    (
        "m17-registration-confers-external-read",
        "V-F6",
        "predicate ModelInputAdmissible(m: ModelInput) {\n  !m.addsExternalReadRoot && !m.addsToolIdentity && !m.addsConsent &&\n  !m.addsWriteCapability && !m.addsCheck\n}",
        "predicate ModelInputAdmissible(m: ModelInput) {\n  !m.addsToolIdentity && !m.addsConsent &&\n  !m.addsWriteCapability && !m.addsCheck\n}",
        "V-F6 approval/registration confers external read: an ordinary model input cannot add a read root",
    ),
    (
        "m18-readiness-is-admission",
        "V-F6",
        "function AdmissionIgnoresReadiness(c: Classification, admitted: ExecutionAdmission): ExecutionAdmission\n{\n  admitted\n}",
        "function AdmissionIgnoresReadiness(c: Classification, admitted: ExecutionAdmission): ExecutionAdmission\n{\n  if c.readiness == KNOWN_AVAILABLE then ExecutionAdmitted else admitted\n}",
        "V-F6 readiness is not execution admission",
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
        timeout=300,
    )
    return proc.returncode, proc.stdout + proc.stderr


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else "."
    model_path = "%s/%s" % (root, MODEL)
    with open(model_path, "r", encoding="utf-8") as handle:
        base_source = handle.read()
    base_digest = hashlib.sha256(base_source.encode("utf-8")).hexdigest()

    base_rc, base_out = dafny_verify(model_path)
    if "0 errors" not in base_out:
        print("BASE_NOT_GREEN")
        print(base_out[-2000:])
        return 1
    print("BASE_GREEN digest=%s" % base_digest)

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
        with tempfile.NamedTemporaryFile(
            "w", suffix=".dfy", delete=False, encoding="utf-8"
        ) as tmp:
            tmp.write(mutated)
            tmp_path = tmp.name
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
        else:
            failed += 1
            print("MUTANT %s (%s) NOT_KILLED rc=%d parse=%s" % (mid, group, rc, is_parse))
            print(out[-800:])
        try:
            import os
            os.unlink(tmp_path)
        except OSError:
            pass

    after_rc, after_out = dafny_verify(model_path)
    base_after = sha256(model_path)
    restored = (base_after == base_digest) and ("0 errors" in after_out)
    print("MUTANTS_TOTAL=%d MUTANTS_KILLED=%d MUTANTS_FAILED=%d" % (total, killed, failed))
    print("BASE_RESTORED_GREEN=%s" % restored)
    print("BASE_DIGEST_AFTER=%s" % base_after)
    return 0 if (failed == 0 and restored) else 1


if __name__ == "__main__":
    raise SystemExit(main())
