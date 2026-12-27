#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-33-C3 W0 -- reproduce the reviewer RED on the EXACT C2
comparator seam.

The frozen C2 comparator (SHA-256 238b75fe...) is copied to an isolated
throw-away directory and imported as a module.  Its main() is NEVER invoked
(main() would overwrite the archived Q files).  Only its documented functions
(load_observed / compare / obs_projection / parse_oracle) are exercised.

The archived C2 oracle rows and C2 observed rows are used for this RED
comparator test ONLY.  They are NEVER claimed as fresh invocation-bound
observations.
"""
import hashlib
import importlib.util
import json
import os
import shutil
import sys
import tempfile

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth"
ACT2 = "ACT-CLINEMM-AA-05-33-C2-EXECUTABLE-WITNESS-MUTATION-AND-CORRESPONDENCE-CLOSURE-01"
Q = os.path.join(REPO, ".factory/evidence", ACT2)
C2_CMP = os.path.join(Q, "w3-correspondence", "correspondence.py")
C2_CMP_SHA = "238b75fe6a83d4914e65f343ee08d9070aa34e677e6dadda84fb3d7ab0d6d943"
C2_ORACLE = os.path.join(Q, "w3-correspondence", "oracle-rows.txt")
C2_MANIFEST = os.path.join(Q, "w3-correspondence", "panel-manifest.json")
C2_OBS = Q
INVOCATION = "unbound-invocation"
FAMILIES = ("w1-f1", "w1-f2", "w1-f3", "w1-f4")

LINES = []


def emit(s):
    LINES.append(s)
    print(s)


def load_c2_module(tmpdir):
    """Copy the frozen comparator to an isolated dir and import it."""
    dst = os.path.join(tmpdir, "c2_correspondence_copy.py")
    shutil.copyfile(C2_CMP, dst)
    with open(dst, "rb") as fh:
        got = hashlib.sha256(fh.read()).hexdigest()
    if got != C2_CMP_SHA:
        raise SystemExit("isolated copy digest drift: %s" % got)
    emit("C3_RED|ISOLATED-COPY|sha256=%s|matches-frozen=%s" % (got, got == C2_CMP_SHA))
    spec = importlib.util.spec_from_file_location("c2cmp", dst)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def archived_subject_pairs():
    with open(C2_MANIFEST, "r", encoding="utf-8") as fh:
        manifest = json.load(fh)
    return [(name, digest, digest) for name, digest in manifest["subject"].items()]


def archived_observed():
    """Read the archived observed rows into a dict (C2 semantics)."""
    rows = {}
    for sub in FAMILIES:
        path = os.path.join(C2_OBS, sub, "observed-rows.%s.json" % INVOCATION)
        with open(path, "r", encoding="utf-8") as fh:
            doc = json.load(fh)
        for row in doc["rows"]:
            rows[row["key"]] = row
    return rows


def write_obs_root(tmpdir, name, mutate_rows=None):
    """Materialise a serialized observed document tree under tmpdir."""
    root = os.path.join(tmpdir, name)
    for sub in FAMILIES:
        d = os.path.join(root, sub)
        os.makedirs(d, exist_ok=True)
        src = os.path.join(C2_OBS, sub, "observed-rows.%s.json" % INVOCATION)
        with open(src, "r", encoding="utf-8") as fh:
            doc = json.load(fh)
        if mutate_rows is not None:
            doc = mutate_rows(sub, doc)
        with open(os.path.join(d, "observed-rows.%s.json" % INVOCATION), "w",
                  encoding="utf-8") as fh:
            json.dump(doc, fh, indent=2)
    return root


def verdict(failures):
    return "ACCEPTED" if not failures else "REJECTED"


def run_compare(mod, oracle_text, observed, subject_pairs):
    return mod.compare(oracle_text, observed, subject_pairs, INVOCATION)


def report(mod, tag, oracle_text, observed, subject_pairs):
    fl, compared, matched = run_compare(mod, oracle_text, observed, subject_pairs)
    emit("C3_RED|%s|keys=%d|fieldsCompared=%d|fieldsMatched=%d|failures=%d|disposition=%s|first=%s"
         % (tag, len(mod.PANEL_KEYS), compared, matched, len(fl), verdict(fl),
            fl[0] if fl else "none"))
    return fl, compared, matched


def main():
    with open(C2_ORACLE, "r", encoding="utf-8") as fh:
        oracle_text = fh.read()
    subject_pairs = archived_subject_pairs()
    observed = archived_observed()

    tmpdir = tempfile.mkdtemp(prefix="c3-red-")
    try:
        mod = load_c2_module(tmpdir)

        # ---- RED-0: exact unbound-invocation baseline --------------------
        fl0, c0, m0 = report(mod, "RED00|BASELINE|" + INVOCATION,
                             oracle_text, observed, subject_pairs)
        emit("C3_RED|RED00|baseline-21keys-37fields-0failures=%s"
             % ("YES" if (len(fl0) == 0 and c0 == 37 and m0 == 37) else "NO"))

        # ---- RED-1: D02 duplicate observed key via serialized document ----
        # The conflicting occurrence is FIRST and the accepted occurrence LAST,
        # so the old last-wins map silently masks the conflicting duplicate.
        def dup_p02_conflict_first(sub, doc):
            if sub != "w1-f1":
                return doc
            orig = None
            for row in doc["rows"]:
                if row["key"] == "P02":
                    orig = row
            conflict = dict(orig)
            conflict["decisionKind"] = "deny"
            conflict["decisionSource"] = "host_hard_deny"
            doc["rows"].insert(0, conflict)
            return doc

        root_dup = write_obs_root(tmpdir, "obs-dup-key", dup_p02_conflict_first)
        raw = open(os.path.join(root_dup, "w1-f1",
                                "observed-rows.%s.json" % INVOCATION)).read()
        emit("C3_RED|RED01|serialized-P02-occurrences=%d" % raw.count('"key": "P02"'))
        shot = mod.load_observed(root_dup)
        emit("C3_RED|RED01|rows-after-load-P02=%d|retained-decision=%s|masked-conflict-first=deny"
             % (len([k for k in shot if k == "P02"]), shot["P02"]["decisionKind"]))
        report(mod, "RED01|D02-DUPLICATE-OBSERVED-KEY", oracle_text, shot, subject_pairs)

        def dup_p02_identical(sub, doc):
            if sub != "w1-f1":
                return doc
            orig = None
            for row in doc["rows"]:
                if row["key"] == "P02":
                    orig = row
            doc["rows"].append(dict(orig))
            return doc

        root_dup2 = write_obs_root(tmpdir, "obs-dup-key-identical", dup_p02_identical)
        raw2 = open(os.path.join(root_dup2, "w1-f1",
                                 "observed-rows.%s.json" % INVOCATION)).read()
        emit("C3_RED|RED01b|byte-identical-serialized-P02-occurrences=%d"
             % raw2.count('"key": "P02"'))
        shot2 = mod.load_observed(root_dup2)
        report(mod, "RED01b|D02-DUPLICATE-OBSERVED-KEY-BYTE-IDENTICAL",
               oracle_text, shot2, subject_pairs)

        # ---- RED-2: D03 type confusion (A01 attempts 0 -> JSON false) -----
        obs_t = {k: dict(v) for k, v in observed.items()}
        obs_t["A01"]["prepareAttempts"] = False
        emit("C3_RED|RED02|observed-A01-prepareAttempts=%s|python-type=%s"
             % (json.dumps(obs_t["A01"]["prepareAttempts"]),
                type(obs_t["A01"]["prepareAttempts"]).__name__))
        report(mod, "RED02|D03-TYPE-CONFUSION-BOOL-FOR-COUNTER",
               oracle_text, obs_t, subject_pairs)

        # ---- RED-3: D04 E02 metadata-only row ----------------------------
        obs_e2 = {k: dict(v) for k, v in observed.items()}
        obs_e2["E02"] = {
            "key": "E02",
            "panel": "F4",
            "evidenceClass": "REAL_PRODUCTION_SEAM",
            "invocationId": INVOCATION,
        }
        emit("C3_RED|RED03|E02-remaining-fields=%s"
             % ",".join(sorted(obs_e2["E02"].keys())))
        report(mod, "RED03|D04-E02-METADATA-ONLY",
               oracle_text, obs_e2, subject_pairs)

        # ---- RED-4: D04 E01 missing outputTruncated ----------------------
        e01 = observed["E01"]
        emit("C3_RED|RED04|E01-has-outputTruncated=%s" % ("outputTruncated" in e01))
        report(mod, "RED04|D04-E01-MISSING-TRUNCATION-BASELINE",
               oracle_text, observed, subject_pairs)

        # RED-4b/4c: missing-vs-explicit observation control ---------------
        obs_tr = {k: dict(v) for k, v in observed.items()}
        obs_tr["E01"]["outputTruncated"] = True
        report(mod, "RED04b|D04-E01-EXPLICIT-TRUE",
               oracle_text, obs_tr, subject_pairs)
        obs_fl = {k: dict(v) for k, v in observed.items()}
        obs_fl["E01"]["outputTruncated"] = False
        report(mod, "RED04c|D04-E01-EXPLICIT-FALSE",
               oracle_text, obs_fl, subject_pairs)
        emit("C3_RED|RED04|projection-absent=%s|projection-explicit-false=%s"
             % (json.dumps(mod.obs_projection("E01", e01)),
                json.dumps(mod.obs_projection("E01", obs_fl["E01"]))))

        # ---- RED-5: D05 panel/subject -----------------------------------
        obs_p = {k: dict(v) for k, v in observed.items()}
        obs_p["P01"]["panel"] = "F4"
        foreign_subject = [(n, "foreign-" + n, "foreign-" + n) for (n, _e, _a) in subject_pairs]
        emit("C3_RED|RED05|observed-P01-panel=%s|subject-pairs-foreign-self-consistent=YES"
             % obs_p["P01"]["panel"])
        report(mod, "RED05|D05-PANEL-AND-SUBJECT-FOREIGN",
               oracle_text, obs_p, foreign_subject)

        # ---- RED-6: D06 duplicate oracle field within one row ------------
        p01 = None
        for line in oracle_text.split("\n"):
            if line.startswith("AA0533C2_W4|P01|"):
                p01 = line
        dup_line = ("AA0533C2_W4|P01|decision=deny|decision=ask"
                    "|source=host_mode_all_opaque_authority_indeterminate")
        emits = oracle_text.replace(p01, dup_line)
        emit("C3_RED|RED06|injected-row=%s" % dup_line)
        report(mod, "RED06|D06-DUPLICATE-ORACLE-FIELD",
               emits, observed, subject_pairs)
        ops = mod.parse_oracle(emits, [])
        emit("C3_RED|RED06|parse_oracle-P01-decision=%s|first-value=deny|masked=YES"
             % ops["P01"]["decision"])

        # False-accept variants (the seven review findings + the byte-identical
        # duplicate).  RED04b is a deliberate REJECTION control proving the
        # explicit-truncation signal; RED04c proves absent == explicit false.
        false_accept_tags = ["RED00", "RED01", "RED01b", "RED02", "RED03", "RED04",
                             "RED04c", "RED05", "RED06"]
        seen = []
        for t in false_accept_tags:
            for ln in LINES:
                if ln.startswith("C3_RED|%s|" % t) and "disposition=" in ln:
                    seen.append((t, "disposition=ACCEPTED" in ln))
        all_accept = len(seen) == len(false_accept_tags) and all(ok for _t, ok in seen)
        ctl_b = [ln for ln in LINES
                 if ln.startswith("C3_RED|RED04b|") and "disposition=" in ln]
        ctl_b_rejected = bool(ctl_b) and "disposition=REJECTED" in ctl_b[0]
        emit("C3_RED|SUMMARY|variants=7|defect-classes=6|false-accept-probes=%d"
             "|accepted-by-old-comparator=%d|rejection-control-observed=%s"
             "|false-accepts-reproduced=%s"
             % (len(seen), sum(1 for _t, ok in seen if ok),
                "YES" if ctl_b_rejected else "NO",
                "YES" if all_accept else "NO"))
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)

    out = sys.argv[1] if len(sys.argv) > 1 else None
    if out:
        with open(out, "w", encoding="utf-8") as fh:
            fh.write("\n".join(LINES) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
