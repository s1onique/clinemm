#!/usr/bin/env python3
"""Independent strict comparator for ACT-CLINEMM-AA-05-26-C2.

Compares the COMPILED ORACLE rows (verified model, computed from independent
fixture inputs) against the PRODUCTION rows read literally from the actual
registered inspect_json tool execute entry point.

Rules enforced (no leniency):
  * the required row roster is FROZEN here (EXPECTED_ORDER) before comparison;
  * no missing / extra / duplicate / malformed / mismatched row;
  * declared ROW ORDER is preserved;
  * within a row, the FIELD SET must be identical on both sides (no missing or
    extra field) and every field VALUE must match by exact string equality
    (no boolean/string/null coercion, no missing-field fallback);
  * typed values are preserved verbatim.

Modes:
  --selftest   apply every mandatory perturbation to a copy of the observed
               production rows and assert the comparator rejects each one.
  (default)    compare the oracle file and the production file, print
               CORRESPONDENCE_PASS or CORRESPONDENCE_FAIL with residue.
"""
import sys

# FROZEN required row roster (declared order is load-bearing).
EXPECTED_ORDER = [
    "C.pos.nonempty",
    "C.pos.reordered",
    "C.extra.key",
    "C.unkeyed.row",
    "C.expected.missing",
    "C.duplicate.expected",
    "C.numeric.only",
    "C.boolean.only",
    "C.one.and.numeric",
    "C.true.and.boolean",
    "C.literal.one.true",
    "C.missing.field",
    "C.present.falsy",
    "C.display.truncated",
    "C.empty.array.empty.roster",
    "C.nonempty.array.empty.roster",
    "C.noncq.complete",
    "C.partial.scan",
    "N.malformed.json",
    "N.wrong.shape",
    "N.duplicate.requested.key",
    "N.nonstring.requested.key",
    "N.resource.shaped",
    "N.budget.after.scan",
]


def parse_text(text):
    """Strict canonical-row parser. Returns list[(key, dict[field]=value)]."""
    rows = []
    seen = set()
    for raw in text.splitlines():
        line = raw.strip()
        if line == "" or line.startswith("Dafny program verifier"):
            continue
        if not line.startswith("AA0526C2_ROW|"):
            raise ValueError(f"malformed row line: {line[:48]!r}")
        parts = line.split("|")
        if len(parts) < 3:
            raise ValueError(f"row without fields: {line[:48]!r}")
        key = parts[1]
        if key == "":
            raise ValueError("empty row key")
        fields = {}
        for p in parts[2:]:
            if "=" not in p:
                raise ValueError(f"malformed field (no '='): {p!r}")
            fk, fv = p.split("=", 1)
            if fk == "":
                raise ValueError(f"empty field key in row {key!r}")
            if fk in fields:
                raise ValueError(f"duplicate field {fk!r} in row {key!r}")
            fields[fk] = fv
        if key in seen:
            raise ValueError(f"duplicate row {key!r}")
        seen.add(key)
        rows.append((key, fields))
    return rows


def serialize(rows):
    out = []
    for key, fields in rows:
        body = "|".join(f"{k}={v}" for k, v in fields.items())
        out.append(f"AA0526C2_ROW|{key}|{body}")
    return "\n".join(out) + ("\n" if out else "")


def compare(oracle_rows, prod_rows):
    """Return (ok, errors). Strict full-roster comparison."""
    errors = []
    oracle = dict(oracle_rows)
    prod = dict(prod_rows)
    prod_order = [k for k, _ in prod_rows]
    oracle_order = [k for k, _ in oracle_rows]

    if len(prod_order) != len(set(prod_order)):
        errors.append("DUPLICATE production row key(s)")
    if len(oracle_order) != len(set(oracle_order)):
        errors.append("DUPLICATE oracle row key(s)")
    if prod_order != EXPECTED_ORDER:
        errors.append(f"ROW_ORDER mismatch: got {prod_order}")
    if sorted(oracle_order) != sorted(EXPECTED_ORDER):
        errors.append(f"ORACLE key-set mismatch: {sorted(set(oracle_order) ^ set(EXPECTED_ORDER))}")
    extra = sorted(set(prod) - set(EXPECTED_ORDER))
    if extra:
        errors.append(f"EXTRA production rows: {extra}")
    missing = sorted(set(EXPECTED_ORDER) - set(prod))
    if missing:
        errors.append(f"MISSING production rows: {missing}")

    for k in EXPECTED_ORDER:
        if k not in prod or k not in oracle:
            continue
        of, pf = oracle[k], prod[k]
        if set(of) != set(pf):
            errors.append(
                f"{k}: FIELD_SET mismatch missing={sorted(set(of) - set(pf))} "
                f"extra={sorted(set(pf) - set(of))}"
            )
            continue
        for f in sorted(of):
            if of[f] != pf[f]:
                errors.append(f"{k}.{f}: mismatch oracle={of[f]!r} prod={pf[f]!r}")
    return (len(errors) == 0), errors


def _mut_struct(prod_text, fn):
    rows = parse_text(prod_text)
    copy = [(k, dict(f)) for k, f in rows]
    return serialize(fn(copy))


# Each perturbation operates on a COPY of the observed production rows / text.
def _drop_row(t, key):
    return _mut_struct(t, lambda rs: [r for r in rs if r[0] != key])


def _add_row(t, key, fields):
    return _mut_struct(t, lambda rs: rs + [(key, dict(fields))])


def _dup_row(t, key):
    def fn(rs):
        for k, f in rs:
            if k == key:
                rs.append((k, dict(f)))
                break
        return rs
    return _mut_struct(t, fn)


def _del_field(t, key, fk):
    def fn(rs):
        for k, f in rs:
            if k == key:
                f.pop(fk, None)
        return rs
    return _mut_struct(t, fn)


def _set_field(t, key, fk, val):
    def fn(rs):
        for k, f in rs:
            if k == key:
                f[fk] = val
        return rs
    return _mut_struct(t, fn)


def _swap_rows(t, key_a, key_b):
    rows = parse_text(t)
    copy = [(k, dict(f)) for k, f in rows]
    ia = next(i for i, (k, _) in enumerate(copy) if k == key_a)
    ib = next(i for i, (k, _) in enumerate(copy) if k == key_b)
    copy[ia], copy[ib] = copy[ib], copy[ia]
    return serialize(copy)


def _corrupt_field_text(t, key):
    out = []
    done = False
    for line in t.splitlines():
        if not done and line.startswith(f"AA0526C2_ROW|{key}|"):
            # strip the first '=' of the first field => malformed field
            head, sep, tail = line.partition("=")
            if sep:
                line = head + tail
                done = True
        out.append(line)
    return "\n".join(out) + "\n"


PERTURBATIONS = [
    ("missing_key", lambda t: _drop_row(t, "C.pos.nonempty")),
    ("extra_key", lambda t: _add_row(t, "X.rogue", {"status": "complete"})),
    ("duplicate_key", lambda t: _dup_row(t, "C.pos.nonempty")),
    ("missing_field", lambda t: _del_field(t, "C.pos.nonempty", "assessment.exactProjection")),
    ("extra_field", lambda t: _set_field(t, "C.pos.nonempty", "unexpectedField", "1")),
    ("wrong_type", lambda t: _set_field(t, "C.pos.nonempty", "assessment.exactProjection", "1")),
    ("flip_exactProjection", lambda t: _set_field(t, "C.pos.nonempty", "assessment.exactProjection", "false")),
    ("flip_rosterExact", lambda t: _set_field(t, "C.extra.key", "assessment.rosterExact", "true")),
    ("flip_fieldsComplete", lambda t: _set_field(t, "C.pos.nonempty", "assessment.fieldsComplete", "false")),
    ("flip_scanComplete", lambda t: _set_field(t, "C.pos.nonempty", "assessment.scanComplete", "false")),
    ("false_typed_key_match", lambda t: _set_field(t, "C.numeric.only", "1.status", "present")),
    ("field_absent_to_present", lambda t: _set_field(t, "C.missing.field", "A.value.outcome", "present")),
    ("null_confusion", lambda t: _set_field(t, "C.present.falsy", "N.v.outcome", "absent")),
    ("false_nontruncated", lambda t: _del_field(t, "C.display.truncated", "A.value.valueTruncated")),
    ("altered_unexpected_count", lambda t: _set_field(t, "C.extra.key", "unexpectedKeyCount", "0")),
    ("altered_unkeyed_count", lambda t: _set_field(t, "C.unkeyed.row", "unkeyedRowCount", "0")),
    ("row_order_swap", lambda t: _swap_rows(t, "C.pos.nonempty", "C.pos.reordered")),
    ("malformed_row", lambda t: _corrupt_field_text(t, "C.pos.nonempty")),
]


def main(argv):
    if len(argv) >= 2 and argv[1] == "--selftest":
        prod_text = open(argv[2], encoding="utf-8").read()
        oracle_text = open(argv[3], encoding="utf-8").read()
        oracle_rows = parse_text(oracle_text)
        base_rows = parse_text(prod_text)
        ok, errs = compare(oracle_rows, base_rows)
        if not ok:
            print("BASE_FAILED (production rows did not match oracle):")
            for e in errs:
                print("  " + e)
            return 2
        print("BASE_PASS")
        rejected_all = True
        for name, mut in PERTURBATIONS:
            try:
                mutated = mut(prod_text)
                rows = parse_text(mutated)
                ok2, errs2 = compare(oracle_rows, rows)
                rejected = not ok2
                reason = (errs2[0] if errs2 else "")
            except ValueError as exc:
                rejected = True
                reason = f"parse error: {exc}"
            if not rejected:
                rejected_all = False
            print(f"PERTURB {name}: {'REJECTED' if rejected else 'NOT_DETECTED'} :: {reason[:90]}")
        print(f"PERTURBATION_CONTROLS={'ALL_REJECTED' if rejected_all else 'FAILED'}")
        return 0 if rejected_all else 3

    oracle_path, prod_path = argv[1], argv[2]
    oracle_rows = parse_text(open(oracle_path, encoding="utf-8").read())
    prod_rows = parse_text(open(prod_path, encoding="utf-8").read())
    ok, errs = compare(oracle_rows, prod_rows)
    observed = len(prod_rows)
    if ok:
        print(f"CORRESPONDENCE_PASS rows_observed={observed} residue=0")
        return 0
    print(f"CORRESPONDENCE_FAIL rows_observed={observed} residue={len(errs)}")
    for e in errs:
        print("  " + e)
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))

