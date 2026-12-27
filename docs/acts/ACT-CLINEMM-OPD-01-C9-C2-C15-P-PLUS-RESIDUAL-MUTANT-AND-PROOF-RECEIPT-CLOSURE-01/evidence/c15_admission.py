#!/usr/bin/env python3
"""ACT-CLINEMM-OPD-01-C9-C2-C15 — VERSIONED QUALIFICATION SEAM for the residual
A02c subvariant: STRICT duplicate-key rejection on the consumed SERIALIZED
provenance.

REPRODUCED DEFECT (A02c, omitted from the C14 23-control report). The frozen
C14 offline path loads the receipt/context with ``json.load``, which SILENTLY
COLLAPSES a duplicate typed identity key (last-wins). A serialized context
carrying ``"invocationId"`` twice is therefore never rejected as duplicate
typed AUTHORITY data, even when the JSON hashes agree. Observed by probe:
``STRICT_PARSER=DUPLICATE_JSON_KEYS=['invocationId']`` while the C14
classification never mentioned it.

This is the SMALLEST versioned QUALIFICATION fix at the correct boundary: the
serialized-provenance seam only. It qualifies nothing — the offline path still
cannot qualify and still dispatches ZERO comparators. Nothing in the frozen
C14 module, the production source or any formal model is modified.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
C14 = os.path.abspath(os.path.join(
    HERE, "..", "..",
    "ACT-CLINEMM-OPD-01-C9-C2-C14-P-PLUS-TRUSTED-INVOCATION-AND-FINAL-"
    "QUALIFICATION-CLOSURE-01", "evidence"))
sys.dont_write_bytecode = True
if C14 not in sys.path:
    sys.path.insert(0, C14)
import c14_admission as A  # noqa: E402  (FROZEN predecessor, read-only)


class DuplicateKeyError(ValueError):
    """A serialized authority document repeated a typed key."""


def _strict_pairs(pairs):
    seen, dup = set(), []
    for k, _v in pairs:
        if k in seen:
            dup.append(k)
        seen.add(k)
    if dup:
        raise DuplicateKeyError("DUPLICATE_JSON_KEYS=%s" % sorted(set(dup)))
    return dict(pairs)


def strict_json_load(path):
    """Load serialized provenance REJECTING duplicate typed keys."""
    with open(path, encoding="utf-8") as fh:
        return json.load(fh, object_pairs_hook=_strict_pairs)


def strict_offline_verify(receipt_path, context_path, expected_path,
                          observed_path):
    """Versioned offline seam: reject duplicate typed authority data WHERE
    CONSUMED. Never qualifying, never dispatches a comparator."""
    out = {
        "classification": "HISTORICAL_INTEGRITY_ONLY",
        "qualifying": False,
        "comparatorDispatches": 0,
        "duplicateKeysRejected": False,
        "refusalReasons": [],
        "documents": {},
    }
    for label, p in (("receipt", receipt_path), ("context", context_path)):
        try:
            doc = strict_json_load(p)
            out["documents"][label] = {"parsed": True, "keyCount": len(doc)}
        except DuplicateKeyError as exc:
            out["documents"][label] = {"parsed": False, "error": str(exc)}
            out["duplicateKeysRejected"] = True
            out["refusalReasons"].append("%s: %s" % (label, exc))
        except Exception as exc:  # noqa: BLE001
            out["documents"][label] = {"parsed": False, "error": str(exc)}
            out["refusalReasons"].append("%s: parse error: %s" % (label, exc))
    if not out["duplicateKeysRejected"]:
        # strictly-clean documents: fall through to the frozen predecessor
        out["documents"]["predecessor"] = A.offline_verify(
            receipt_path, context_path, expected_path, observed_path)
    out["refusal"] = ("duplicate serialized authority data is rejected where "
                      "consumed; serialized/offline provenance can never qualify")
    return out
