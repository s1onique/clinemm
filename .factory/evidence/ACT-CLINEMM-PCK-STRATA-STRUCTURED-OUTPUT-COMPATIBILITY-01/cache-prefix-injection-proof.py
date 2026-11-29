"""
ACT-CLINEMM-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01 -- W3 cache-prefix
question.

================================================================================
WHAT THIS WITNESS MEASURES -- AND WHAT IT DOES NOT
================================================================================

It measures the SERIALIZED MESSAGE ARRAY: `json.dumps(messages)` before and
after the deployed server's `prepare_format` injects the schema directive into
the system message (messages[0]).

It establishes:

  - the INITIAL SYSTEM MESSAGE is modified, and
  - the common prefix of the SERIALIZED MESSAGE ARRAYS,
  - therefore that a server-side schema injection changes the earliest
    SERIALIZED message content.

It does NOT establish:

  - the ACTUAL RENDERED PROMPT or the RENDERED TOKEN SEQUENCE. Rendering is the
    engine/chat-template's job; `json.dumps` is not that rendering. Rendered-
    token prefix equality is NOT_ESTABLISHED by this artifact.
  - ENGINE CACHE RESIDENCY OR REUSE. No engine was loaded, no cache was keyed
    and no request was dispatched. Cache residency and reuse are NOT_EXECUTED
    here and remain under CMP-04's live correlated-capture obligation.

The measured common prefix is a SERIALIZED-CHARACTER count, not a token count.

================================================================================
WHY THE MEASUREMENT IS STILL USEFUL
================================================================================

The injection writes into messages[0] -- the FIRST rendered element -- so no
rendering can place it later than the beginning of the prompt. The witness is
therefore sufficient to show the injection INTERSECTS the earliest prompt
region, and NOT sufficient to quantify a token prefix.

Run from the deployed worktree root.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))

from serve.structured import prepare_format


def common_prefix_len(a: str, b: str) -> int:
    n = min(len(a), len(b))
    i = 0
    while i < n and a[i] == b[i]:
        i += 1
    return i


PARENT_MESSAGES = [
    {"role": "system", "content": "You are a helpful coding assistant."},
    {"role": "user", "content": "Inspect the deployment configuration."},
    {"role": "assistant", "content": "I'll run the commands."},
]


def main() -> int:
    # The ORDINARY parent request: the prefix the provider caches.
    ordinary = [dict(m) for m in PARENT_MESSAGES]

    # The request WITH server-side schema injection (the upstream B route).
    injected, validator = prepare_format(
        {"type": "json_object"},
        [dict(m) for m in PARENT_MESSAGES],
        with_tools=True,
    )
    print("=" * 78)
    print("RENDERED PROMPTS")
    print("=" * 78)
    print("--- ordinary parent (the cached prefix) ---")
    print(json.dumps(ordinary, ensure_ascii=False))
    print()
    print("--- with server-side schema injection ---")
    print(json.dumps(injected, ensure_ascii=False))
    print()
    print("=" * 78)
    print("VERDICT")
    print("=" * 78)
    ordinary_text = json.dumps(ordinary, ensure_ascii=False)
    injected_text = json.dumps(injected, ensure_ascii=False)
    shared = common_prefix_len(ordinary_text, injected_text)
    print(f"validator installed: {validator is not None}")
    print(f"SERIALIZED-MESSAGE common prefix: {shared} characters")
    print(f"serialized ordinary array length: {len(ordinary_text)} characters")
    print(f"serialized injected array length: {len(injected_text)} characters")
    # The system message is the FIRST element of the serialized message array,
    # so a change inside it changes the earliest SERIALIZED content.
    first_system_changed = ordinary[0]["content"] != injected[0]["content"]
    print(
        "initial system message (first serialized element) modified: "
        f"{first_system_changed}"
    )
    print()
    print("SCOPE")
    print("  rendered-token prefix equality: NOT_ESTABLISHED")
    print("  engine cache residency and reuse: NOT_EXECUTED")
    print("  the measured prefix is a SERIALIZED-CHARACTER count, not tokens")
    if first_system_changed:
        print("SERVER_INJECTION_MODIFIES_THE_INITIAL_SYSTEM_MESSAGE")
        return 0
    print("SERVER_INJECTION_LEAVES_THE_INITIAL_SYSTEM_MESSAGE_UNCHANGED")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
