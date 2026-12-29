#!/usr/bin/env python3
"""ACT-CLINEMM-ALM-01-C1 W5 formal-qualification receipt producer.

Retains fresh child output for:
  - dafny verify  (contract + harness)
  - dafny audit   (contract + harness)
  - dafny run --target:py (compiled harness typed keyed rows)
  - 12 predeclared semantic mutants on ACT-owned copies, restored byte-identically
  - post-restore verify + audit
It never edits the tracked contract/harness files.
"""
import hashlib
import json
import pathlib
import re
import shutil
import subprocess

W5 = pathlib.Path(__file__).resolve().parent
ROOT = W5.parents[3]
CONTRACT = ROOT / "tools/formal-verification/verification/alm01c1.learn-admission.dfy"
HARNESS = ROOT / "tools/formal-verification/verification/alm01c1.correspondence-harness.dfy"
MUTDIR = W5 / "mutants"


def sha256_bytes(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def run(cmd):
    p = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def write(name: str, text: str):
    (W5 / name).write_text(text)


def lemma_at_line(src: str, line: int):
    lines = src.splitlines()
    for i in range(min(line, len(lines)) - 1, -1, -1):
        m = re.match(r"\s*lemma\s+(\w+)", lines[i])
        if m:
            return m.group(1)
    return None


def failing_lemmas(out: str, src: str):
    names = []
    for m in re.finditer(r"\.dfy\((\d+),\d+\): Error", out):
        n = lemma_at_line(src, int(m.group(1)))
        if n and n not in names:
            names.append(n)
    return names


# Predeclared semantic mutants M01..M12 (intended obligation + exact edit).
MUTANTS = [
    {
        "id": "M01",
        "obligation": "O2/O3: no admission without explicit current operator consent",
        "expected": ["NoAdmissionWithoutConsent"],
        "edits": [(
            "    f.consentCurrent && f.envelopeBound && f.envelopeMatches && f.exactSubject\n",
            "    f.envelopeBound && f.envelopeMatches && f.exactSubject\n",
        )],
    },
    {
        "id": "M02",
        "obligation": "O3: owner/generation/ABA check conserved through receiving",
        "expected": ["StaleBindingNeverStarts"],
        "edits": [(
            "    r.recorded &&\n    r.generation == r.admittedGeneration &&\n    r.backendAvailable &&\n",
            "    r.recorded &&\n    r.backendAvailable &&\n",
        )],
    },
    {
        "id": "M03",
        "obligation": "O3: capability identity (envelope conformance) replaced by label",
        "expected": ["NoAdmissionWithoutMatchingEnvelope"],
        "edits": [(
            "    f.consentCurrent && f.envelopeBound && f.envelopeMatches && f.exactSubject\n",
            "    f.consentCurrent && f.envelopeBound && f.exactSubject\n",
        )],
    },
    {
        "id": "M04",
        "obligation": "O1: an independently established refusal is never admitted",
        "expected": ["ProtectionsDominate"],
        "edits": [(
            "      if f.refusal == NoClass then NoIntervention\n"
            "      else if f.refusal == NonAvoidable then Protected\n",
            "      if f.refusal == NoClass then NoIntervention\n",
        )],
    },
    {
        "id": "M05",
        "obligation": "O1: hard floor / DENY protections dominate (no promotion)",
        "expected": ["OrdinaryPathConserved", "ShadowsNeverRewritten", "ProtectionsDominate"],
        "edits": [
            (
                "    if f.shadowKind == Deny then Protected\n",
                "    if f.shadowKind == Deny then NoIntervention\n",
            ),
            (
                "    else if f.source == HardFloorRisk then Protected\n",
                "    else if f.source == HardFloorRisk then "
                "(if Environment(f) && Binding(f) && EvidenceReady(f) then LearnAdmitted else NoIntervention)\n",
            ),
        ],
    },
    {
        "id": "M06",
        "obligation": "O1: the classifier shadow verdict is never rewritten",
        "expected": ["OrdinaryPathConserved"],
        "edits": [(
            "    else if f.shadowKind == Allow then OrdinaryAllow\n",
            "    else if f.shadowKind == Allow then "
            "(if Environment(f) && Binding(f) && EvidenceReady(f) then LearnAdmitted else OrdinaryAllow)\n",
        )],
    },
    {
        "id": "M07",
        "obligation": "O4: Learn start implies prepared containment",
        "expected": ["LearnStartImpliesContainment", "PrepareFailedNeverStarts"],
        "edits": [(
            "    r.backendAvailable &&\n    r.prepared\n  }\n",
            "    r.backendAvailable\n  }\n",
        )],
    },
    {
        "id": "M08",
        "obligation": "O4: unavailable backend implies no Learn start (no fallback)",
        "expected": ["BackendUnavailableNeverStarts"],
        "edits": [(
            "    r.generation == r.admittedGeneration &&\n    r.backendAvailable &&\n    r.prepared\n",
            "    r.generation == r.admittedGeneration &&\n    r.prepared\n",
        )],
    },
    {
        "id": "M09",
        "obligation": "O4: receiver exact subject/recorded identity conserved",
        "expected": ["LearnStartImpliesContainment", "StaleBindingNeverStarts"],
        "edits": [(
            "    r.subjectExact &&\n    r.recorded &&\n    r.generation == r.admittedGeneration &&\n",
            "    r.generation == r.admittedGeneration &&\n",
        )],
    },
    {
        "id": "M10",
        "obligation": "O5: no suppression without reserved evidence",
        "expected": ["NoSuppressionWithoutReservedRecord"],
        "edits": [(
            "  predicate EvidenceReady(f: Facts) {\n    f.occurrenceReserved\n  }\n",
            "  predicate EvidenceReady(f: Facts) {\n    true\n  }\n",
        )],
    },
    {
        "id": "M11",
        "obligation": "O5: at-most-once start per occurrence",
        "expected": ["AtMostOncePerOccurrence", "DuplicateStartRefused"],
        "edits": [(
            "    if ms[occ] == 0 then ms + multiset{occ} else ms\n",
            "    ms + multiset{occ}\n",
        )],
    },
    {
        "id": "M12",
        "obligation": "O6: unavailable is not a measured zero; completion cut idempotent",
        "expected": ["UnknownAvailabilityNotMeasuredZero", "CompletionCutIdempotent"],
        "edits": [
            (
                "    if r.dumpAvailable then Present(r.recorded) else Absent\n",
                "    if r.dumpAvailable then Present(r.recorded) else Present(0)\n",
            ),
            (
                "    if s.cutCount == 0 then CutState(1, s.report) else s\n",
                "    CutState(s.cutCount + 1, s.report)\n",
            ),
        ],
    },
]


def main():
    dafny = shutil.which("dafny")
    _, ver = run([dafny, "--version"])
    contract_bytes = CONTRACT.read_bytes()
    harness_bytes = HARNESS.read_bytes()
    base_sha = sha256_bytes(contract_bytes)
    src = contract_bytes.decode("utf-8")

    rc_v, out_v = run([dafny, "verify", str(CONTRACT), str(HARNESS)])
    write("verify.txt", f"$ dafny verify {CONTRACT.relative_to(ROOT)} {HARNESS.relative_to(ROOT)}\n"
                       f"exit={rc_v}\n{out_v}")
    rc_a, out_a = run([dafny, "audit", str(CONTRACT), str(HARNESS)])
    write("audit.txt", f"$ dafny audit {CONTRACT.relative_to(ROOT)} {HARNESS.relative_to(ROOT)}\n"
                      f"exit={rc_a}\n{out_a}")

    rc_r, out_r = run([dafny, "run", "--target:py", str(HARNESS)])
    write("harness-run.txt", f"$ dafny run --target:py {HARNESS.relative_to(ROOT)}\n"
                             f"exit={rc_r}\n{out_r}")
    rows = [ln for ln in out_r.splitlines() if ln.startswith(("ALM01C1_ROW|", "ALM01C1_RECV_ROW|", "ALM01C1_EVID_ROW|"))]
    write("harness-rows.jsonl", "\n".join(rows) + "\n")

    MUTDIR.mkdir(exist_ok=True)
    receipts = []
    for m in MUTANTS:
        text = src
        for old, new in m["edits"]:
            if text.count(old) != 1:
                raise SystemExit(f"{m['id']}: edit site count {text.count(old)} for {old!r}")
            text = text.replace(old, new)
        mp = MUTDIR / f"{m['id']}.dfy"
        mp.write_text(text)
        mrc, mout = run([dafny, "verify", str(mp)])
        write(f"mutants/{m['id']}.out.txt", f"$ dafny verify mutants/{m['id']}.dfy\nexit={mrc}\n{mout}")
        killed = failing_lemmas(mout, text)
        intended = [k for k in m["expected"] if k in killed]
        mp.write_text(src)  # byte-identical restore of the ACT-owned copy
        sha_now = sha256_bytes(CONTRACT.read_bytes())
        receipts.append({
            "id": m["id"],
            "obligation": m["obligation"],
            "edits": [list(e) for e in m["edits"]],
            "verify_exit": mrc,
            "killed_lemmas": killed,
            "expected": m["expected"],
            "killed_at_intended": len(intended) == len(m["expected"]),
            "mutant_copy_sha256_restored": sha256_bytes(mp.read_bytes()),
            "source_sha256_after": sha_now,
        })
        assert sha_now == base_sha, "tracked source changed"

    rc_pv, out_pv = run([dafny, "verify", str(CONTRACT), str(HARNESS)])
    write("post-restore-verify.txt", f"exit={rc_pv}\n{out_pv}")
    rc_pa, out_pa = run([dafny, "audit", str(CONTRACT), str(HARNESS)])
    write("post-restore-audit.txt", f"exit={rc_pa}\n{out_pa}")

    receipt = {
        "act": "ACT-CLINEMM-ALM-01-C1",
        "item": "c1-formal",
        "dafny_executable": dafny,
        "dafny_version": ver.strip(),
        "contract": str(CONTRACT.relative_to(ROOT)),
        "contract_sha256": base_sha,
        "harness": str(HARNESS.relative_to(ROOT)),
        "harness_sha256": sha256_bytes(harness_bytes),
        "verify": {"exit": rc_v, "summary": out_v.strip().splitlines()[-1] if out_v.strip() else ""},
        "audit": {"exit": rc_a, "summary": out_a.strip().splitlines()[0] if out_a.strip() else ""},
        "harness_run": {"exit": rc_r, "rows": len(rows)},
        "mutants": receipts,
        "mutants_all_killed_at_intended": all(r["killed_at_intended"] for r in receipts),
        "mutants_all_restored": all(
            r["mutant_copy_sha256_restored"] == base_sha and r["source_sha256_after"] == base_sha
            for r in receipts),
        "post_restore_verify": {"exit": rc_pv,
                                "summary": out_pv.strip().splitlines()[-1] if out_pv.strip() else ""},
        "post_restore_audit": {"exit": rc_pa,
                               "summary": out_pa.strip().splitlines()[0] if out_pa.strip() else ""},
    }
    write("formal-receipt.json", json.dumps(receipt, indent=2) + "\n")
    print(json.dumps({k: receipt[k] for k in (
        "verify", "audit", "harness_run", "mutants_all_killed_at_intended",
        "mutants_all_restored", "post_restore_verify", "post_restore_audit")}, indent=2))
    for r in receipts:
        print(r["id"], "killed=", r["killed_lemmas"], "intended=", r["killed_at_intended"])


if __name__ == "__main__":
    main()
