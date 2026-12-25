// Abstracts only the routing prefix of McpHub.ensureSessionConnection.
// A nonempty session id corresponds to JS truthiness at this boundary.
// Acquisition success, transport I/O and concurrency are outside this model.
module McpStaticConnectionRouting {
  datatype Transport = Stdio | Sse | StreamableHttp
  datatype Decision = Missing | Defer | ReuseStatic | AcquireChild

  function Bound(t: Transport, hasSessionTemplate: bool): bool {
    t == Stdio && hasSessionTemplate
  }

  function Route(known: bool, bound: bool, session: bool): Decision {
    if !known then Missing
    else if !session && bound then Defer
    else if !session || !bound then ReuseStatic
    else AcquireChild
  }

  // Historical branch: a session id alone enabled child acquisition,
  // even when the template did not request session ownership.
  function LegacyRoute(known: bool, bound: bool, session: bool, t: Transport): Decision {
    if !known then Missing
    else if !session && bound then Defer
    else if !session then ReuseStatic
    else if t != Stdio then Missing
    else AcquireChild
  }

  lemma CompletePartition(known: bool, t: Transport, template: bool, session: bool)
    ensures (Route(known, Bound(t, template), session) == Missing) <==> !known
    ensures (Route(known, Bound(t, template), session) == Defer) <==> (known && Bound(t, template) && !session)
    ensures (Route(known, Bound(t, template), session) == ReuseStatic) <==> (known && !Bound(t, template))
    ensures (Route(known, Bound(t, template), session) == AcquireChild) <==> (known && Bound(t, template) && session)
  {}

  lemma StaticTransportsAreSessionIndependent(t: Transport, template: bool)
    requires !Bound(t, template)
    ensures Route(true, Bound(t, template), false) == ReuseStatic
    ensures Route(true, Bound(t, template), true) == ReuseStatic
  {}

  lemma RemoteNeverAcquires(t: Transport, template: bool, session: bool)
    requires t != Stdio
    ensures Route(true, Bound(t, template), session) == ReuseStatic
  {}

  lemma BoundOnlyAcquiresWithSession()
    ensures Route(true, Bound(Stdio, true), false) == Defer
    ensures Route(true, Bound(Stdio, true), true) == AcquireChild
  {}

  lemma RegressionWitnesses()
    ensures LegacyRoute(true, false, true, StreamableHttp) == Missing
    ensures LegacyRoute(true, false, true, Sse) == Missing
    ensures LegacyRoute(true, false, true, Stdio) == AcquireChild
    ensures LegacyRoute(true, false, false, Stdio) == ReuseStatic
    ensures Route(true, false, true) == ReuseStatic
  {}
}
