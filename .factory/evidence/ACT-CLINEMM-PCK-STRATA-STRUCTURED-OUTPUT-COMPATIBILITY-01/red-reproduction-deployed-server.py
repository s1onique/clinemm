"""
ACT-CLINEMM-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01 -- W2 RED.

Reproduce the EXACT incompatibility through the REAL deployed Strata server
handler, with a mock engine (no live inference).

The request body is the ACTUAL PCK request shape observed in the live
specimen: the parent's tools array (the prefix-preserving B' route advertises
the parent's visible tool schema) PLUS the qwen-strata-v1 policy's
response_format: {"type": "json_object"}.

Run from the deployed worktree root so `serve` resolves to the DEPLOYED
source revision.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path.cwd()))

from serve.frontend import ChatTemplate
from serve.server import ByteTokenizer, MockEngine, Service, serve

# The parent tool schema the B' route carries (provider-visible triple).
PARENT_TOOLS = [{
    "type": "function",
    "function": {
        "name": "run_commands",
        "description": "Run shell commands.",
        "parameters": {
            "type": "object",
            "properties": {"commands": {"type": "array", "items": {"type": "string"}}},
            "required": ["commands"],
        },
    },
}]

# The qwen-strata-v1 policy's response_format, exactly as it reaches the wire.
POLICY_RESPONSE_FORMAT = {"type": "json_object"}

SYSTEM = "You are a helpful coding assistant."

MESSAGES = [
    {"role": "user", "content": "Inspect the deployment configuration."},
    {"role": "assistant", "content": "I'll run the commands."},
]

REPLY = '{"records": []}'


def main() -> int:
    tok = ByteTokenizer()
    engine = MockEngine(tok, REPLY, max_context=16384)
    svc = Service(engine, tok, ChatTemplate(Path("serve/chat_template.jinja")))
    httpd = serve(svc, port=0)
    base = f"http://127.0.0.1:{httpd.server_address[1]}"
    try:
        import urllib.error
        import urllib.request

        def post(body):
            req = urllib.request.Request(
                base + "/v1/chat/completions",
                data=json.dumps(body).encode(),
                headers={"Content-Type": "application/json"},
            )
            try:
                resp = urllib.request.urlopen(req, timeout=10)
            except urllib.error.HTTPError as err:
                resp = err
            with resp:
                data = resp.read().decode()
                return resp.status, data

        def base_body():
            return {
                "model": "qwen3.8-flash-next-q2_0",
                "messages": MESSAGES,
                "stream": False,
                "max_tokens": 1024,
                "temperature": 0.1,
                "reasoning_effort": "none",
            }

        print("=" * 78)
        print("CASE 1: response_format + client tools  (the live PCK B' shape)")
        print("=" * 78)
        b1 = base_body()
        b1["tools"] = PARENT_TOOLS
        b1["response_format"] = POLICY_RESPONSE_FORMAT
        status, data = post(b1)
        print(f"HTTP {status}")
        print(data[:1200])
        case1_status = status
        case1_body = data

        print()
        print("=" * 78)
        print("CASE 2: response_format WITHOUT tools  (the legacy PCK shape)")
        print("=" * 78)
        b2 = base_body()
        b2["response_format"] = POLICY_RESPONSE_FORMAT
        status2, data2 = post(b2)
        print(f"HTTP {status2}")
        print(data2[:600])

        print()
        print("=" * 78)
        print("CASE 3: client tools WITHOUT response_format")
        print("=" * 78)
        b3 = base_body()
        b3["tools"] = PARENT_TOOLS
        status3, data3 = post(b3)
        print(f"HTTP {status3}")
        print(data3[:600])

        print()
        print("=" * 78)
        print("VERDICT")
        print("=" * 78)
        # ACT-CLINEMM-PCK-STRATA-STRUCTURED-OUTPUT-COMPATIBILITY-01 (terminal
        # correction W3).
        #
        # The terminal predicate is STRENGTHENED. The predecessor accepted any
        # non-200 status whose body merely CONTAINED "not supported", which a
        # 500, a 422 or an unrelated refusal would also satisfy. The predicate
        # below requires the exact observed refusal:
        #
        #   - HTTP 400,
        #   - the exact rejection message the live specimen logged, and
        #   - BOTH positive controls at HTTP 200.
        #
        # A missing positive control is not a reproduction of the
        # INCOMPATIBILITY: it would not distinguish the refused combination
        # from an endpoint that refuses everything.
        EXACT_REJECTION_MESSAGE = (
            "structured response_format with tools/MCP is not supported"
        )
        rejected = case1_status == 400 and EXACT_REJECTION_MESSAGE in case1_body
        legacy_ok = status2 == 200
        tools_only_ok = status3 == 200
        print(f"case1 HTTP status: {case1_status} (required: 400)")
        print(
            "case1 carries the exact rejection message "
            f"{EXACT_REJECTION_MESSAGE!r}: {EXACT_REJECTION_MESSAGE in case1_body}"
        )
        print(f"case2 (response_format only) HTTP 200 control: {legacy_ok}")
        print(f"case3 (tools only) HTTP 200 control: {tools_only_ok}")
        if rejected and legacy_ok and tools_only_ok:
            print("RED_REPRODUCED")
            return 0
        print("RED_NOT_REPRODUCED")
        return 1
    finally:
        httpd.shutdown()
        httpd.server_close()


if __name__ == "__main__":
    raise SystemExit(main())
