# C3 bounded reopen — ClineMM inbound session API (lineage record)

Trigger: C7 surface.api / surface.web trace. Question: does ClineMM expose an inbound harness session
API at clinemm-current 20a7e051, or only the outbound SSH remote-environment transport recorded in C3?

Finding (committed-object reads at 20a7e051):
- sdk/packages/core/src/hub/server/hub-server-transport.ts (blob 500d9a68e8453bd5709134308dc88db0f6f74836):
  dispatches WebSocket command envelopes; handles client.register / client.unregister (L914, L924) and
  session/run/approval handler families; unregistered connections have no workspace scope (L1074).
- sdk/packages/core/src/hub/server/hub-websocket-server.ts (blob c71a5ddfc433bd09567f6c38d78b22e21b52c452):
  ws WebSocketServer wrapper (REGISTRATION).
- sdk/packages/core/src/hub/server/browser-websocket.ts (blob eaf8de918a9d4e2ff9f6d27402a44dab1251c5cf):
  browser adapter, registered client ids, client.register/enforced authority.
- apps/cline-hub/src/server.ts (startClineHubDashboardServer L82) + server/http.ts (isWebviewRoute L58-81)
  + server/browser-auth.ts (allowedBrowserOrigins/Hosts, isAuthorizedBrowserRequest).

Action taken: only the affected C3 claim dimension (session.remote) was updated with explicit lineage -
one differingDimensions entry appended and two clinemm-current anchors added (hub-server-transport EFFECT,
hub-websocket-server REGISTRATION). Comparison PARTIAL_OVERLAP and intent KEEP are unchanged; prior
anchors/evidence conserved. No remote-service audit, activation, probing or exposure testing was performed.
Remaining C3 correction if any belongs to C3/C8 follow-up, not this cohort.
