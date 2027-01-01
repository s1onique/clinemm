#!/usr/bin/env python3
"""ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C3 W3 mutant driver.

Per frozen mutant: byte-exact backup -> assert unique target -> mutate ->
run ONLY the designated semantic case -> restore byte-exact -> verify sha.
Never stages, never commits, never leaves a mutation in the active tree.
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
TEPA = "apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts"
SM = "apps/vscode/src/core/storage/StateManager.ts"
CLI = "apps/vscode/src/core/controller/state/updateSettingsCli.ts"
C1 = "act-clinemm-private-tmp-r0-persistent-authority01-c1.durable-revocation.test.ts"
C3 = "act-clinemm-private-tmp-r0-persistent-authority01-c3.executable-qualification.test.ts"
TEPA_T = "src/shared/storage/__tests__/temporaryExternalPathAuthorities.test.ts"
SEAM = "temporary-external-path-authority01.c2-production-seam.test.ts"


def sha(p):
    with open(p, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


M03_INJ = (
    '\t\t\tif (!Object.prototype.hasOwnProperty.call(entries, "clinemmAlwaysAllowPrivateTmpR0")) {\n'
    '\t\t\t\tconst cachedFlag = (this.data as Record<string, unknown>)["clinemmAlwaysAllowPrivateTmpR0"]\n'
    "\t\t\t\tif (cachedFlag !== undefined) {\n"
    '\t\t\t\t\t;(next as Record<string, unknown>)["clinemmAlwaysAllowPrivateTmpR0"] = cachedFlag\n'
    '\t\t\t\t\tif (!changedKeys.includes("clinemmAlwaysAllowPrivateTmpR0")) {\n'
    '\t\t\t\t\t\tchangedKeys.push("clinemmAlwaysAllowPrivateTmpR0")\n'
    "\t\t\t\t\t}\n"
    "\t\t\t\t}\n"
    "\t\t\t}\n\n"
    "\t\t\tif (changedKeys.length === 0) {"
)

MUTANTS = [
    ("M01", CFS, "\t\t\tconst next: Record<string, T> = { ...authoritative }",
     "\t\t\tconst next: Record<string, T> = { ...this.data }",
     C1, "E01", "E01 false->true resurrection; F03"),
    ("M02", CFS, "\tprivate acquirePublicationLock(): () => void {\n\t\tconst lockPath = `${this.fsPath}.lock`",
     "\tprivate acquirePublicationLock(): () => void {\n\t\tif (true) {\n\t\t\treturn () => {}\n\t\t}\n\t\tconst lockPath = `${this.fsPath}.lock`",
     C1, "no lost update", "E03 barrier lost update/resurrection; F03"),
    ("M03", CFS, "\t\t\tif (changedKeys.length === 0) {", M03_INJ,
     C3, "E04", "E02/E04/E08; F03"),
    ("M04", CFS,
     '\t\t\tthrow new DurablePublicationError(\n\t\t\t\t"publish-failed",\n\t\t\t\t`[${this.name}] failed to publish durable state to ${this.fsPath}`,\n\t\t\t\terror,\n\t\t\t)',
     '\t\t\tvoid new DurablePublicationError(\n\t\t\t\t"publish-failed",\n\t\t\t\t`[${this.name}] failed to publish durable state to ${this.fsPath}`,\n\t\t\t\terror,\n\t\t\t)',
     C1, "E05", "E05 both directions, publication reached; F04"),
    ("M05", CLI,
     "\t\t\ttry {\n\t\t\t\tawait controller.stateManager.flushPendingState?.()\n\t\t\t} catch (persistenceError) {\n\t\t\t\tthrow persistenceError\n\t\t\t}",
     "\t\t\t// MUTATED: acknowledge before the durable publication boundary\n\t\t\tvoid controller.stateManager.flushPendingState?.()",
     C3, "E08 error arm", "E06/E14; F04"),
    ("M06", SM,
     "\t\t\t// The failed intent must never stay pending: a later unrelated flush\n\t\t\t// (or the debounce) would otherwise re-publish it.\n\t\t\tthis.pendingGlobalState.delete(key)",
     "\t\t\t// MUTATED: retain the failed intent for a later flush to replay\n\t\t\tthis.pendingGlobalState.add(key)",
     C3, "E06 failed ENABLE", "E06/E04 replay; F04/F03"),
    ("M07", TEPA, "\treturn rawValue === true\n}", "\treturn !!rawValue\n}",
     C3, "E14", "E09/F01 truthiness"),
    ("M08", TEPA,
     "\tif (input.resolvedFixedRootIdentity !== PRIVATE_TMP_FIXED_CANONICAL_ROOT) {\n\t\treturn base\n\t}",
     "\tif (false && input.resolvedFixedRootIdentity !== PRIVATE_TMP_FIXED_CANONICAL_ROOT) {\n\t\treturn base\n\t}",
     TEPA_T, "P04", "E09/F01 canonical identity guard"),
    ("M09", TEPA,
     "\tif (!isPersistentPrivateTmpGrantEnabled(input.rawPersistentFlagValue)) {\n\t\treturn base\n\t}",
     "\tif (false && !isPersistentPrivateTmpGrantEnabled(input.rawPersistentFlagValue)) {\n\t\treturn base\n\t}",
     C3, "E04", "E11/F05 ignore durable false"),
    ("M10", TEPA, "\t\tif (now >= expiryMs) continue", "\t\tif (false && now >= expiryMs) continue",
     TEPA_T, None, "E13/F02 PM-RP18-EXPIRY"),
    ("M11", TEPA, "\t\tif (expiryMs > ceilingMs) continue", "\t\tif (false && expiryMs > ceilingMs) continue",
     SEAM, "CORRECTION01", "E13/F02 ordinary 24h ceiling"),
    ("M13a", CLI, "\t\tif (clinemmAlwaysAllowPrivateTmpR0 !== undefined) {", "\t\tif (true) {",
     C3, "E08", "E08 implicit false for omitted wire field"),
    ("M13b", CLI, "\t\tif (clinemmAlwaysAllowPrivateTmpR0 !== undefined) {",
     "\t\tif (clinemmAlwaysAllowPrivateTmpR0 !== undefined && clinemmAlwaysAllowPrivateTmpR0 === true) {",
     C3, "E08", "E08 drop explicit false"),
]


def run_case(testfile, grep):
    if testfile.endswith(".test.ts") and "/" not in testfile:
        rel = "src/sdk/__tests__/" + testfile
    else:
        rel = testfile
    cmd = [BUN, "x", "vitest", "run", rel]
    if grep:
        cmd += ["-t", grep]
    proc = subprocess.run(cmd, cwd=VSC, capture_output=True, text=True, timeout=900)
    return proc.returncode, (proc.stdout + "\n" + proc.stderr)[-5000:]


results = []
for (mid, relfile, old, new, testfile, grep, disc) in MUTANTS:
    path = os.path.join(ROOT, relfile)
    original = open(path, "rb").read()
    osha = hashlib.sha256(original).hexdigest()
    text = original.decode("utf-8")
    occ = text.count(old)
    rec = {"id": mid, "file": relfile, "discriminator": disc,
           "designated": f"{testfile} -t {grep}", "originalSha256": osha,
           "occurrences": occ}
    # baseline GREEN on the unmutated subject for the same designated case
    if occ != 1:
        rec["outcome"] = "REFUSED_TARGET_NOT_UNIQUE"
        results.append(rec)
        print(json.dumps(rec))
        continue
    bexit, _ = run_case(testfile, grep)
    rec["baselineExit"] = bexit
    try:
        with open(path, "w", encoding="utf-8") as f:
            f.write(text.replace(old, new, 1))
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

with open(os.path.join(EVID, "mutant-campaign.json"), "w") as f:
    json.dump(results, f, indent=2, default=str)
print("WROTE", os.path.join(EVID, "mutant-campaign.json"))


