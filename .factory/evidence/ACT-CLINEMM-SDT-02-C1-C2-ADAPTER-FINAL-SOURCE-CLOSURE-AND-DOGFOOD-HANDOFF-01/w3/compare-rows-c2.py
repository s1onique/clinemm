#!/usr/bin/env python3
"""ACT-CLINEMM-SDT-02-C1-C2 correspondence comparison.

Inherited 117 rows: the successor PRODUCTION rows (real classify/admission/adapter)
are normalized (_OBS| -> _ROW|) and compared against the FROZEN C1-C1 oracle rows.
Successor 24 delta rows: production rows compared against the successor oracle
(oracle-rows-c2.txt, produced by the verified successor Dafny model).
"""
import json
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
c1c1_oracle = Path(sys.argv[1]) if len(sys.argv) > 1 else here.parents[1] / "ACT-CLINEMM-SDT-02-C1-C1-CONCRETE-NATIVE-ADAPTER-AND-TEMPORAL-CORRESPONDENCE-CLOSURE-01" / "w3" / "oracle-rows.txt"
obs = (here / "observed-rows-c2.txt").read_text().splitlines()
c1c1 = [l for l in c1c1_oracle.read_text().splitlines() if l.startswith(("SDT02C1_", "SDT02C1C1_"))]
c2_oracle = [l for l in (here / "oracle-rows-c2.txt").read_text().splitlines() if l.startswith("SDT02C1C2_")]

inherited_obs = [l.replace("_OBS|", "_ROW|") for l in obs if l.startswith(("SDT02C1_", "SDT02C1C1_"))]
inherited_obs_life = [l for l in obs if l.startswith("SDT02C1C1_LIFE|")]
inherited_obs_other = [l.replace("_OBS|", "_ROW|") for l in obs if l.startswith(("SDT02C1_", "SDT02C1C1_")) and not l.startswith("SDT02C1C1_LIFE|")]
inherited = sorted(inherited_obs_other + inherited_obs_life)
delta_obs = [l for l in obs if l.startswith("SDT02C1C2_")]

problems = []
if len(c1c1) != 117:
    problems.append(f"frozen C1-C1 oracle row count {len(c1c1)} != 117")
if len(inherited) != len(c1c1):
    problems.append(f"inherited observed count {len(inherited)} != frozen {len(c1c1)}")
for a, b in zip(sorted(c1c1), inherited):
    if a != b:
        problems.append(f"INHERITED MISMATCH\n  oracle:   {a}\n  observed: {b}")
if len(c2_oracle) != len(delta_obs):
    problems.append(f"delta row count oracle={len(c2_oracle)} observed={len(delta_obs)}")
for a, b in zip(sorted(c2_oracle), sorted(delta_obs)):
    if a != b:
        problems.append(f"DELTA MISMATCH\n  oracle:   {a}\n  observed: {b}")

receipt = {
    "act_id": "ACT-CLINEMM-SDT-02-C1-C2-ADAPTER-FINAL-SOURCE-CLOSURE-AND-DOGFOOD-HANDOFF-01",
    "frozen_c1c1_oracle_rows": len(c1c1),
    "inherited_observed_rows": len(inherited),
    "inherited_matched": len(c1c1) - len([p for p in problems if "INHERITED" in p]),
    "successor_delta_oracle_rows": len(c2_oracle),
    "successor_delta_observed_rows": len(delta_obs),
    "successor_delta_matched": len(c2_oracle) - len([p for p in problems if "DELTA" in p]),
    "total_rows": len(inherited) + len(delta_obs),
    "problems": problems,
}
(here / "correspondence-receipt.json").write_text(json.dumps(receipt, indent=2, sort_keys=True) + "\n")
if problems:
    print("CORRESPONDENCE_FAIL")
    for p in problems[:20]:
        print(p)
    sys.exit(1)
print("CORRESPONDENCE_PASS")
print(f"inherited_rows={len(inherited)} matched={len(inherited)} successor_delta_rows={len(delta_obs)} matched={len(delta_obs)} problems=0")
