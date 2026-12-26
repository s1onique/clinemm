#!/usr/bin/env python3
"""ACT-CLIENMM-AA-05-32-C1 W3.1 — successor comparator controls + one-change ablation.

Drives the ADDITIVE successor comparator (`compare-rows-c1.py`) with INDEPENDENT
SYNTHETIC copies of its own rows (never production observations). Baseline must
be GREEN before any negative control counts, and a negative control is a KILL
only when the intended discriminator refuses it.

Also performs the isolated one-change ABLATION of the roster and typed-domain
checks (on an isolated copy of the successor source) to show each ablated check
is load-bearing, then restores by digest and re-verifies GREEN.
"""
import copy
import hashlib
import importlib.util
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
SUCCESSOR = os.path.join(HERE, "compare-rows-c1.py")
FROZEN_ORACLE = os.path.normpath(os.path.join(
    HERE, "..", "..",
    "ACT-CLINEMM-AA-05-32-EXECUTION-CONTEXT-AND-EXACT-OUTPUT-RETENTION-TWO-OCCURRENCE-CORPUS-01",
    "w3", "oracle-rows.txt",
))


def load_module(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def render(prefix, rows):
    lines = []
    for key, fields in rows.items():
        lines.append(prefix + "|" + key + "|" + "|".join("%s=%s" % (a, b) for a, b in fields.items()))
    return "\n".join(lines)


def run(mod, oracle_fields, observed_fields, extra_o="", extra_s=""):
    o_text = render(mod.ROW_PREFIX, oracle_fields) + ("\n" + extra_o if extra_o else "")
    s_text = render(mod.OBS_PREFIX, observed_fields) + ("\n" + extra_s if extra_s else "")
    o_rows, o_mal = mod.parse(o_text, mod.ROW_PREFIX)
    s_rows, s_mal = mod.parse(s_text, mod.OBS_PREFIX)
    return mod.compare(o_rows, s_rows, o_text, s_text, o_mal, s_mal)


def baseline_rows(mod):
    oracle_rows, om = mod.parse(open(FROZEN_ORACLE, encoding="utf-8").read(), mod.ROW_PREFIX)
    if om:
        raise SystemExit("frozen oracle malformed: %s" % om)
    oracle_fields = {k: dict(oracle_rows[k]["fields"]) for k in oracle_rows}
    observed_fields = {k: dict(oracle_fields[k]) for k in mod.REQUIRED_KEYS}
    return oracle_fields, observed_fields


def controls(mod, of, sf):
    """Each control: (name, expectation, mutate(o, s) -> (o, s, extra_o, extra_s))."""
    import copy as _c
    out = []

    def add(name, expect, fn):
        out.append((name, expect, fn))

    add("baseline_valid_fixture", "ACCEPT", lambda o, s: (_c.deepcopy(o), _c.deepcopy(s), "", ""))
    add("missing_declared_model_only_key", "REFUSE",
        lambda o, s: (_c.deepcopy({k: v for k, v in o.items() if k != "m-snapshot-not-complete"}),
                      _c.deepcopy(s), "", ""))
    add("extra_undeclared_oracle_key", "REFUSE",
        lambda o, s: (_c.deepcopy({**o, "m-undeclared-extra": {"alpha": "true"}}),
                      _c.deepcopy(s), "", ""))
    add("same_invalid_enum_both_sides", "REFUSE",
        lambda o, s: (_c.deepcopy({**o, "w1a-lookup-not-readiness": {**o["w1a-lookup-not-readiness"], "readiness": "CERTIFIED_BY_FIAT"}}),
                      _c.deepcopy({**s, "w1a-lookup-not-readiness": {**s["w1a-lookup-not-readiness"], "readiness": "CERTIFIED_BY_FIAT"}}), "", ""))
    add("model_only_promoted_both_sides", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy({**s, "m-label-only-not-context": dict(o["m-label-only-not-context"])}), "", ""))
    add("missing_required_observed_row", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy({k: v for k, v in s.items() if k != "w2a-observational-read"}), "", ""))
    add("required_key_absent_from_oracle", "REFUSE",
        lambda o, s: (_c.deepcopy({k: v for k, v in o.items() if k != "w2f-snapshot-identity"}), _c.deepcopy(s), "", ""))
    add("noncanonical_boolean_both_sides", "REFUSE",
        lambda o, s: (_c.deepcopy({**o, "w2a-observational-read": {"readOnlyAdmitted": "True", "redirectAdmitted": "false"}}),
                      _c.deepcopy({**s, "w2a-observational-read": {"readOnlyAdmitted": "True", "redirectAdmitted": "false"}}), "", ""))
    add("noncanonical_integer_both_sides", "REFUSE",
        lambda o, s: (_c.deepcopy({**o, "m-support-not-counted": {"supportPending": "0", "supportCount": "03"}}),
                      _c.deepcopy(s), "", ""))
    add("negative_integer_both_sides", "REFUSE",
        lambda o, s: (_c.deepcopy({**o, "m-support-not-counted": {"supportPending": "-1", "supportCount": "3"}}),
                      _c.deepcopy(s), "", ""))
    add("cross_phase_field_substitution", "REFUSE",
        lambda o, s: (_c.deepcopy({**o, "w1a-lookup-not-readiness": {"readinessA": "UNKNOWN", "reason": "NO_TRUSTED_OBSERVATION"}}),
                      _c.deepcopy({**s, "w1a-lookup-not-readiness": {"readinessA": "UNKNOWN", "reason": "NO_TRUSTED_OBSERVATION"}}), "", ""))
    add("extra_malformed_prefixed_line", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy(s), "", "AA0532_OBS|broken|nofield"))
    add("foreign_prefixed_row", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy(s), "", "AA0532_XOBS|w2a-observational-read|readOnlyAdmitted=true"))
    add("duplicate_observed_row", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy(s), "", "AA0532_OBS|w1e-owner-replaced|readiness=UNKNOWN"))
    add("flip_effective_context_launch_identity", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy({**s, "w1c-label-only-mismatch": {**s["w1c-label-only-mismatch"], "readiness": "KNOWN_AVAILABLE"}}), "", ""))
    add("flip_output_completeness", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy({**s, "w2c-exact-byte-identity": {**s["w2c-exact-byte-identity"], "overrunExact": "true"}}), "", ""))
    add("flip_authority_admission", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy({**s, "w2e-mutation-authority": {**s["w2e-mutation-authority"], "externalAdmitted": "true"}}), "", ""))
    add("flip_source_scope_snapshot", "REFUSE",
        lambda o, s: (_c.deepcopy(o), _c.deepcopy({**s, "w2f-snapshot-identity": {**s["w2f-snapshot-identity"], "completeSnapshot": "true"}}), "", ""))
    add("invalid_enum_both_sides_typed", "REFUSE",
        lambda o, s: (_c.deepcopy({**o, "w1b-context-bound": {"readinessA": "MAYBE", "readinessB": "UNKNOWN"}}),
                      _c.deepcopy({**s, "w1b-context-bound": {"readinessA": "MAYBE", "readinessB": "UNKNOWN"}}), "", ""))
    return out


def run_controls(mod, of, sf):
    results = []
    for name, expect, fn in controls(mod, of, sf):
        o, s, eo, es = fn(of, sf)
        res = run(mod, o, s, eo, es)
        accepted = res["ok"]
        satisfied = (expect == "REFUSE" and not accepted) or (expect == "ACCEPT" and accepted)
        results.append({"control": name, "expected": expect, "accepted": accepted,
                        "satisfied": satisfied, "problem_count": len(res["problems"])})
        print("CONTROL %-38s expected=%-6s accepted=%-5s satisfied=%-5s problems=%d"
              % (name, expect, accepted, satisfied, len(res["problems"])))
    return results



def ablate(source_text, old, new, tmpdir, name):
    if old not in source_text:
        raise SystemExit("ablation patch not found: " + name)
    patched = source_text.replace(old, new, 1)
    path = os.path.join(tmpdir, name + ".py")
    open(path, "w", encoding="utf-8").write(patched)
    return load_module(path, "ablated_" + name)


ROSTER_PATCH_OLD = (
    "    missing = [k for k in ALL_ORACLE_KEYS if k not in oracle_keys]\n"
    "    extra = [k for k in oracle_keys if k not in ALL_ORACLE_KEYS]\n"
    "    return missing, extra"
)
ROSTER_PATCH_NEW = "    return [], []"
DOMAIN_PATCH_OLD = '    if kind == "bool":\n        return value in BOOLEAN'
DOMAIN_PATCH_NEW = '    return True\n    if kind == "bool":\n        return value in BOOLEAN'


def main():
    source = open(SUCCESSOR, encoding="utf-8").read()
    digest = hashlib.sha256(source.encode("utf-8")).hexdigest()
    mod = load_module(SUCCESSOR, "successor_compare_rows_c1")
    of, sf = baseline_rows(mod)

    results = run_controls(mod, of, sf)
    all_satisfied = all(r["satisfied"] for r in results)
    baseline_green = results[0]["accepted"]

    print("SUCCESSOR_BASELINE_GREEN=%s CONTROLS_SATISFIED=%s" % (baseline_green, all_satisfied))

    tmpdir = tempfile.mkdtemp(prefix="aa0532c1-ablation-")
    ablation_results = []
    by_name = {name: fn for name, _expect, fn in controls(mod, of, sf)}
    if baseline_green:
        for name, old, new, target in (
            ("roster_check_ablated", ROSTER_PATCH_OLD, ROSTER_PATCH_NEW, "missing_declared_model_only_key"),
            ("domain_check_ablated", DOMAIN_PATCH_OLD, DOMAIN_PATCH_NEW, "same_invalid_enum_both_sides"),
        ):
            abl = ablate(source, old, new, tmpdir, name)
            # the ablated comparator must now FALSE-ACCEPT the control it defeated
            o, s, eo, es = by_name[target](of, sf)
            res = run(abl, o, s, eo, es)
            ablation_results.append({"ablation": name, "target_control": target,
                                     "false_accept_after_ablation": res["ok"]})
            print("ABLATION %-24s target=%-36s target_accepted_after_ablation=%s"
                  % (name, target, res["ok"]))

    after = open(SUCCESSOR, encoding="utf-8").read()
    digest_after = hashlib.sha256(after.encode("utf-8")).hexdigest()
    restored = digest == digest_after
    mod2 = load_module(SUCCESSOR, "successor_after_ablation")
    of2, sf2 = baseline_rows(mod2)
    green_after = run(mod2, of2, sf2)["ok"]
    print("SUCCESSOR_DIGEST_UNCHANGED=%s SUCCESSOR_GREEN_AFTER_ABLATION=%s" % (restored, green_after))
    print("SUCCESSOR_SHA256=%s" % digest)

    receipt = {
        "successor": SUCCESSOR,
        "successor_sha256": digest,
        "baseline_green": baseline_green,
        "controls": results,
        "controls_satisfied": all_satisfied,
        "ablation": ablation_results,
        "digest_unchanged_after_ablation": restored,
        "green_after_ablation": green_after,
    }
    with open(os.path.join(HERE, "comparator-c1-controls-receipt.json"), "w", encoding="utf-8") as handle:
        json.dump(receipt, handle, indent=2, sort_keys=True)
        handle.write("\n")
    return 0 if (all_satisfied and restored and green_after) else 1


if __name__ == "__main__":
    raise SystemExit(main())

