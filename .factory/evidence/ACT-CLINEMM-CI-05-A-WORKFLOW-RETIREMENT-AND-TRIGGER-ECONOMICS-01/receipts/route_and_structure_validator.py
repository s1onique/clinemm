#!/usr/bin/env python3
"""ACT-CLINEMM-CI-05-A structural workflow validator + route evaluator.

Structural/semantic validation of the ACTUAL .github/workflows corpus at two
revisions (ENTRY_HEAD and the working tree), plus an event x change-class
route evaluation derived from the parsed definitions (never from a restated
expectation table). Results are STRUCTURAL projections only: no hosted GitHub
decision is observed or simulated.
"""
import json
import os
import re
import subprocess
import sys

import yaml

REPO = "/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm"
WF_DIR = ".github/workflows"


class WL(yaml.SafeLoader):
    """YAML loader that treats `on` as the workflow event key, not a boolean."""


_r = {}
for _k, _v in yaml.SafeLoader.yaml_implicit_resolvers.items():
    _r[_k] = [
        (t, rx)
        for (t, rx) in _v
        if t not in ("tag:yaml.org,2002:bool", "tag:yaml.org,2002:timestamp")
    ]
WL.yaml_implicit_resolvers = _r
WL.add_implicit_resolver(
    "tag:yaml.org,2002:bool",
    re.compile(r"^(?:true|True|TRUE|false|False|FALSE)$"),
    list("tTfF"),
)

KNOWN_EVENTS = {
    "push", "pull_request", "pull_request_target", "workflow_dispatch",
    "workflow_call", "workflow_run", "schedule", "issues", "issue_comment",
    "release", "create", "delete", "repository_dispatch",
}


def git_show(rev, path):
    r = subprocess.run(["git", "-C", REPO, "show", f"{rev}:{path}"],
                       capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def workflow_blobs(rev):
    if rev == "WORKTREE":
        d = os.path.join(REPO, WF_DIR)
        return {n: open(os.path.join(d, n), encoding="utf-8").read()
                for n in sorted(os.listdir(d)) if n.endswith((".yml", ".yaml"))}
    out = subprocess.run(
        ["git", "-C", REPO, "ls-tree", "--name-only", rev, f"{WF_DIR}/"],
        capture_output=True, text=True).stdout
    res = {}
    for p in [x.strip() for x in out.splitlines() if x.strip()]:
        if p.endswith((".yml", ".yaml")):
            t = git_show(rev, p)
            if t is not None:
                res[p.split("/")[-1]] = t
    return res


def events_of(doc):
    on = doc.get("on")
    if on is None:
        return {}
    if isinstance(on, str):
        return {on: {}}
    if isinstance(on, list):
        return {e: {} for e in on}
    if isinstance(on, dict):
        return on
    return {}


def glob_match(path, pattern):
    rx, i = "", 0
    while i < len(pattern):
        c = pattern[i]
        if c == "*":
            if pattern[i:i + 2] == "**":
                rx += ".*"
                i += 2
                continue
            rx += "[^/]*"
        elif c == "?":
            rx += "."
        else:
            rx += re.escape(c)
        i += 1
    return re.match(rx + "$", path) is not None


def resolve_echo_matrix(jobmap, job_id):
    job = jobmap.get(job_id) or {}
    for step in job.get("steps") or []:
        m = re.search(r"matrix=(\[.*?\])\s*>>", step.get("run") or "", re.S)
        if m:
            return json.loads(m.group(1))
    return None


def matrix_cells(job, jobmap, wf_name, problems):
    m = (job.get("strategy") or {}).get("matrix")
    if m is None:
        return 1
    if not isinstance(m, dict):
        problems.append(f"{wf_name}: non-mapping matrix")
        return 1
    inc = m.get("include")
    if isinstance(inc, list):
        return len(inc)
    if isinstance(inc, str):
        for mm in re.finditer(
                r"fromJson\(needs\.([A-Za-z0-9_-]+)\.outputs\.matrix\)", inc):
            r = resolve_echo_matrix(jobmap, mm.group(1))
            if r is not None:
                return len(r)
        problems.append(f"{wf_name}: unresolved matrix expression {inc!r}")
        return 1
    cells = 1
    for v in m.values():
        if isinstance(v, list):
            cells *= len(v)
        elif isinstance(v, str):
            problems.append(f"{wf_name}: unresolved matrix dimension {v!r}")
            return 1
    return cells


def validate(blobs, problems):
    info = {}
    for name, text in sorted(blobs.items()):
        try:
            doc = yaml.load(text, Loader=WL)
        except Exception as exc:
            problems.append(f"{name}: YAML PARSE ERROR: {exc}")
            continue
        if not isinstance(doc, dict):
            problems.append(f"{name}: top-level document is not a mapping")
            continue
        ev = events_of(doc)
        for e in ev:
            if e not in KNOWN_EVENTS:
                problems.append(f"{name}: unknown event key {e!r}")
        jobs = doc.get("jobs") or {}
        if not isinstance(jobs, dict) or not jobs:
            problems.append(f"{name}: no jobs mapping")
            continue
        for jid, job in jobs.items():
            if not isinstance(job, dict):
                problems.append(f"{name}: job {jid} is not a mapping")
                continue
            needs = job.get("needs")
            needs_list = [needs] if isinstance(needs, str) else (needs or [])
            for n in needs_list:
                if n not in jobs:
                    problems.append(f"{name}: job {jid} needs unknown job {n}")
            if "uses" not in job and "runs-on" not in job:
                problems.append(f"{name}: job {jid} has neither runs-on nor uses")
            u = job.get("uses")
            if isinstance(u, str) and u.startswith("./.github/workflows/"):
                target = u[len("./.github/workflows/"):]
                if target not in blobs:
                    problems.append(f"{name}: job {jid} calls missing workflow {u}")
                else:
                    callee = yaml.load(blobs[target], Loader=WL) or {}
                    if "workflow_call" not in events_of(callee):
                        problems.append(
                            f"{name}: job {jid} calls {u} which does not declare workflow_call")
        if text.count("${{") != text.count("}}"):
            problems.append(f"{name}: unbalanced ${{{{ }}}} expression braces")
        info[name] = {
            "name": doc.get("name"),
            "events": sorted(ev.keys()),
            "jobs": list(jobs.keys()),
            "permissions": doc.get("permissions"),
            "secrets": sorted(set(re.findall(r"secrets\.([A-Za-z0-9_]+)", text))),
            "concurrency": doc.get("concurrency"),
            "doc": doc,
        }
    return info


def event_matches(wf, event, branch=None, changed=None):
    ev = events_of(wf["doc"])
    if event not in ev:
        return False
    cfg = ev[event] or {}
    if not isinstance(cfg, dict):
        cfg = {}
    branches = cfg.get("branches")
    if branch and branches and branch not in branches:
        return False
    paths = cfg.get("paths")
    if paths is not None and changed is not None:
        if not any(glob_match(p, pat) for p in changed for pat in paths):
            return False
    ign = cfg.get("paths-ignore")
    if ign is not None and changed is not None:
        if all(any(glob_match(p, pat) for pat in ign) for p in changed):
            return False
    return True


def detect_outputs(info, event, changed):
    doc = info["doc"]
    dc = (doc.get("jobs") or {}).get("detect-changes")
    if not dc:
        return None
    forced_events = set()
    for step in dc.get("steps") or []:
        if step.get("id") == "force":
            cond = str(step.get("if") or "")
            for e in KNOWN_EVENTS:
                if f"github.event_name == '{e}'" in cond:
                    forced_events.add(e)
    outs = dc.get("outputs") or {}
    names = []
    for out_name, expr in outs.items():
        m = re.search(r"steps\.filter\.outputs\.([A-Za-z0-9_]+)", str(expr))
        names.append((out_name, m.group(1) if m else None))
    res = {}
    if event in forced_events:
        for out_name, _ in names:
            res[out_name] = True
        res["_forced"] = True
        return res
    filters = {}
    for step in dc.get("steps") or []:
        if str(step.get("uses", "")).startswith("dorny/paths-filter"):
            raw = (step.get("with") or {}).get("filters") or ""
            try:
                filters = yaml.load(raw, Loader=yaml.SafeLoader) or {}
            except Exception:
                filters = {}
    for out_name, filt_name in names:
        pats = filters.get(filt_name) or []
        res[out_name] = any(glob_match(p, pat) for p in (changed or []) for pat in pats)
    res["_forced"] = False
    return res


def job_selected(job, outs):
    cond = job.get("if")
    if cond is None or isinstance(cond, bool):
        return True if cond is None else cond
    s = str(cond)
    if "needs.detect-changes.outputs." in s and outs is not None:
        for r in re.findall(r"needs\.detect-changes\.outputs\.([A-Za-z0-9_]+)", s):
            if not outs.get(r, False):
                return False
    return True


def evaluate(info, event, branch=None, changed=None):
    rows = {}
    for name, wf in sorted(info.items()):
        if not event_matches(wf, event, branch, changed):
            rows[name] = {"triggered": False, "jobs": []}
            continue
        outs = None
        if event in ("push", "pull_request", "workflow_dispatch", "workflow_call"):
            outs = detect_outputs(wf, event, changed)
        jobmap = wf["doc"].get("jobs") or {}
        jobs = []
        for jid, job in jobmap.items():
            if not isinstance(job, dict):
                continue
            if not job_selected(job, outs):
                continue
            jobs.append((jid, matrix_cells(job, jobmap, name, [])))
        rows[name] = {"triggered": True, "jobs": jobs}
    return rows


def summarize(rows):
    trig = [n for n, r in rows.items() if r["triggered"]]
    njobs = sum(len(r["jobs"]) for r in rows.values() if r["triggered"])
    ncells = sum(c for r in rows.values() if r["triggered"] for _, c in r["jobs"])
    return len(trig), njobs, ncells, sorted(trig)


def main():
    problems = []
    e_info = validate(workflow_blobs(os.environ.get("ENTRY_REV", "60a164ac3875aef7753df8f66a54bcdaf8e9207b")), problems)
    s_info = validate(workflow_blobs("WORKTREE"), problems)

    print("== STRUCTURAL VALIDATION (ENTRY vs SUBJECT) ==")
    print(f"ENTRY workflows={len(e_info)}  SUBJECT workflows={len(s_info)}")
    for name in sorted(set(e_info) | set(s_info)):
        a, b = e_info.get(name), s_info.get(name)
        if a and not b:
            print(f"  {name}: REMOVED at subject (was jobs={a['jobs']})")
        elif b and not a:
            print(f"  {name}: ADDED at subject jobs={b['jobs']}")
        else:
            note = "" if a["jobs"] == b["jobs"] else f" ENTRY jobs were {a['jobs']}"
            print(f"  {name}: events={b['events']} jobs={b['jobs']}{note}")
    print("validation_problems:", len(problems))
    for p in problems:
        print("  -", p)

    print()
    print("== DECLARED JOB COUNTS / SCHEDULED WORKFLOWS ==")
    for label, inf in (("ENTRY", e_info), ("SUBJECT", s_info)):
        print(f"{label}: workflows={len(inf)} declared_jobs={sum(len(w['jobs']) for w in inf.values())}")
        for n, w in sorted(inf.items()):
            if "schedule" in w["events"]:
                print(f"  scheduled {n}: {events_of(w['doc'])['schedule']}")

    print()
    print("== ROUTE MATRIX (evaluated from parsed definitions) ==")
    scen = [
        ("S1 push extension-host src", "push", "main", ["apps/vscode/src/core/x.ts"]),
        ("S2 push sdk package", "push", "main", ["sdk/packages/core/src/index.ts"]),
        ("S3 push elm policy", "push", "main", ["apps/vscode/elm/completion-authority/src/Authority.elm"]),
        ("S4 push workflow file", "push", "main", [".github/workflows/quality-floor.yml"]),
        ("S5 push evidence file", "push", "main", [".factory/evidence/ACT-X/REPORT.md"]),
        ("S6 push prose docs only", "push", "main", ["README.md", "docs/notes.md"]),
        ("S7 push unknown path", "push", "main", ["some/unknown/path.bin"]),
        ("S8 push mixed product+evidence", "push", "main", ["apps/vscode/src/a.ts", ".factory/evidence/x.md"]),
        ("S9 pull_request extension-host src", "pull_request", "main", ["apps/vscode/src/core/x.ts"]),
        ("S10 pull_request unknown path", "pull_request", "main", ["some/unknown/path.bin"]),
        ("S11 schedule", "schedule", None, None),
        ("S12 workflow_dispatch on main", "workflow_dispatch", "main", None),
        ("S13 workflow_call (publisher callee)", "workflow_call", "main", None),
    ]
    for label, event, branch, changed in scen:
        print(f"\n-- {label} --")
        er = evaluate(e_info, event, branch, changed)
        sr = evaluate(s_info, event, branch, changed)
        for kind, rows in (("ENTRY", er), ("SUBJECT", sr)):
            nwf, njobs, ncells, trig = summarize(rows)
            print(f"  {kind}: triggered_workflows={nwf} jobs={njobs} matrix_cells={ncells}")
            print(f"    {', '.join(trig) if trig else '(none)'}")
        diffs = []
        for n in sorted(set(er) | set(sr)):
            a = er.get(n, {"triggered": False, "jobs": []})
            b = sr.get(n, {"triggered": False, "jobs": []})
            if a["triggered"] != b["triggered"] or a["jobs"] != b["jobs"]:
                diffs.append(f"{n}: triggered/jobs {a['triggered']}/{len(a['jobs'])} -> {b['triggered']}/{len(b['jobs'])}")
        print("  DISCRIMINATOR:", "; ".join(diffs) if diffs else "identical")

    print()
    print("== CONCURRENCY / PERMISSION / SECRET-NAME CONSERVATION ==")
    silent = True
    for name in sorted(set(e_info) & set(s_info)):
        if e_info[name]["concurrency"] != s_info[name]["concurrency"]:
            silent = False
            print(f"  {name}: CONCURRENCY CHANGED {e_info[name]['concurrency']!r} -> {s_info[name]['concurrency']!r}")
        if e_info[name]["permissions"] != s_info[name]["permissions"]:
            silent = False
            print(f"  {name}: PERMISSIONS CHANGED {e_info[name]['permissions']!r} -> {s_info[name]['permissions']!r}")
        if e_info[name]["secrets"] != s_info[name]["secrets"]:
            silent = False
            print(f"  {name}: SECRET NAMES CHANGED {e_info[name]['secrets']!r} -> {s_info[name]['secrets']!r}")
    for name in sorted(set(e_info) - set(s_info)):
        print(f"  REMOVED workflow {name}: permissions={e_info[name]['permissions']} secrets={e_info[name]['secrets']}")
        silent = False
    if silent:
        print("  all concurrency/permission/secret-name declarations identical")
    return 0 if not problems else 1


if __name__ == "__main__":
    sys.exit(main())
