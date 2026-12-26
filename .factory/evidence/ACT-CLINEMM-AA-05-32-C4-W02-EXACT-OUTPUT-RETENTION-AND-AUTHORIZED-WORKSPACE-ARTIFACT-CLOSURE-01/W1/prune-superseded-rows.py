#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32-C4-W02 W1 — prune superseded first-attempt rows.

The accepted family B roster (see roster.json measured_env_correction) is the
supervised-primitive key set. An earlier combined witness (since removed) also
appended CommandJobManager-attempt rows and the family A rows were appended twice.
This script keeps exactly ONE accepted row per accepted key and MOVES every
superseded row into a preserved file (nothing is deleted).
"""
import json
import os

BASE = (
    "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/.factory/evidence/"
    "ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01/W1"
)
KEEP_ORDER = [
    "A01_READONLY_PRODUCER",
    "A02_REDIRECT_TO_WORKSPACE",
    "A03_COMPOUND_PRODUCER_WRITE_COUNT",
    "A04_DENIED_DESTINATION",
    "A05_SEPARATELY_AUTHORIZED_CONTROL",
    "B01_TWO_STREAMS_EXIT0",
    "B02_NONZERO_EXIT",
    "B03_STILL_RUNNING",
    "B04_TERMINATED_TREE",
    "B05_SPAWN_FAILURE",
    "B06_RETENTION_CAP_OVERRUN",
    "B07_RESPONSE_CAP_PROJECTION",
    "B08_REPEATED_SNAPSHOT_NO_EXTRA_START",
]


def main():
    path = os.path.join(BASE, "rows-familyAB.jsonl")
    with open(path, encoding="utf-8") as fh:
        rows = [json.loads(line) for line in fh if line.strip()]
    kept, superseded = {}, []
    for row in rows:
        key = row["key"]
        if key in KEEP_ORDER and key not in kept:
            kept[key] = row
        else:
            superseded.append(row)
    with open(path, "w", encoding="utf-8") as fh:
        for key in KEEP_ORDER:
            fh.write(json.dumps(kept[key]) + "\n")
    sup_path = os.path.join(BASE, "rows-superseded-first-attempt.jsonl")
    with open(sup_path, "w", encoding="utf-8") as fh:
        for row in superseded:
            fh.write(json.dumps(row) + "\n")
    print(f"KEPT={len(kept)} SUPERSEDED={len(superseded)} SUPERSEDED_FILE={os.path.basename(sup_path)}")
    missing = [k for k in KEEP_ORDER if k not in kept]
    print("MISSING=" + (",".join(missing) if missing else "NONE"))


if __name__ == "__main__":
    main()
