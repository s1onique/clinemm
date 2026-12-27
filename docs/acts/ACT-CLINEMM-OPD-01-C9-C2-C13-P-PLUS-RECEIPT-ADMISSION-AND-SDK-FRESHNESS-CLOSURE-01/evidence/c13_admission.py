#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C13 — C13 admission library (QUALIFICATION-ONLY).

A minimal, closed-contract admission layer that runs AHEAD of the frozen C11
strict comparator and refuses any comparison whose inputs are not the actual
artefacts of a real, trusted invocation on the current committed subject.

It is deliberately NOT a generic receipt service. It checks exactly the fields
this ACT needs and nothing else. It is the answer to the C12 defect where a
caller-chosen JSON plus a caller-chosen generation string were accepted as
proof of execution.

The trusted root is the RUNNER-OWNED INVOCATION CONTEXT (captured at the
process boundaries by run-c13.py). The receipt is a hash-linked attestation
DERIVED from that context; it is never its own authority. Admission re-derives
everything it can independently (git subject, committed blobs, include closure,
on-disk bytes, worktree cleanliness) and cross-checks context <-> receipt <->
disk <-> git.

This is a local controlled-process evidence contract, not an assertion of
cryptographic remote attestation.
"""
import hashlib
import json
import os
import subprocess

SCHEMA_RECEIPT = "c13-admission-receipt-1"
SCHEMA_CONTEXT = "c13-invocation-context-1"
ACT_ID = "ACT-CLINEMM-OPD-01-C9-C2-C13-P-PLUS-RECEIPT-ADMISSION-AND-SDK-FRESHNESS-CLOSURE-01"

V_REL = "tools/formal-verification/verification"
_HEX = set("0123456789abcdef")


def is_sha256(v):
    return isinstance(v, str) and len(v) == 64 and set(v) <= _HEX


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def load_json_strict(path):
    """Duplicate-aware parse BEFORE materialization."""
    def hook(pairs):
        seen = {}
        for k, v in pairs:
            if k in seen:
                raise ValueError("duplicate JSON key %r" % k)
            seen[k] = v
        return seen

    with open(path, encoding="utf-8") as fh:
        return json.load(fh, object_pairs_hook=hook)


def git(root, *args):
    return subprocess.check_output(
        ["git", *args], cwd=root, text=True, stderr=subprocess.DEVNULL
    )


def git_blob_sha256(root, rel):
    """SHA-256 of the COMMITTED bytes of a tracked path at HEAD."""
    raw = subprocess.run(
        ["git", "show", "HEAD:" + rel], cwd=root, capture_output=True,
    )
    if raw.returncode != 0:
        return None
    return hashlib.sha256(raw.stdout).hexdigest()


def canonical_rel(rel):
    """Reject non-canonical / escaping declared paths."""
    if not isinstance(rel, str) or not rel:
        return False
    if rel.startswith("/") or rel.startswith("~") or "\\" in rel:
        return False
    if rel.startswith("./") or "/./" in rel or "/../" in rel or rel.endswith("/.."):
        return False
    if ".." in rel.split("/"):
        return False
    return True


def safe_member_path(root, rel):
    """Absolute path only if it stays inside root and is not a symlink."""
    if not canonical_rel(rel):
        return None
    joined = os.path.join(root, rel)
    if os.path.islink(joined):
        return None
    abs_p = os.path.realpath(joined)
    root_real = os.path.realpath(root)
    if abs_p != root_real and not abs_p.startswith(root_real + os.sep):
        return None
    return abs_p


# ---- FROZEN required source roster (independent of any receipt) -----------
REQUIRED_SOURCE_ROSTER = (
    "/tools/formal-verification/verification/opd01c9c2c12.p-plus-executor-admission-successor.dfy",
    "/tools/formal-verification/verification/opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy",
    "/tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.dfy",
    "/tools/formal-verification/verification/opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy",
    "/tools/formal-verification/verification/opd01c9c2c11.p-plus-correspondence-comparator.ts",
    "/tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.dfy",
    "/tools/formal-verification/verification/opd01c9c2c9.registered-bound-start-successor.harness.dfy",
    "/tools/formal-verification/verification/opd01c9c2c9.correspondence-comparator.ts",
    "/apps/vscode/src/sdk/__tests__/opd01c9c2c11.p-plus-decision-terminal-correspondence.test.ts",
    "/apps/vscode/src/sdk/__tests__/opd01c9c2c9.registered-bound-start-capture.test.ts",
    "/apps/vscode/src/sdk/__tests__/opd01c9c2c8.registered-transport-and-bound-start-correspondence.test.ts",
    "/apps/vscode/src/sdk/__tests__/opd01c9c2c4.p-interaction-correspondence.test.ts",
    "/package.json",
    "/bun.lock",
    "/apps/vscode/package.json",
    "/sdk/packages/core/package.json",
    "/tools/formal-verification/flake.lock",
    "/docs/acts/" + ACT_ID + "/evidence/c13_admission.py",
    "/docs/acts/" + ACT_ID + "/evidence/admit-c13.py",
    "/docs/acts/" + ACT_ID + "/evidence/run-c13.py",
    "/docs/acts/" + ACT_ID + "/evidence/controls-c13.py",
)

INVOKED_HARNESS_ROOTS = (
    "opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy",
    "opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy",
    "opd01c9c2c9.registered-bound-start-successor.harness.dfy",
)

C12_BASELINE_CLOSURE = (
    "opd01c9c2c12.p-plus-executor-admission-successor.harness.dfy",
    "opd01c9c2c12.p-plus-executor-admission-successor.dfy",
    "opd01c9c2c11.p-plus-decision-terminal-successor.dfy",
    "opd01c9c2c9.registered-bound-start-successor.dfy",
    "opd01c9c2c8.registered-bound-start.dfy",
    "opd01c9c2c5.p-ownership.dfy",
    "opd01c9c2c4.p-interaction.dfy",
    "opd01c9c1c10.composed-owner-lifecycle.dfy",
    "opd01c9c1c7.composed-owner-lifecycle.dfy",
    "opd01c9c1c6.composed-owner-lifecycle.dfy",
    "opd01c9c1c5.composed-owner-lifecycle.dfy",
    "opd01c9c1c4.composed-owner-lifecycle.dfy",
    "opd01c9c1.accepted-owner-lifecycle.dfy",
    "opd01c3c8.terminal-admission-atomicity.dfy",
    "opd01c3c3.terminal-application-authority.dfy",
    "opd01c9c2c11.p-plus-decision-terminal-successor.harness.dfy",
)


def _includes(text):
    out = []
    for line in text.splitlines():
        s = line.strip()
        if s.startswith("include "):
            q = s.split('"')
            if len(q) >= 2:
                out.append(q[1])
    return out


def derive_closure(vdir, roots, reasons):
    """Walk include directives recursively from the invoked harness roots.
    Reject missing, aliased (absolute/escaping) members."""
    seen, order = set(), []

    def walk(name, originating):
        if ("/" in name) or name.startswith(".") or ("\\" in name):
            reasons.append(
                "closure include %r from %s is aliased/escaping" % (name, originating)
            )
            return
        if name in seen:
            return
        src = os.path.join(vdir, name)
        if not os.path.isfile(src):
            reasons.append(
                "closure member %s (included by %s) is ABSENT" % (name, originating)
            )
            return
        seen.add(name)
        order.append(name)
        text = open(src, encoding="utf-8").read()
        for inc in _includes(text):
            walk(inc, name)

    for r in roots:
        walk(r, "<root>")
    return order


def expected_participants(vdir, reasons):
    """The EXACT participant set the receipt must declare: frozen roster plus
    the derived include closure."""
    keys = set(p.lstrip("/") for p in REQUIRED_SOURCE_ROSTER)
    closure = derive_closure(vdir, INVOKED_HARNESS_ROOTS, reasons)
    for c in closure:
        keys.add(os.path.join(V_REL, c))
    return keys, closure


RECEIPT_KEYS = frozenset((
    "schemaVersion", "actId", "invocationId", "invocationContextSha256",
    "subjectHead", "subjectTree", "participants", "closure", "artefacts",
    "toolchain", "stepExits", "comparatorArgv", "generationKind",
))
CONTEXT_KEYS = frozenset((
    "schemaVersion", "actId", "invocationId", "subjectHead", "subjectTree",
    "subjectClean", "scratchRoot", "toolchain", "steps", "artefacts",
    "comparatorArgv", "generationKind",
))
PARTICIPANT_KEYS = frozenset(("sha256", "sizeBytes"))
ARTEFACT_KEYS = frozenset((
    "sha256", "sizeBytes",
    "executableName", "executableSha256", "executableSizeBytes",
))
_JS_SUFFIX = (".js", ".mjs", ".cjs")


def _check_closed(obj, allowed, label, reasons):
    got = set(obj.keys())
    missing = sorted(allowed - got)
    extra = sorted(got - allowed)
    if missing:
        reasons.append("%s missing required keys: %s" % (label, ",".join(missing)))
    if extra:
        reasons.append("%s has UNKNOWN/extra keys: %s" % (label, ",".join(extra)))
    return not missing and not extra


def admit(repo_root, receipt_path, context_path, expected_path, observed_path):
    """Return (ok, reasons, info). Fail-closed: any doubt is a refusal.

    The caller is NOT trusted to supply a generation string. The invocation
    identity is derived from the runner-owned context, and the receipt must be
    the hash-linked attestation of that exact context.
    """
    reasons = []
    info = {}
    root = os.path.realpath(repo_root)
    vdir = os.path.join(root, V_REL)

    # ---- 0. strict parse of both documents -------------------------------
    try:
        receipt = load_json_strict(receipt_path)
    except Exception as exc:  # noqa: BLE001
        return False, ["receipt is not valid/unique JSON: %s" % exc], info
    try:
        context = load_json_strict(context_path)
    except Exception as exc:  # noqa: BLE001
        return False, ["invocation context is not valid/unique JSON: %s" % exc], info
    if not isinstance(receipt, dict) or not isinstance(context, dict):
        return False, ["receipt/context must be JSON objects"], info

    # ---- 1. closed, typed schema ----------------------------------------
    _check_closed(receipt, RECEIPT_KEYS, "receipt", reasons)
    _check_closed(context, CONTEXT_KEYS, "context", reasons)
    if receipt.get("schemaVersion") != SCHEMA_RECEIPT:
        reasons.append("receipt.schemaVersion is not %s" % SCHEMA_RECEIPT)
    if context.get("schemaVersion") != SCHEMA_CONTEXT:
        reasons.append("context.schemaVersion is not %s" % SCHEMA_CONTEXT)
    if receipt.get("actId") != ACT_ID or context.get("actId") != ACT_ID:
        reasons.append("receipt/context actId is not the C13 ACT")

    # ---- 2. receipt <-> context hash linkage (the trusted root) ----------
    ctx_sha = sha256_file(context_path)
    if receipt.get("invocationContextSha256") != ctx_sha:
        reasons.append(
            "receipt.invocationContextSha256 does not bind THIS context "
            "(receipt %s != actual %s)" % (receipt.get("invocationContextSha256"), ctx_sha)
        )
    rid = receipt.get("invocationId")
    if not isinstance(rid, str) or len(rid) < 12:
        reasons.append("receipt.invocationId is missing/implausibly short")
    if rid != context.get("invocationId"):
        reasons.append("receipt.invocationId != context.invocationId")
    if receipt.get("generationKind") != context.get("generationKind"):
        reasons.append("receipt.generationKind != context.generationKind")

    # ---- 3. actual committed subject -------------------------------------
    try:
        head = git(root, "rev-parse", "HEAD").strip()
        tree = git(root, "rev-parse", "HEAD^{tree}").strip()
    except subprocess.CalledProcessError:
        return False, ["cannot read git subject"], info
    info["subjectHead"] = head
    info["subjectTree"] = tree
    for label, got, want in (
        ("receipt.subjectHead", receipt.get("subjectHead"), head),
        ("receipt.subjectTree", receipt.get("subjectTree"), tree),
        ("context.subjectHead", context.get("subjectHead"), head),
        ("context.subjectTree", context.get("subjectTree"), tree),
    ):
        if got != want:
            reasons.append("%s %s is not the actual subject %s" % (label, got, want))

    status = git(root, "status", "--porcelain=v1").strip()
    if status:
        reasons.append("worktree is DIRTY (%d porcelain lines)" % len(status.splitlines()))
    if context.get("subjectClean") is not True:
        reasons.append("context.subjectClean is not true")

    # ---- 4. participant roster: exact, no empty/partial/extra -----------
    parts = receipt.get("participants")
    if not isinstance(parts, dict) or not parts:
        reasons.append("receipt.participants is empty or not an object (EMPTY ROSTER rejected)")
        parts = {}
    exp_keys, closure = expected_participants(vdir, reasons)
    declared = set(parts.keys())
    if declared != exp_keys:
        for m in sorted(exp_keys - declared):
            reasons.append("participant roster MISSING required member %s" % m)
        for m in sorted(declared - exp_keys):
            reasons.append("participant roster has UNEXPECTED extra member %s" % m)
    return _admit_rest(root, reasons, info, receipt, context, parts, declared,
                       exp_keys, closure, expected_path, observed_path, rid)


def _admit_rest(root, reasons, info, receipt, context, parts, declared, exp_keys,
                closure, expected_path, observed_path, rid):
    vdir = os.path.join(root, V_REL)

    # ---- 5. each participant: type, canonical path, committed+disk bytes -
    for rel in sorted(declared):
        entry = parts.get(rel)
        if not isinstance(entry, dict) or set(entry.keys()) != PARTICIPANT_KEYS:
            reasons.append("participant %s has a malformed entry" % rel)
            continue
        if not is_sha256(entry.get("sha256")):
            reasons.append("participant %s sha256 is not a hex digest" % rel)
            continue
        size = entry.get("sizeBytes")
        if not isinstance(size, int) or isinstance(size, bool) or size < 0:
            reasons.append("participant %s sizeBytes is not a non-negative int" % rel)
            continue
        abs_p = safe_member_path(root, rel)
        if abs_p is None:
            reasons.append("participant path %r is non-canonical/symlinked/escaping" % rel)
            continue
        if not os.path.isfile(abs_p):
            reasons.append("participant %s is ABSENT on disk" % rel)
            continue
        disk_sha = sha256_file(abs_p)
        disk_size = os.path.getsize(abs_p)
        if disk_sha != entry["sha256"]:
            reasons.append("participant %s disk sha256 != receipt" % rel)
        if disk_size != entry["sizeBytes"]:
            reasons.append("participant %s disk size != receipt" % rel)
        blob_sha = git_blob_sha256(root, rel)
        if blob_sha is None:
            reasons.append("participant %s is NOT tracked at HEAD" % rel)
        elif blob_sha != entry["sha256"]:
            reasons.append("participant %s committed blob != receipt sha256" % rel)

    # ---- 6. derived closure conserved + C12 16-member baseline floor -----
    decl_closure = receipt.get("closure")
    if not isinstance(decl_closure, dict):
        reasons.append("receipt.closure is not an object")
        decl_closure = {}
    if set(decl_closure.keys()) != set(closure):
        reasons.append(
            "receipt.closure does not equal the independently derived closure "
            "(%d declared vs %d derived)" % (len(decl_closure), len(closure))
        )
    if set(C12_BASELINE_CLOSURE) - set(closure):
        reasons.append("derived closure LOST C12 baseline members: %s"
                       % ",".join(sorted(set(C12_BASELINE_CLOSURE) - set(closure))))
    for cname in sorted(closure):
        rel = os.path.join(V_REL, cname)
        want = decl_closure.get(cname)
        abs_p = safe_member_path(root, rel)
        if abs_p is None or not os.path.isfile(abs_p):
            reasons.append("closure member %s is not readable on disk" % cname)
            continue
        disk_sha = sha256_file(abs_p)
        blob_sha = git_blob_sha256(root, rel)
        if want != disk_sha or blob_sha != disk_sha:
            reasons.append(
                "closure member %s is not byte-conserved (receipt=%s disk=%s blob=%s)"
                % (cname, want, disk_sha, blob_sha)
            )

    # ---- 7. artefacts: disk == receipt == context, real JS identity ------
    arts = receipt.get("artefacts")
    if not isinstance(arts, dict) or set(arts.keys()) != frozenset(("expected", "observed")):
        reasons.append("receipt.artefacts must declare exactly 'expected' and 'observed'")
        arts = {}
    ctx_arts = context.get("artefacts")
    if not isinstance(ctx_arts, dict) or set(ctx_arts.keys()) != frozenset(("expected", "observed")):
        reasons.append("context.artefacts must declare exactly 'expected' and 'observed'")
        ctx_arts = {}

    for label, path in (("expected", expected_path), ("observed", observed_path)):
        art = arts.get(label)
        cart = ctx_arts.get(label)
        if not isinstance(art, dict) or set(art.keys()) != ARTEFACT_KEYS:
            reasons.append("receipt artefact %s is malformed" % label)
            continue
        if not isinstance(cart, dict) or set(cart.keys()) != ARTEFACT_KEYS:
            reasons.append("context artefact %s is malformed" % label)
            continue
        if not is_sha256(art.get("sha256")) or not is_sha256(cart.get("sha256")):
            reasons.append("artefact %s sha256 is not a hex digest" % label)
            continue
        if art.get("sha256") != cart.get("sha256"):
            reasons.append("artefact %s receipt sha256 != context sha256 "
                           "(mixed generation / substituted receipt)" % label)
        # every declared artefact field (raw digest, size AND the executable
        # identity: name/sha256/size) must be identical in receipt and context.
        # A receipt that substitutes another SDK executable digest is refused.
        if art != cart:
            reasons.append(
                "artefact %s receipt entry != context entry "
                "(mixed generation / substituted executable identity)" % label)
            for k in sorted(ARTEFACT_KEYS):
                if art.get(k) != cart.get(k):
                    reasons.append("artefact %s field %s: receipt %r != context %r"
                                   % (label, k, art.get(k), cart.get(k)))
        if not os.path.isfile(path):
            reasons.append("%s artefact %s is ABSENT" % (label, path))
            continue
        disk_sha = sha256_file(path)
        if disk_sha != cart.get("sha256"):
            reasons.append(
                "%s artefact on-disk hash %s != the INVOCATION artefact %s "
                "(raw not produced by this invocation)"
                % (label, disk_sha, cart.get("sha256"))
            )
        if os.path.getsize(path) != cart.get("sizeBytes"):
            reasons.append("%s artefact on-disk size != invocation size" % label)
        js_name = cart.get("executableName")
        js_sha = cart.get("executableSha256")
        js_size = cart.get("executableSizeBytes")
        if not isinstance(js_name, str) or not js_name.endswith(_JS_SUFFIX):
            reasons.append("artefact %s declares no real .js executable name" % label)
        if not is_sha256(js_sha):
            reasons.append("artefact %s executableSha256 is not a hex digest" % label)
        if not isinstance(js_size, int) or isinstance(js_size, bool) or js_size <= 0:
            reasons.append("artefact %s executable size is not positive "
                           "(declaration-only/source identity rejected)" % label)
    return _admit_tail(root, reasons, info, receipt, context, closure, declared, rid)


def _admit_tail(root, reasons, info, receipt, context, closure, declared, rid):
    # ---- 8. tool exits must all be zero (no failed build/node/vitest) ----
    exits = receipt.get("stepExits")
    if not isinstance(exits, dict) or not exits:
        reasons.append("receipt.stepExits is empty/not an object")
    else:
        for k, v in sorted(exits.items()):
            if not isinstance(v, int) or isinstance(v, bool):
                reasons.append("step exit %s is not an int" % k)
            elif v != 0:
                reasons.append("step %s exited %s (failed/invalid tool exit)" % (k, v))
    ctx_steps = context.get("steps")
    if not isinstance(ctx_steps, list) or not ctx_steps:
        reasons.append("context.steps is empty/not a list (no invocation provenance)")
    else:
        for st in ctx_steps:
            if not isinstance(st, dict):
                reasons.append("context step entry is malformed")
                continue
            if st.get("exit") != 0:
                reasons.append("context step %s exit is not 0" % st.get("name"))
            if not isinstance(st.get("argv"), list) or not st.get("argv"):
                reasons.append("context step %s has no captured argv" % st.get("name"))

    # ---- 9. comparator argv must be the frozen strict comparator ---------
    ca = receipt.get("comparatorArgv")
    cca = context.get("comparatorArgv")
    if not isinstance(ca, list) or not ca:
        reasons.append("receipt.comparatorArgv is empty")
    if ca != cca:
        reasons.append("receipt.comparatorArgv != context.comparatorArgv")
    if isinstance(ca, list) and not any(
        isinstance(x, str) and x.endswith("opd01c9c2c11.p-plus-correspondence-comparator.ts")
        for x in ca
    ):
        reasons.append("comparatorArgv does not invoke the frozen C11 comparator")

    # ---- 10. toolchain identity must be present and consistent -----------
    tc, ctc = receipt.get("toolchain"), context.get("toolchain")
    if not isinstance(tc, dict) or not tc:
        reasons.append("receipt.toolchain is empty/not an object")
    if tc != ctc:
        reasons.append("receipt.toolchain != context.toolchain")
    if isinstance(tc, dict):
        for need in ("dafnyVersion", "z3Version", "nodeVersion"):
            if not isinstance(tc.get(need), str) or not tc.get(need):
                reasons.append("toolchain.%s is not recorded" % need)

    info["invocationId"] = rid
    info["closureCount"] = len(closure)
    info["participantCount"] = len(declared)
    return (len(reasons) == 0), reasons, info
