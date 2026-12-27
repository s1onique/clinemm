#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32-C4-C2 W3 — one-site semantic mutation campaign.

Each arm applies EXACTLY ONE replacement to a byte copy of the residual model inside an
isolated temporary directory, runs `dafny verify` on that copy, and records the raw exit
plus the failing lemma. A semantic kill requires a syntactically valid copy and a GENUINE
designated verification failure; parse errors, crashes, timeouts and tooling failures do
NOT count. The baseline model bytes are never modified and are re-verified GREEN at the end.
"""
import hashlib
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

REPO = pathlib.Path("/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm")
ACT = "ACT-CLINEMM-AA-05-32-C4-C2-W02-MANAGER-WITNESS-INTEGRITY-AND-APPROVAL-CORRESPONDENCE-CLOSURE-01"
MODEL = REPO / "tools/formal-verification/verification/aa0532c4c2.w02-residual-composition.dfy"
ROWS = REPO / ".factory/evidence" / ACT / "W3/mutation-rows.txt"

# id, theorem family, designated lemma, single exact replacement (old, new)
ARMS = [
    ("K01", "F1", "F1_AbsentProvenanceIsNotBackfilled",
     "    case ProvAbsent => Absent", "    case ProvAbsent => Present(constant)"),
    ("K02", "F1", "F1_ForeignWithPresentReceiptIsRefused",
     "else if !SameOwner(ReceiptOwnerOf(w, job), invoking) then ObsRefusedForeign",
     "else if false then ObsRefusedForeign"),
    ("K03", "F1", "F1_AbsentReceiptIsNotFound",
     "else if !HasReceipt(w, job) then ObsNotFound",
     "else if !HasReceipt(w, job) then ObsRefusedForeign"),
    ("K04", "F2", "F2_EvictedReceiptClaimsNoRetainedOutput",
     '    ObservedPayload("", "", false)', "    ObservedPayload(evictedStdout, evictedStderr, true)"),
    ("K05", "F2", "F2_PreEvictionContentIsObservable",
     "function RetainedStdout(r: JobRecord): string { r.stdout }",
     'function RetainedStdout(r: JobRecord): string { "" }'),
    ("K06", "F3", "F3_StatusNeverDispatchesOrStarts",
     "case ObsEvictedReceipt => ObsEffect(0, 0, true, false)",
     "case ObsEvictedReceipt => ObsEffect(1, 0, true, false)"),
    ("K07", "F3", "F3_StatusNeverFabricatesPayload",
     "case ObsEvictedReceipt => ObsEffect(0, 0, true, false)",
     "case ObsEvictedReceipt => ObsEffect(0, 0, true, true)"),
    ("K08", "F4", "F4_PendingCannotDispatch",
     "    case _ => false", "    case RespPending(q) => q == request\n    case _ => false"),
    ("K09", "F4", "F4_DeniedCannotDispatch",
     "    case _ => false", "    case RespDenied(q) => true\n    case _ => false"),
    ("K10", "F4", "F4_ForeignApprovalCannotAuthorize",
     "case RespApproved(r) => r == request && !alreadyConsumed",
     "case RespApproved(r) => !alreadyConsumed"),
    ("K11", "F4", "F4_ConsumedApprovalCannotDispatchAgain",
     "case RespApproved(r) => r == request && !alreadyConsumed",
     "case RespApproved(r) => r == request"),
    ("K12", "F4", "F4_MatchedApprovalRequiresReceivingPrerequisites",
     "if MayDispatch(request, resp, alreadyConsumed) && receivingPrerequisites then",
     "if MayDispatch(request, resp, alreadyConsumed) then"),
    ("K13", "F5", "F5_PreLaunchRefusalCreatesNothing",
     "    case LRefused => Effect(0, 0)", "    case LRefused => Effect(0, 1)"),
    ("K14", "F5", "F5_ClaimRequiresIndependentByteEquality",
     "    e.producedBytes == e.observedBytes &&", "    true &&"),
    ("K15", "F5", "F5_ClaimRequiresSameInvocationJoin",
     "    e.sameInvocationJoin &&", "    true &&"),
    ("K16", "F6", "F6_ReadAuthorityGrantsNoWriteOrRevert",
     "Authority(true, false, false, false)", "Authority(true, true, true, false)"),
    ("K17", "F5", "F5_PostStartFailureMayLeaveResidual",
     "    case LFailedAfterStart => 1", "    case LFailedAfterStart => 0"),
]


def lemma_spans(text):
    starts = [(m.start(), m.group(1), text[: m.start()].count("\n") + 1)
              for m in re.finditer(r"^\s*lemma\s+(\w+)", text, re.M)]
    spans = {}
    for i, (_pos, name, line) in enumerate(starts):
        end = starts[i + 1][2] - 1 if i + 1 < len(starts) else text.count("\n") + 1
        spans[name] = (line, end)
    return spans


def failing_lemmas(output, spans):
    hit = set()
    for m in re.finditer(r"\.dfy\((\d+),\d+\): Error", output):
        line = int(m.group(1))
        for name, (a, b) in spans.items():
            if a <= line <= b:
                hit.add(name)
    return sorted(hit)


def run_verify(path):
    proc = subprocess.run(["dafny", "verify", str(path)], capture_output=True, text=True)
    return proc.returncode, proc.stdout + proc.stderr


def main():
    baseline = MODEL.read_bytes()
    digest = hashlib.sha256(baseline).hexdigest()
    text = baseline.decode("utf-8")
    spans = lemma_spans(text)
    lines = [
        f"# baseline_model={MODEL.relative_to(REPO)}",
        f"# baseline_sha256={digest}",
        "# dafny_version=" + subprocess.run(["dafny", "--version"], capture_output=True, text=True).stdout.strip(),
    ]
    base_rc, base_out = run_verify(MODEL)
    lines.append(f"BASELINE verify_exit={base_rc} zero_errors={'0 errors' in base_out}")
    if base_rc != 0:
        ROWS.write_text("\n".join(lines) + "\n", encoding="utf-8")
        print("\n".join(lines))
        return 1
    killed = 0
    for arm, family, lemma, old, new in ARMS:
        count = text.count(old)
        if count != 1:
            lines.append(f"{arm} family={family} designated_lemma={lemma} status=NOT_ONE_SITE occurrences={count}")
            print(f"{arm}: occurrences={count} -> NOT_ONE_SITE")
            continue
        tmpdir = pathlib.Path(tempfile.mkdtemp(prefix=f"aa0532c4c2-{arm}-"))
        try:
            mutant_path = tmpdir / MODEL.name
            mutant_path.write_text(text.replace(old, new, 1), encoding="utf-8")
            rc, out = run_verify(mutant_path)
            hit = failing_lemmas(out, spans)
            parse_error = ("parse error" in out.lower()) or (rc == 2)
            designated = lemma in hit
            genuine = (rc != 0) and (not parse_error) and designated
            status = "KILLED" if genuine else "SURVIVED"
            if genuine:
                killed += 1
            lines.append(
                f"{arm} family={family} designated_lemma={lemma} site_occurrences=1 "
                f"verify_exit={rc} parse_error={parse_error} failing_lemmas={','.join(hit) or 'none'} "
                f"designated_failed={designated} status={status}")
            print(f"{arm} {status} rc={rc} hit={hit}")
        finally:
            shutil.rmtree(tmpdir, ignore_errors=True)
    after = MODEL.read_bytes()
    restored = hashlib.sha256(after).hexdigest() == digest
    final_rc, final_out = run_verify(MODEL)
    lines.append(
        f"RESTORED bytes_identical={restored} verify_exit={final_rc} zero_errors={'0 errors' in final_out}")
    lines.append(f"TOTAL arms={len(ARMS)} killed={killed} survivors={len(ARMS) - killed}")
    ROWS.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines[-2:]))
    return 0 if (killed == len(ARMS) and restored and final_rc == 0) else 1


if __name__ == "__main__":
    sys.exit(main())
