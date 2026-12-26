#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32-C4-W02 W4 — one-site semantic mutation campaign.

Each mutant is applied to an ISOLATED TEMP COPY of the additive model; the frozen
model file is never modified. A mutant is KILLED only when `dafny verify` returns a
non-zero VERIFICATION failure (not a parse/type error, not a timeout) and the mapped
intended lemma appears in the solver output.
"""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
EV = (
    ROOT
    + "/.factory/evidence/ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01/W4"
)
MODEL = ROOT + "/tools/formal-verification/verification/aa0532c4.w02-exact-output-retention.dfy"

# (id, intended obligation, expected lemma, old text, new text)
MUTANTS = [
    (
        "M01",
        "F1 admitted read implies write admission",
        "F1_AdmittedReadDoesNotAdmitWrite",
        "      if r.operatorApproval && r.destContained then Allow else Ask",
        "      if r.readAuthority || (r.operatorApproval && r.destContained) then Allow else Ask",
    ),
    (
        "M02",
        "F4 a verified reference substitutes for operator approval",
        "F4_ReadAuthorityAddsNoExportPermission",
        "    else if !operatorApproval || !destContained then Refused",
        "    else if (!operatorApproval && !readbackVerified) || !destContained then Refused",
    ),
    (
        "M03",
        "F2 running/incomplete deemed complete",
        "F2_NonTerminalCannotBeComplete",
        "    (r.complete ==> (r.state.Exited? && !r.dropped)) &&",
        "    (r.complete ==> !r.dropped) &&",
    ),
    (
        "M04",
        "F2 a dropped (response-truncated) record may claim completeness",
        "F2_DroppedCannotBeComplete",
        "    (r.complete ==> (r.state.Exited? && !r.dropped)) &&",
        "    (r.complete ==> r.state.Exited?) &&",
    ),
    (
        "M05",
        "F3 retained-complete called exact without byte equality",
        "F3_ExactnessImpliesEqualBytes",
        "    r.payload == emitted &&\n    r.totalBytes == |emitted|",
        "    |r.payload| == |emitted| &&\n    r.totalBytes == |emitted|",
    ),
    (
        "M06",
        "F3 a truncated prefix is treated as exact",
        "F3_TruncatedPrefixIsNotExact",
        "    r.complete &&\n    !r.dropped &&\n    r.state.Exited? &&",
        "    r.complete &&\n    true &&\n    r.state.Exited? &&",
    ),
    (
        "M07",
        "F3 decoded-only text accepted as raw bytes",
        "F3_LossyDecodeCollides",
        "    if (x as int) < 0x80 then x as int else 0xFFFD",
        "    x as int",
    ),
    (
        "M08",
        "F3 a digest/count alone substitutes for the bytes",
        "F3_DigestAloneCannotSubstitute",
        "    if |b| == 0 then [] else [b[0]]",
        "    b",
    ),
    (
        "M09",
        "F4 readback mismatch accepted as exact materialization",
        "F4_ExactMaterializationRequiresConjunction",
        "    else if !readbackVerified then PartialResidual\n    else ExactMaterialization",
        "    else ExactMaterialization",
    ),
    (
        "M10",
        "F4 missing operator approval still exports",
        "F4_ReadAuthorityAddsNoExportPermission",
        "    else if !operatorApproval || !destContained then Refused",
        "    else if !destContained then Refused",
    ),
    (
        "M11",
        "F5 one scope called the complete snapshot",
        "F5_OneScopeIsNotEveryScope",
        "    observed == wanted",
        "    true",
    ),
    (
        "M12",
        "F6 an observation triggers a launch",
        "F6_ObservationCannotCreateExecution",
        "  function GrantsExecution(k: ObservationKind): bool { k == Launch }",
        "  function GrantsExecution(k: ObservationKind): bool { true }",
    ),
    (
        "M13",
        "F5 content identity grants revert authority",
        "F5_ContentIdentityGrantsNoRevert",
        "  function CanRevert(a: Authority): bool { a.revertAuthority }",
        "  function CanRevert(a: Authority): bool { true }",
    ),
    (
        "M14",
        "F1 refusal permits a mutation",
        "F1_RefusalHasZeroStartsAndEffects",
        "    if d != Allow then Effect(0, 0) else Effect(1, if r.isWrite then 1 else 0)",
        "    if d != Allow then Effect(0, 1) else Effect(1, if r.isWrite then 1 else 0)",
    ),
    (
        "M15",
        "F1 post-write residual is erased",
        "F1_PostWriteFailureMayLeaveResidual",
        "    if alreadyBegan then WritePresent else WriteAbsent",
        "    WriteAbsent",
    ),
    (
        "M16",
        "F3 empty complete record not valid (bound mis-stated)",
        "EmptyCompleteRecordIsValid",
        "    r.totalBytes == |emitted|\n  }",
        "    r.totalBytes > |emitted|\n  }",
    ),
    (
        "M17",
        "F6 verification regenerates missing bytes",
        "F6_VerificationCannotRegenerateMissingBytes",
        "    requires r.dropped\n    ensures !ExactRetained(r, emitted)\n  {\n  }\n\n  // ------------------------------------------------------- non-vacuity witnesses",
        "    requires !r.dropped\n    ensures !ExactRetained(r, emitted)\n  {\n  }\n\n  // ------------------------------------------------------- non-vacuity witnesses",
    ),
]


def sha256(path: str) -> str:
    with open(path, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()


def run_verify(path: str):
    proc = subprocess.run(["dafny", "verify", path], capture_output=True, text=True, timeout=600)
    return proc.returncode, (proc.stdout or "") + (proc.stderr or "")


def lemma_decls(source: str):
    """Return [(line_no, name)] for every lemma declaration, in order."""
    decls = []
    for i, line in enumerate(source.splitlines(), start=1):
        stripped = line.strip()
        if stripped.startswith("lemma "):
            name = stripped[len("lemma ") :].split("(")[0].split(" ")[0].strip()
            decls.append((i, name))
    return decls


def failed_lemmas(output: str, decls, filename: str):
    """Map `<file>(<line>,<col>): Error` occurrences to the enclosing lemma name."""
    import re

    pattern = re.compile(re.escape(filename) + r"\((\d+),(\d+)\): Error")
    names = []
    for m in pattern.finditer(output):
        line_no = int(m.group(1))
        enclosing = None
        for decl_line, decl_name in decls:
            if decl_line <= line_no:
                enclosing = decl_name
            else:
                break
        if enclosing is not None:
            names.append(enclosing)
    return names


def main() -> int:
    baseline_sha = sha256(MODEL)
    with open(MODEL, "r", encoding="utf-8") as fh:
        source = fh.read()

    rows = []
    killed = 0
    for mid, obligation, lemma, old, new in MUTANTS:
        if source.count(old) != 1:
            rows.append(f"{mid}|NOT_APPLICABLE|count={source.count(old)}|obligation={obligation}")
            continue
        tmp = tempfile.mkdtemp(prefix=f"aa0532c4-mut-{mid}-")
        try:
            mutated = source.replace(old, new)
            target = os.path.join(tmp, "aa0532c4.w02-mutated.dfy")
            with open(target, "w", encoding="utf-8") as fh:
                fh.write(mutated)
            code, out = run_verify(target)
            names = failed_lemmas(out, lemma_decls(mutated), os.path.basename(target))
            hit = lemma in names
            semantic = code == 4
            is_kill = semantic and hit
            if is_kill:
                killed += 1
            mapped = ",".join(sorted(set(names))) or "NONE"
            rows.append(
                f"{mid}|{'KILLED' if is_kill else 'SURVIVED'}|exit={code}|semantic={semantic}"
                f"|lemma={lemma}|lemmaInOutput={hit}|mapped={mapped}|obligation={obligation}"
            )
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    restore_sha = sha256(MODEL)
    code, out = run_verify(MODEL)
    restored = (restore_sha == baseline_sha) and code == 0

    out_path = os.path.join(EV, "mutation-rows.txt")
    with open(out_path, "w", encoding="utf-8") as fh:
        fh.write(f"BASELINE_SHA256={baseline_sha}\n")
        fh.write(f"MODEL={os.path.relpath(MODEL, ROOT)}\n")
        for row in rows:
            fh.write(row + "\n")
        fh.write(f"SUMMARY|mutants={len(MUTANTS)}|killed={killed}|baselineRestored={restored}\n")
        fh.write(f"RESTORE_SHA256={restore_sha}\n")
    print(open(out_path, encoding="utf-8").read())
    return 0 if (killed == len(MUTANTS) and restored) else 1


if __name__ == "__main__":
    sys.exit(main())
