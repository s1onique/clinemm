#!/usr/bin/env python3
"""ACT-CLINEMM-AA-05-32-C4-W02 W2 — prune superseded family-E rows.

rows-familyE.jsonl accumulated two appends: the first run (5/6, with the incorrect
E06 predicate) and the corrected run (6/6). This script keeps the LAST accepted row
per key and MOVES every superseded row to a preserved file (nothing is deleted).
"""
import json
import os

BASE = (
    "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm/.factory/evidence/"
    "ACT-CLINEMM-AA-05-32-C4-W02-EXACT-OUTPUT-RETENTION-AND-AUTHORIZED-WORKSPACE-ARTIFACT-CLOSURE-01/W2"
)
ORDER = [
    "E01_READ_ADMITTED",
    "E02_SAME_PRODUCER_REDIRECT_REFUSED",
    "E03_SYMLINK_ALIAS_OUTSIDE",
    "E04_MISSING_EVIDENCE",
    "E05_STALE_BROADER_ROOTS",
    "E06_REFERENCE_ADDS_NO_AUTHORITY",
]


def main():
    path = os.path.join(BASE, "rows-familyE.jsonl")
    with open(path, encoding="utf-8") as fh:
        rows = [json.loads(line) for line in fh if line.strip()]
    kept, superseded = {}, []
    for row in rows:
        key = row["key"]
        if key in ORDER:
            if key in kept:
                superseded.append(kept[key])
            kept[key] = row
        else:
            superseded.append(row)
    with open(path, "w", encoding="utf-8") as fh:
        for key in ORDER:
            fh.write(json.dumps(kept[key]) + "\n")
    with open(os.path.join(BASE, "rows-familyE-superseded.jsonl"), "w", encoding="utf-8") as fh:
        for row in superseded:
            fh.write(json.dumps(row) + "\n")
    print(f"KEPT={len(kept)} SUPERSEDED={len(superseded)}")
    print("E06_carriesJobReferenceField=" + str(kept["E06_REFERENCE_ADDS_NO_AUTHORITY"].get("carriesJobReferenceField")))


if __name__ == "__main__":
    main()
