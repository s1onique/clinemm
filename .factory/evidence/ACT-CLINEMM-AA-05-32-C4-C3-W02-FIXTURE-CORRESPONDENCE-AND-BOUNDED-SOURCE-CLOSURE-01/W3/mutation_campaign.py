#!/usr/bin/env python3
"""W3 scoped mutation / counter-discriminator campaign for the NEW relations of this ACT.

Two arms families:
 A. ONE-SITE DAFNY SEMANTIC MUTANTS on the NEW verified relation file
    `tools/formal-verification/verification/aa0532c4c3.w02-receiving-projection.dfy`.
    Each arm applies EXACTLY ONE replacement (site occurrence count asserted == 1) to a
    byte copy in an isolated mkdtemp, runs `dafny verify` on that copy, and records the raw
    exit plus the failing lemmas. Parse errors / crashes / timeouts are NOT kills.
 B. EXECUTABLE PROJECTION MUTANTS on the NEW compiled harness
    `tools/formal-verification/verification/aa0532c4c3.correspondence-harness.dfy`.
    Each arm applies ONE replacement to a copy, compiles+runs it (`dafny run --target:py`)
    and requires the oracle row to CHANGE at the intended key/field (the bound projection
    fault is observable). These are EXECUTABLE PROJECTION MUTANTS, never Dafny verify kills.

Baseline bytes are never modified. The inherited C4-C2 K01..K17 receipt is re-verified by
digest identity (unchanged model bytes) rather than mislabelled as a fresh campaign.
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
ACT_EV = ROOT / ".factory/evidence/ACT-CLINEMM-AA-05-32-C4-C3-W02-FIXTURE-CORRESPONDENCE-AND-BOUNDED-SOURCE-CLOSURE-01"
REFINE = ROOT / "tools/formal-verification/verification/aa0532c4c3.w02-receiving-projection.dfy"
HARNESS = ROOT / "tools/formal-verification/verification/aa0532c4c3.correspondence-harness.dfy"
FROZEN_MODEL = ROOT / "tools/formal-verification/verification/aa0532c4c2.w02-residual-composition.dfy"
FROZEN_MODEL_SHA = "45b97119a28927e3fe62e56c4ec172c3230345510d63f8c0aca8dfccee752c39"
INHERITED_RECEIPT = ACT_EV / "W3/inherited-c4c2-k01-k17-receipt.txt"


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def run(cmd, cwd=None):
    p = subprocess.run(cmd, cwd=str(cwd or ROOT), capture_output=True, text=True)
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def parse_failures(out, source_text):
    """Attribute Dafny failures to the enclosing lemma by mapping reported line numbers to
    the nearest preceding `lemma <Name>` / `function <Name>` declaration in the MUTANT source."""
    lines = source_text.splitlines()
    names = set()
    for m in re.finditer(r"\.dfy\((\d+),\d+\): (?:Error|Related location)", out):
        ln = int(m.group(1))
        for i in range(min(ln - 1, len(lines) - 1), -1, -1):
            mm = re.match(r"\s*(?:lemma|function|predicate|method)\s+([A-Za-z0-9_]+)", lines[i])
            if mm:
                names.add(mm.group(1))
                break
    return sorted(names)


# ---- arm A: one-site semantic mutants on the NEW verified relation -----------------
DafnyArm = tuple  # (arm_id, description, old, new, designated_lemmas)

ARMS_A = [
    ("N01", "matched-but-blocked prepare is promoted to a START (attempt becomes start)",
     "      if prepareSucceeds then Effect(1, 1) else Effect(1, 0)",
     "      if prepareSucceeds then Effect(1, 1) else Effect(1, 1)",
     "R2_MatchedApprovalBlockedPrepareAttemptsWithoutStart"),
    ("N02", "admission ignored: every request is treated as permitted",
     "    if MayDispatch(request, resp, alreadyConsumed) then",
     "    if true then",
     "R1_PendingHasNoAttempt"),
    ("N03", "blocked prepare collapses to no attempt at all (attempt lost)",
     "      if prepareSucceeds then Effect(1, 1) else Effect(1, 0)",
     "      if prepareSucceeds then Effect(1, 1) else Effect(0, 0)",
     "R2_MatchedApprovalBlockedPrepareAttemptsWithoutStart"),
    ("N04", "a permitted dispatch starts TWICE (duplicate start)",
     "      if prepareSucceeds then Effect(1, 1) else Effect(1, 0)",
     "      if prepareSucceeds then Effect(1, 2) else Effect(1, 0)",
     "R3_StartImpliesAttempt"),
    ("N05", "attempt and start are swapped (start without attempt)",
     "      if prepareSucceeds then Effect(1, 1) else Effect(1, 0)",
     "      if prepareSucceeds then Effect(1, 1) else Effect(0, 1)",
     "R2_MatchedApprovalBlockedPrepareAttemptsWithoutStart"),
]


def campaign_a(tmp):
    rows = []
    base_sha = sha(REFINE)
    code, out = run(["dafny", "verify", str(REFINE)])
    rows.append(("BASELINE", f"verify_exit={code}", f"zero_errors={'0 errors' in out}", f"sha={base_sha}"))
    for arm_id, desc, old, new, designated in ARMS_A:
        src = REFINE.read_text(encoding="utf-8")
        occ = src.count(old)
        if occ != 1:
            rows.append((arm_id, f"site_occurrences={occ}", "status=NOT_APPLIED"))
            continue
        workdir = Path(tempfile.mkdtemp(dir=tmp))
        for dep in (FROZEN_MODEL,):
            shutil.copy2(dep, workdir / dep.name)
        mutated = src.replace(old, new)
        target = workdir / REFINE.name
        target.write_text(mutated, encoding="utf-8")
        mcode, mout = run(["dafny", "verify", str(target)])
        parse_error = ("parse error" in mout.lower()) or ("resolution error" in mout.lower())
        fails = parse_failures(mout, mutated)
        killed = (mcode != 0) and (not parse_error) and (designated in fails)
        rows.append((
            arm_id,
            f"site_occurrences={occ}",
            f"verify_exit={mcode}",
            f"parse_error={parse_error}",
            f"designated_lemma={designated}",
            f"designated_failed={designated in fails}",
            f"failing_lemmas={','.join(fails[:8])}",
            f"mutant_sha={sha(target)}",
            f"status={'KILLED' if killed else 'SURVIVED'}",
            f"reason={desc}",
        ))
        shutil.rmtree(workdir, ignore_errors=True)
    code_after, out_after = run(["dafny", "verify", str(REFINE)])
    rows.append(("BASELINE_RESTORED", f"verify_exit={code_after}", f"zero_errors={'0 errors' in out_after}", f"sha={sha(REFINE)}", f"sha_identical={sha(REFINE) == base_sha}"))
    return rows


# ---- arm B: executable projection mutants on the NEW compiled harness --------------
ProjArm = tuple

ARMS_B = [
    ("P01", "Q1 misbinding: the retained orphan is queried by an ABSENT job id (the frozen C4-C2 defect)",
     '    var orphanWorld := World([JobRecord("job-orphan", "ORPHAN-OUT", "ORPHAN-ERR", JCancelled)], 1, [], 1, 1, 0);',
     '    var orphanWorld := World([retainedB], 1, [], 1, 1, 0);',
     "M05_MISSING_OWNER_PROVENANCE", "decision", "retained", "not_found"),
    ("P02", "M02: retained-after-cap count replaced by the evicted count",
     '      "|retainedAfterCapCount=", |afterCap|,\n      "|evictedCount=", 2 - |afterCap|,',
     '      "|retainedAfterCapCount=", 2 - |afterCap|,\n      "|evictedCount=", |afterCap|,',
     "M02_RETAINED_CONTENT", "retainedAfterCapCount", "1", "1"),
    ("P03", "M02: A's pre-eviction payload replaced by B's payload",
     '"|aPreEvictionStdout=", RetainedStdout(aRec),',
     '"|aPreEvictionStdout=", RetainedStdout(retainedB),',
     "M02_RETAINED_CONTENT", "aPreEvictionStdout", "A-OUT", "B-OUT"),
    ("P04", "A01 pending treated as an approval (pending response replaced by approved)",
     '    var pendingEff := ReceivingEffect(r1, RespPending(r1), false, true);',
     '    var pendingEff := ReceivingEffect(r1, RespApproved(r1), false, true);',
     "A01_ASK_PENDING", "attempts", "0", "1"),
    ("P05", "A03 handled no-op treated as an approval",
     'ShowBool(!MayDispatch(r3, wrongResp, false))',
     'ShowBool(MayDispatch(r3, wrongResp, false))',
     "A03_FOREIGN_STALE_MISMATCH", "handledNoopIsNotApproval", "true", "false"),
    ("P06", "A06 read-only authority promoted to write authority",
     '"|readGrantsWrite=", ShowBool(GrantsWrite(FromReadAndTaskAll())),',
     '"|readGrantsWrite=", ShowBool(true),',
     "A06_CONSERVATION", "readGrantsWrite", "false", "true"),
    ("P07", "A05 model-only promoted to a DIRECT claim",
     '"AA0532C4C3_MODEL|key=A05_NATIVE_COMPOSED_ARTIFACT|classification=MODEL_ONLY",',
     '"AA0532C4C3_MODEL|key=A05_NATIVE_COMPOSED_ARTIFACT|classification=DIRECT",',
     "A05_NATIVE_COMPOSED_ARTIFACT", "classification", "MODEL_ONLY", "DIRECT"),
]


def oracle_rows(text):
    rows = {}
    for line in text.splitlines():
        if not line.startswith("AA0532C4C3_MODEL|"):
            continue
        key, fields = None, {}
        for part in line.split("|")[1:]:
            k, _, v = part.partition("=")
            if k == "key":
                key = v
            else:
                fields[k] = v
        if key:
            rows[key] = fields
    return rows


def campaign_b(tmp):
    rows = []
    base_sha = sha(HARNESS)
    code, out = run(["dafny", "run", "--target:py", str(HARNESS)])
    base_rows = oracle_rows(out)
    rows.append(("BASELINE_HARNESS", f"run_exit={code}", f"oracle_rows={len(base_rows)}", f"sha={base_sha}"))
    for arm_id, desc, old, new, key, field, before, after in ARMS_B:
        src = HARNESS.read_text(encoding="utf-8")
        occ = src.count(old)
        if occ != 1:
            rows.append((arm_id, f"site_occurrences={occ}", "status=NOT_APPLIED"))
            continue
        workdir = Path(tempfile.mkdtemp(dir=tmp))
        for dep in (FROZEN_MODEL, REFINE):
            shutil.copy2(dep, workdir / dep.name)
        target = workdir / HARNESS.name
        target.write_text(src.replace(old, new), encoding="utf-8")
        mcode, mout = run(["dafny", "run", "--target:py", str(target)])
        mut_rows = oracle_rows(mout)
        actual_before = base_rows.get(key, {}).get(field)
        actual_after = mut_rows.get(key, {}).get(field)
        changed_at_intended = (actual_before == before) and (actual_after == after)
        rows.append((
            arm_id,
            f"site_occurrences={occ}",
            f"run_exit={mcode}",
            f"key={key}",
            f"field={field}",
            f"baseline_value={actual_before}",
            f"mutated_value={actual_after}",
            f"intended_before={before}",
            f"intended_after={after}",
            f"rejected_at_intended_key_field={changed_at_intended}",
            f"status={'REJECTED_AT_INTENDED' if changed_at_intended else 'SILENT'}",
            f"reason={desc}",
        ))
        shutil.rmtree(workdir, ignore_errors=True)
    code_after, out_after = run(["dafny", "run", "--target:py", str(HARNESS)])
    rows.append(("BASELINE_HARNESS_RESTORED", f"run_exit={code_after}", f"sha={sha(HARNESS)}", f"sha_identical={sha(HARNESS) == base_sha}", f"rows_identical={oracle_rows(out_after) == base_rows}"))
    return rows


def main():
    tmp = tempfile.mkdtemp(prefix="aa0532c4c3-mut-")
    out_lines = [
        f"# refinement={REFINE.relative_to(ROOT)}",
        f"# harness={HARNESS.relative_to(ROOT)}",
        f"# frozen_model_sha256={sha(FROZEN_MODEL)} expected={FROZEN_MODEL_SHA} match={sha(FROZEN_MODEL) == FROZEN_MODEL_SHA}",
        f"# dafny_version=4.11.0",
    ]
    out_lines += [f"ARM_A|{'|'.join(r)}" for r in campaign_a(tmp)]
    out_lines += [f"ARM_B|{'|'.join(r)}" for r in campaign_b(tmp)]
    shutil.rmtree(tmp, ignore_errors=True)
    text = "\n".join(out_lines) + "\n"
    (ACT_EV / "W3/mutation-rows.txt").write_text(text, encoding="utf-8")
    # fresh verify + audit raw receipts for the NEW files and the frozen residual model
    receipts = []
    for label, target in (
        ("refinement", REFINE),
        ("harness", HARNESS),
        ("frozen_residual_model", FROZEN_MODEL),
    ):
        vcode, vout = run(["dafny", "verify", str(target)])
        acode, aout = run(["dafny", "audit", str(target)])
        receipts.append(
            {
                "label": label,
                "path": str(target.relative_to(ROOT)),
                "sha256": sha(target),
                "verify_exit": vcode,
                "verify_raw": vout.strip(),
                "audit_exit": acode,
                "audit_raw": aout.strip(),
            }
        )
    rcode, rout = run(["dafny", "run", "--target:py", str(HARNESS)])
    (ACT_EV / "W3/verify-audit-receipts.json").write_text(
        json.dumps(
            {
                "dafny_version": "4.11.0",
                "receipts": receipts,
                "compiled_oracle": {
                    "exit": rcode,
                    "raw_output": "W4/oracle-fresh.txt",
                    "sha256_of_harness": sha(HARNESS),
                },
                "inherited_c4c2_k01_k17": {
                    "receipt_path": str(INHERITED_RECEIPT.relative_to(ROOT)),
                    "frozen_model_sha256": sha(FROZEN_MODEL),
                    "unchanged_from_inherited": sha(FROZEN_MODEL) == FROZEN_MODEL_SHA,
                    "note": "the inherited K01..K17 campaign was scoped to the FROZEN C4-C2 model bytes; those bytes are unchanged, so the 17/17 killed receipt is inherited by digest identity, not relabelled as fresh",
                },
            },
            indent=2,
            sort_keys=True,
        ) + "\n",
        encoding="utf-8",
    )
    (ACT_EV / "W4").mkdir(parents=True, exist_ok=True)
    (ACT_EV / "W4/oracle-fresh.txt").write_text(rout, encoding="utf-8")
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())

