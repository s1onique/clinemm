#!/usr/bin/env python3
"""C3 W3 follow-up: corrected M04/M06 anchor + faithful M09 fault.
Same discipline: unique target, byte-exact backup, baseline GREEN, mutate,
run designated case, byte-exact restore, re-verify sha.
"""
import hashlib
import json
import os
import subprocess
import sys

ROOT = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review"
BUN = os.path.expanduser("~/.bun/bin/bun")
VSC = os.path.join(ROOT, "apps", "vscode")
EVID = os.path.join(
    ROOT,
    ".factory/evidence/ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C3-EXECUTABLE-QUALIFICATION-CLOSURE-01/w3",
)
os.makedirs(EVID, exist_ok=True)
CFS = "apps/vscode/src/shared/storage/ClineFileStorage.ts"
SM = "apps/vscode/src/core/storage/StateManager.ts"
TEPA = "apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts"
C1 = "act-clinemm-private-tmp-r0-persistent-authority01-c1.durable-revocation.test.ts"
C3 = "act-clinemm-private-tmp-r0-persistent-authority01-c3.executable-qualification.test.ts"


def sha(p):
    with open(p, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


MUTANTS = [
    (
        "M04",
        CFS,
        [
            (
                "\t\t} catch (error) {\n"
                "\t\t\tLogger.error(`[${this.name}] failed to write to ${this.fsPath}:`, error)\n"
                '\t\t\tthrow new DurablePublicationError(',
                "\t\t} catch (error) {\n"
                "\t\t\tLogger.error(`[${this.name}] failed to write to ${this.fsPath}:`, error)\n"
                "\t\t\tvoid new DurablePublicationError(",
            )
        ],
        C1,
        "E05",
        "E05 both directions, publication reached; F04 (swallow publish failure)",
    ),
    (
        "M06",
        SM,
        [
            (
                "\tprivate reconcileGlobalStateAfterFailedPublication(attemptedKeys: Set<GlobalStateAndSettingsKey>): void {\n"
                "\t\tconst authoritative = this.storage.globalStateBackingStore.readAuthoritativeDocument()",
                "\tprivate reconcileGlobalStateAfterFailedPublication(attemptedKeys: Set<GlobalStateAndSettingsKey>): void {\n"
                "\t\t// MUTATED: retain the failed intent (cache + pending) for a later replay\n"
                "\t\tif (true) {\n"
                "\t\t\treturn\n"
                "\t\t}\n"
                "\t\tconst authoritative = this.storage.globalStateBackingStore.readAuthoritativeDocument()",
            )
        ],
        C3,
        "E06 failed ENABLE",
        "E06/E04 replay; F04/F03",
    ),
    (
        "M09",
        TEPA,
        [("\treturn rawValue === true\n}", "\treturn rawValue === true || rawValue === false\n}")],
        C3,
        "E04",
        "E11/F05 ignore durable false on the next occurrence",
    ),
]


def run_case(testfile, grep):
    rel = "src/sdk/__tests__/" + testfile
    cmd = [BUN, "x", "vitest", "run", rel]
    if grep:
        cmd += ["-t", grep]
    proc = subprocess.run(cmd, cwd=VSC, capture_output=True, text=True, timeout=900)
    return proc.returncode, (proc.stdout + "\n" + proc.stderr)[-4000:]


results = []
for (mid, relfile, edits, testfile, grep, disc) in MUTANTS:
    path = os.path.join(ROOT, relfile)
    original = open(path, "rb").read()
    osha = hashlib.sha256(original).hexdigest()
    text = original.decode("utf-8")
    occ = [text.count(o) for (o, _) in edits]
    rec = {"id": mid, "file": relfile, "discriminator": disc,
           "designated": f"{testfile} -t {grep}", "originalSha256": osha,
           "occurrences": occ}
    if any(c != 1 for c in occ):
        rec["outcome"] = "REFUSED_TARGET_NOT_UNIQUE"
        results.append(rec)
        print(json.dumps(rec))
        continue
    bexit, _ = run_case(testfile, grep)
    rec["baselineExit"] = bexit
    mutated = text
    for (o, n) in edits:
        mutated = mutated.replace(o, n, 1)
    try:
        with open(path, "w", encoding="utf-8") as f:
            f.write(mutated)
        rec["mutatedSha256"] = sha(path)
        mexit, out = run_case(testfile, grep)
        rec["mutantExit"] = mexit
        rec["outputTail"] = out
        rec["outcome"] = "KILLED" if mexit != 0 else "SURVIVED"
    finally:
        with open(path, "wb") as f:
            f.write(original)
        rec["restoredSha256"] = sha(path)
        rec["restoredExact"] = rec["restoredSha256"] == osha
    results.append(rec)
    print(json.dumps({k: v for k, v in rec.items() if k != "outputTail"}))
    sys.stdout.flush()

with open(os.path.join(EVID, "mutant-campaign-followup.json"), "w") as f:
    json.dump(results, f, indent=2, default=str)
print("WROTE followup")
