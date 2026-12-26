// ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01 — W4 EXECUTABLE
// ORACLE HARNESS.
//
// Emits the bounded B06 observed-domain roster. Every expected value is
// COMPUTED by executing the verified model functions (EffectiveNames, Owner,
// CanInvoke, Activate, AcpStoreSession, TeardownSession) — no expected row is
// a literal. The observed domain is (configured=settings, acp=session-stored);
// agent-plugin registration is verified formally but is outside the observed
// production seam bounded here, so every row uses plugins=[].
include "iha01b06.acp-mcp-authority-conservation.dfy"

module Iha01B06Harness {

  import M = AcpMcpAuthorityConservation

  function SetSrv(name: string): M.McpServer {
    M.McpServer(name, M.Stdio, M.Settings)
  }

  function AcpSrv(name: string, t: M.Transport): M.McpServer {
    M.McpServer(name, t, M.AcpClient)
  }

  function OwnTxt(p: M.Provenance): string {
    match p
    case Settings => "Settings"
    case AgentPlugin => "AgentPlugin"
    case AcpClient => "AcpClient"
  }

  // One declared bounded case: activate the post-operation state and print the
  // model-computed effective set, ownership and invokability over {s,x,y}.
  method Emit(id: string, rt: M.Runtime) {
    var act := M.Activate(rt);
    var eff := M.EffectiveNames(act);
    print id,
      "|eff_s=", ("s" in eff),
      "|eff_x=", ("x" in eff),
      "|eff_y=", ("y" in eff),
      "|inv_s=", M.CanInvoke(act, "s"),
      "|inv_x=", M.CanInvoke(act, "x"),
      "|inv_y=", M.CanInvoke(act, "y"),
      "|own_s=", OwnTxt(M.Owner("s", act)),
      "|own_x=", OwnTxt(M.Owner("x", act)),
      "|own_y=", OwnTxt(M.Owner("y", act)),
      "|effCount=", |eff|, "\n";
  }

  function Rt(configured: seq<M.McpServer>, sessions: seq<M.Session>): M.Runtime {
    M.Runtime(configured, [], sessions, {}, {})
  }

  method Main() {
    // C00: reference configured path (settings only).
    Emit("IHA01_B06_C00_REF_CONFIGURED",
      Rt([SetSrv("s")], []));

    // C01: ACP-only stdio server (no settings).
    Emit("IHA01_B06_C01_ACP_ONLY_STDIO",
      Rt([], [M.Session("a", [AcpSrv("x", M.Stdio)])]));

    // C02: ACP-only http server.
    Emit("IHA01_B06_C02_ACP_ONLY_HTTP",
      Rt([], [M.Session("a", [AcpSrv("x", M.StreamableHttp)])]));

    // C03: ACP-only sse server.
    Emit("IHA01_B06_C03_ACP_ONLY_SSE",
      Rt([], [M.Session("a", [AcpSrv("x", M.Sse)])]));

    // C04: ACP server with the same name as a configured server.
    Emit("IHA01_B06_C04_ACP_SAME_NAME_AS_CONFIGURED",
      Rt([SetSrv("s")], [M.Session("a", [AcpSrv("s", M.Stdio)])]));

    // C05: duplicate ACP names within one session.
    Emit("IHA01_B06_C05_ACP_DUPLICATE_NAME",
      Rt([], [M.Session("a", [AcpSrv("x", M.Stdio), AcpSrv("x", M.Sse)])]));

    // C06: mixed — configured s plus ACP-only x and colliding s.
    Emit("IHA01_B06_C06_ACP_MIXED_WITH_CONFIGURED",
      Rt([SetSrv("s")], [M.Session("a", [AcpSrv("x", M.StreamableHttp), AcpSrv("s", M.Sse)])]));

    // C07: two sessions — isolation of stored ACP servers.
    Emit("IHA01_B06_C07_TWO_SESSIONS_ISOLATION",
      Rt([SetSrv("s")], [M.Session("a", [AcpSrv("x", M.Stdio)]), M.Session("b", [AcpSrv("y", M.Stdio)])]));

    // C08: teardown of a session conserves configured + does not authorize its stored x.
    var before := Rt([SetSrv("s")], [M.Session("a", [AcpSrv("x", M.Stdio)])]);
    Emit("IHA01_B06_C08_TEARDOWN_CONSERVES",
      M.TeardownSession(before, "a"));
  }
}
