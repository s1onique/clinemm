#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C12 — the K01..K14 control transforms.

Every transform is applied to the ROWS REGION only (between the observed
BEGIN/END markers) unless it deliberately targets the RAW block (K09). That is
deliberate: a transform that leaks into the RAW_OBSERVATIONS block would be
refused by the early raw-identity gate instead of by the condition the control
is meant to exercise.

The helper reports whether the INTENDED TARGET actually changed, so a control
whose anchor is absent is reported as a no-delta control and never counted as
a satisfied negative.

usage: xform-c12.py <in> <out> <control-id>
prints one line: CHANGED=<yes|no> | <detail>
"""
import json
import sys

BEGIN = "OPD01C9C2C11_OBSERVED_ROWS_BEGIN"
END = "OPD01C9C2C11_OBSERVED_ROWS_END"
RAW_PREFIX = "OPD01C9C2C11_RAW_OBSERVATIONS|"

PREFIX = "opd01c9c2c11:"
ID04 = "C11_POS_04_APPROVAL_RESOLVED_YES_CONSUMED"
ID05 = "C11_POS_05_EXECUTOR_ADMITTED"
ID06 = "C11_POS_06_SAME_RUN_CONTINUATION"


def split_rows(text):
    b = text.index(BEGIN) + len(BEGIN)
    e = text.index(END, b)
    return text[:b], text[b:e], text[e:]


def sub_once(region, old, new):
    if region.count(old) < 1:
        return region, 0
    return region.replace(old, new, 1), 1


def x_rows(text, cid):
    head, region, tail = split_rows(text)
    n = 0
    detail = ""
    if cid == "K01":  # duplicate row id
        region, n = sub_once(region, PREFIX + ID05, PREFIX + ID04)
        detail = "row 05 id rewritten to the row 04 id (duplicate row id)"
    elif cid == "K02":  # missing required row
        keep = [ln for ln in region.split("\n") if ID06 not in ln]
        n = len(region.split("\n")) - len(keep)
        region = "\n".join(keep)
        detail = "the C11_POS_06 row line was removed"
    elif cid == "K03":  # extra row outside the roster
        region = region.rstrip("\n")[:-len("")] + "\n" if False else region
        region = region + PREFIX + "C11_POS_99_EXTRA|status=SNAPSHOT\n"
        n = 1
        detail = "an undeclared extra row C11_POS_99_EXTRA was appended"
    elif cid == "K04":  # wrong roster order: rows 04 and 05 swapped
        lines = region.split("\n")
        out = []
        for ln in lines:
            if ln.startswith(PREFIX + ID04):
                out.append(ln.replace(PREFIX + ID04, PREFIX + "__T4__", 1))
            elif ln.startswith(PREFIX + ID05):
                out.append(ln.replace(PREFIX + ID05, PREFIX + ID04, 1))
            else:
                out.append(ln)
        region = "\n".join(out)
        region, n = sub_once(region, PREFIX + "__T4__", PREFIX + ID05)
        detail = "the row 04 and row 05 identities were swapped (row order defect)"
    elif cid == "K05":  # non-natural type in a nat field
        region, n = sub_once(region, "|gen=2|", "|gen=x|")
        detail = "gen=2 was rewritten to gen=x (non-natural)"
    elif cid == "K06":  # out-of-enum phase value
        region, n = sub_once(region, "|phase=streaming|", "|phase=bogus|")
        detail = "phase=streaming was rewritten to phase=bogus"
    elif cid == "K07":  # duplicate field key
        region, n = sub_once(region, "|gen=2|", "|gen=2|gen=2|")
        detail = "the gen field key was duplicated in one row"
    elif cid == "K08":  # undeclared extra field
        region, n = sub_once(region, "|iterationsStarted=1\n", "|iterationsStarted=1|extra=1\n")
        detail = "an undeclared field |extra=1 was appended to one row"
    elif cid == "K10":  # valid-shaped wrong owner identity
        region, n = sub_once(region, "|ownerOcc=11|", "|ownerOcc=0|")
        detail = "ownerOcc=11 was rewritten to ownerOcc=0"
    elif cid == "K11":  # valid-shaped wrong approval decision
        region, n = sub_once(region, "|approved=yes|", "|approved=no|")
        detail = "approved=yes was rewritten to approved=no"
    elif cid == "K12":  # valid-shaped wrong terminal writer
        region, n = sub_once(
            region,
            "|writer=session-event-turn-complete-resumable-straggler-preserve|",
            "|writer=unknown-legacy-writer|",
        )
        detail = "the terminal writer was replaced by unknown-legacy-writer"
    elif cid == "K13":  # duplicate settlement multiplicity (2)
        region, n = sub_once(region, "|settlements=1|", "|settlements=2|")
        detail = "settlements=1 was rewritten to settlements=2"
    elif cid == "K14":  # zero settlement (floor violation + mismatch)
        region, n = sub_once(region, "|settlements=1|", "|settlements=0|")
        detail = "settlements=1 was rewritten to settlements=0"
    else:
        raise SystemExit("unknown control id " + cid)
    return head + region + tail, n, detail


def x_k09(text):
    """Structured JSON mutation of the ACTUAL RAW_OBSERVATIONS block: set the
    block's approvalRequestId to THAT BLOCK's runId (identity collapse),
    preserving valid JSON and every other byte of the block."""
    lines = text.split("\n")
    hit = None
    for i, ln in enumerate(lines):
        if ln.startswith(RAW_PREFIX):
            hit = i
            break
    if hit is None:
        return text, 0, "RAW_OBSERVATIONS block absent"
    raw = json.loads(lines[hit][len(RAW_PREFIX):])
    run_id = raw.get("runId")
    raw["approvalRequestId"] = run_id
    lines[hit] = RAW_PREFIX + json.dumps(raw, separators=(",", ":"))
    return "\n".join(lines), 1, "approvalRequestId := that block's runId (%r)" % run_id


def main():
    if len(sys.argv) != 4:
        print("usage: xform-c12.py <in> <out> <control-id>")
        return 1
    src, dst, cid = sys.argv[1:4]
    text = open(src, encoding="utf-8").read()
    if cid == "K09":
        out, n, detail = x_k09(text)
    else:
        out, n, detail = x_rows(text, cid)
    changed = out != text
    if changed:
        open(dst, "w", encoding="utf-8").write(out)
    print("CHANGED=%s occurrences=%d | %s" % ("yes" if changed else "no", n, detail))
    return 0


if __name__ == "__main__":
    sys.exit(main())
