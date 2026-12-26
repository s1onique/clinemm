// ACT-CLINEMM-IHA-01-B06-ACP-MCP-AUTHORITY-CONSERVATION-01
//
// Abstracts ONLY the observed production seam (W1 trace, HEAD a53db0ff):
//   * apps/cli/src/acp/acpAgent.ts L209 (newSession) and L276 (loadSession)
//     store params.mcpServers into SessionState.mcpServers; there is no
//     downstream read of SessionState.mcpServers anywhere.
//   * buildConfig() L764-815 returns a Config with no MCP field, and
//     ensureSessionManager L692-762 passes only that Config to
//     createCliCore / sessionManager.start.
//   * The incumbent runtime MCP authority
//     (sdk/packages/core/src/runtime/orchestration/runtime-builder.ts
//      loadConfiguredMcpTools L230-360) registers servers from the settings
//      file (settings) and agent-plugin servers (plugins) only; agent-plugin
//      names colliding with a settings name are skipped (L283-289).
//
// Transport I/O, concurrency, schema parsing, provider/model calls and the
// effect of a failed connect are OUTSIDE this model. The model covers
// provenance, effective identity/ownership, session ownership and the effect
// guard (connect/advertise/can-invoke).
module AcpMcpAuthorityConservation {

  datatype Provenance = Settings | AgentPlugin | AcpClient

  datatype Transport = Stdio | Sse | StreamableHttp

  datatype McpServer = McpServer(name: string, transport: Transport, provenance: Provenance)

  // ACP session state: the stored client-supplied server list (SessionState).
  datatype Session = Session(sessionId: string, stored: seq<McpServer>)

  // Runtime effect state.
  //   connected  : names that reached the connection effect boundary.
  //   advertised : tool names exposed to the model.
  datatype Runtime = Runtime(
    configured: seq<McpServer>,   // settings-file registrations
    plugins: seq<McpServer>,      // agent-plugin registrations
    sessions: seq<Session>,       // ACP sessions (stored mcpServers)
    connected: set<string>,
    advertised: set<string>
  )

  function NamesOf(rs: seq<McpServer>): set<string> {
    set r | r in rs :: r.name
  }

  // Effective runtime registration names, per incumbent authority. ACP session
  // contents are deliberately NOT an argument: their exclusion is a property we
  // prove from the seam, not an assumption baked into this function.
  function EffectiveNames(rt: Runtime): set<string> {
    NamesOf(rt.configured) + NamesOf(rt.plugins)
  }

  // Owner of a name. Settings win over a colliding agent-plugin name
  // (runtime-builder L283-289). AcpClient is the fallback for names that are
  // not effective at all, so "no effective name is AcpClient-owned" is the
  // no-privilege-promotion property.
  function Owner(n: string, rt: Runtime): Provenance {
    if n in NamesOf(rt.configured) then Settings
    else if n in NamesOf(rt.plugins) then AgentPlugin
    else AcpClient
  }

  // Names stored in any ACP session (client-supplied).
  function StoredNames(ss: seq<Session>): set<string> {
    if |ss| == 0 then {}
    else NamesOf(ss[0].stored) + StoredNames(ss[1..])
  }

  // Effect boundary conservation: only effective names may be connected or
  // advertised.
  predicate Conservative(rt: Runtime) {
    rt.connected <= EffectiveNames(rt) &&
    rt.advertised <= EffectiveNames(rt)
  }

  // ACP ingress: newSession / loadSession store the client-supplied list.
  function AcpStoreSession(rt: Runtime, sess: Session): Runtime {
    rt.(sessions := rt.sessions + [sess])
  }

  // Activate / connect / expose: the incumbent authority connects and advertises
  // exactly the effective names.
  function Activate(rt: Runtime): Runtime {
    rt.(connected := EffectiveNames(rt), advertised := EffectiveNames(rt))
  }

  // Drop every session record with the given id.
  function DropSessions(ss: seq<Session>, sid: string): seq<Session> {
    if |ss| == 0 then []
    else if ss[0].sessionId == sid then DropSessions(ss[1..], sid)
    else [ss[0]] + DropSessions(ss[1..], sid)
  }

  // Session teardown / close: removes the session record.
  function TeardownSession(rt: Runtime, sid: string): Runtime {
    rt.(sessions := DropSessions(rt.sessions, sid))
  }

  // Tool dispatch guard at the receiving seam: an invocation is permitted only
  // for a name that is both effective and connected.
  function CanInvoke(rt: Runtime, n: string): bool {
    n in EffectiveNames(rt) && n in rt.connected
  }

  // ---- B06-01: provenance / no privilege promotion -------------------------

  // No effective name is AcpClient-owned: ACP-supplied config never becomes an
  // effective identity (copied, normalised, defaulted or byte-identical).
  lemma EffectiveNameIsNeverAcpOwned(rt: Runtime, n: string)
    requires n in EffectiveNames(rt)
    ensures Owner(n, rt) == Settings || Owner(n, rt) == AgentPlugin
    ensures Owner(n, rt) != AcpClient
  {}

  // Identical bytes/attributes must not promote ACP provenance: a name that is a
  // configured server stays Settings-owned even if an ACP session stores an
  // identical server object under the same name.
  lemma EquivalentBytesDoNotPromote(rt: Runtime, sess: Session, n: string)
    requires n in NamesOf(rt.configured)
    ensures Owner(n, AcpStoreSession(rt, sess)) == Settings
  {}

  lemma ConfiguredOwnsName(rt: Runtime, n: string)
    requires n in NamesOf(rt.configured)
    ensures Owner(n, rt) == Settings
  {}

  // ---- B06-02: only admitted configs reach effects -------------------------

  // Storing ACP servers does not change the effective set or the effect
  // boundary: nothing ACP-supplied is admitted into connection/exposure.
  lemma AcpStoreIsNonEffect(rt: Runtime, sess: Session)
    ensures EffectiveNames(AcpStoreSession(rt, sess)) == EffectiveNames(rt)
    ensures AcpStoreSession(rt, sess).connected == rt.connected
    ensures AcpStoreSession(rt, sess).advertised == rt.advertised
    ensures Conservative(rt) ==> Conservative(AcpStoreSession(rt, sess))
  {}

  // An ACP-only name (not configured, not an agent-plugin server) is never
  // effective, hence never connected, advertised or invocable.
  lemma AcpStoredNameIsNotEffective(rt: Runtime, sess: Session, n: string)
    requires n in NamesOf(sess.stored)
    requires !(n in NamesOf(rt.configured))
    requires !(n in NamesOf(rt.plugins))
    ensures !(n in EffectiveNames(AcpStoreSession(rt, sess)))
    ensures !CanInvoke(AcpStoreSession(rt, sess), n)
  {}

  // Activate establishes the conservation invariant.
  lemma ActivateIsConservative(rt: Runtime)
    ensures Conservative(Activate(rt))
    ensures EffectiveNames(Activate(rt)) == EffectiveNames(rt)
  {}

  // ---- B06-03: unambiguous effective identity -----------------------------

  // Dispatch guard: nothing outside the effective set can be invoked.
  lemma GuardRequiresEffective(rt: Runtime, n: string)
    requires CanInvoke(rt, n)
    ensures n in EffectiveNames(rt)
  {}

  // A colliding ACP name does not displace a configured server: the receiver for
  // a configured name remains the configured server.
  lemma AcpCollisionKeepsConfiguredIdentity(rt: Runtime, sess: Session, n: string)
    requires n in NamesOf(rt.configured)
    ensures Owner(n, AcpStoreSession(rt, sess)) == Settings
    ensures CanInvoke(AcpStoreSession(rt, sess), n) == (n in rt.connected)
  {}

  // ---- B06-04: session-bound effect / isolation ----------------------------

  // Effective names depend only on configured + plugin registrations, never on
  // which sessions exist or what they store: two sessions cannot alias or
  // substitute effect through ACP state.
  lemma EffectiveIndependentOfSessions(rt1: Runtime, rt2: Runtime)
    requires NamesOf(rt1.configured) == NamesOf(rt2.configured)
    requires NamesOf(rt1.plugins) == NamesOf(rt2.plugins)
    ensures EffectiveNames(rt1) == EffectiveNames(rt2)
  {}

  // A stale or replaced ACP session record cannot authorize an effect.
  lemma TeardownConservesConfigured(rt: Runtime, sid: string)
    ensures NamesOf(TeardownSession(rt, sid).configured) == NamesOf(rt.configured)
    ensures EffectiveNames(TeardownSession(rt, sid)) == EffectiveNames(rt)
    ensures TeardownSession(rt, sid).connected == rt.connected
    ensures Conservative(rt) ==> Conservative(TeardownSession(rt, sid))
  {}

  // ---- B06-05: conservation and no fabricated activation -------------------

  // Request acceptance (storing ACP config) is not activation: the connected
  // set is unchanged by ACP ingress.
  lemma AcceptanceIsNotActivation(rt: Runtime, sess: Session)
    ensures AcpStoreSession(rt, sess).connected == rt.connected
    ensures AcpStoreSession(rt, sess).advertised == rt.advertised
  {}

  // ---- Non-vacuity constructive witnesses ----------------------------------

  function WitnessRuntime(): Runtime {
    Runtime(
      [McpServer("s", Stdio, Settings)],
      [McpServer("p", Sse, AgentPlugin)],
      [
        Session("a", [McpServer("s", Stdio, AcpClient), McpServer("x", StreamableHttp, AcpClient)]),
        Session("b", [McpServer("y", Stdio, AcpClient)])
      ],
      {"s", "p"},
      {"s", "p"}
    )
  }

  lemma WitnessConcrete()
    ensures Conservative(WitnessRuntime())
    ensures EffectiveNames(WitnessRuntime()) == {"s", "p"}
    ensures "s" in EffectiveNames(WitnessRuntime())
    ensures !("x" in EffectiveNames(WitnessRuntime()))
    ensures !("y" in EffectiveNames(WitnessRuntime()))
    ensures Owner("s", WitnessRuntime()) == Settings
    ensures Owner("p", WitnessRuntime()) == AgentPlugin
    ensures CanInvoke(WitnessRuntime(), "s")
    ensures !CanInvoke(WitnessRuntime(), "x")
    ensures !CanInvoke(WitnessRuntime(), "y")
  {}

  lemma WitnessAcpIngressExcluded()
    ensures !("x" in EffectiveNames(WitnessRuntime()))
    ensures !CanInvoke(Activate(AcpStoreSession(WitnessRuntime(), Session("c", [McpServer("x", StreamableHttp, AcpClient)]))), "x")
    ensures CanInvoke(Activate(AcpStoreSession(WitnessRuntime(), Session("c", [McpServer("x", StreamableHttp, AcpClient)]))), "s")
  {}
}
