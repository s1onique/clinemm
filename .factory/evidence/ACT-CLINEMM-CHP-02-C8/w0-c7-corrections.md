# W0 — bounded correction of C7's three asymmetrical desktop-scope absence claims

C7 marked ClineMM `surface.desktop` REACHABLE_GATED on the experimental Tauri application
(`apps/examples/desktop-app/`) but excluded that application from its three UX negative searches.
The review located contrary pinned sources with real consumer paths at `clinemm-current` 20a7e051.
Each claim is corrected to PARTIAL_OVERLAP with positive ClineMM beta-desktop anchors and a
narrowed host-scope statement. OpenCode evidence is retained; intent is unchanged.
C7's evidence root is preserved byte-for-byte (20/20 manifest OK); this is a successor correction.

## 1. ux.notifications
- Prior claim (C7 disposition `CHP02C7_NOTIFICATIONS_OPENCODE_OS_NATIVE_ACTIONABLE_NO_CLINEMM_NATIVE_COMPLETION_DELIVERY_LOCATED`,
  comparison OPENCODE_ONLY, intent ADOPT): no ClineMM native notification delivery located.
- Contrary positive source (all `apps/examples/desktop-app/`, clinemm-current):
  - `webview/lib/desktop-notifications.ts` blob e219428a3004c8c62e9d532b31871afa286c3bfb — L38-46 defaults
    (taskCompletion/approvalNeeded/questionAsked/sessionError enabled, sound off); L268-310 preference + focus +
    permission gating and native dispatch; L312-341 terminal delivery; L405-457 approval/question handling.
  - `webview/app/page.tsx` blob ff522cd6246bd4fedace62cf2c3976fd8f97ceec — L115 import, L668 mount.
  - `src-tauri/src/main.rs` blob bc6380efda951e16238fe549413aacf2c297217e — L1249-1308 native notification
    (`show_session_notification`, notify_rust, `open-session` action, optional sound); L1713 command registration.
- Successor claim: PARTIAL_OVERLAP; ClineMM REACHABLE_GATED / STATIC_PRODUCTION_PATH in the beta desktop host;
  OpenCode leads on inline choice/answer actions (actions.rs) and per-window NotificationPrefs.
  ClineMM primary VS Code/CLI/hub surfaces remain without located native completion delivery (C7 bounded search,
  unchanged). Intent stays ADOPT (host propagation candidate). Not a live or quality claim.
- New disposition: `CHP02C8_W0_CORRECTED_NOTIFICATIONS_PARTIAL_OVERLAP_CLINEMM_BETA_DESKTOP_NATIVE_DELIVERY`

## 2. ux.dictation
- Prior claim (`CHP02C7_DICTATION_OPENCODE_COMPOSER_MIC_HEX_TRANSCRIPTION_NO_CLINEMM_WIRED_OPERATOR_DICTATION`,
  OPENCODE_ONLY, intent ADAPT): no wired ClineMM operator dictation located.
- Contrary positive source (all `apps/examples/desktop-app/` unless noted, clinemm-current):
  - `webview/components/views/chat/chat-input-bar.tsx` blob 45c6c83f379b20135c9f4728360c622bb7748c40 — L35
    SpeechInput import; L765-862 provider selection + streaming callbacks; L1545-1569 mounted mic when
    `transcriptionTarget` configured.
  - `webview/components/views/settings/voice-input-view.tsx` blob 212c54a892884cc958c39fd724579698b9025c7e —
    L38-138, L162 provider/model transcription settings and description.
  - `webview/app/page.tsx` blob ff522cd6246bd4fedace62cf2c3976fd8f97ceec — L3265 mounts ChatInputBar.
  - existing engine: `sdk/packages/llms/src/transcription.ts` (871da8c5...) and `sdk/packages/llms/src/index.ts` (c4048d09...).
- Successor claim: PARTIAL_OVERLAP; ClineMM REACHABLE_GATED / STATIC_PRODUCTION_PATH in the beta desktop host.
  Composer mic is gated, not default-on recording; no live transcription-quality claim. Primary VS Code webview
  composer and CLI TUI remain without located dictation wiring; hub ai-elements speech-input still unattached.
  Intent stays ADAPT (reuse the transcription utility + desktop affordance on primary surfaces).
- New disposition: `CHP02C8_W0_CORRECTED_DICTATION_PARTIAL_OVERLAP_CLINEMM_BETA_DESKTOP_GATED_COMPOSER_MIC`

## 3. ux.workspace.picker
- Prior claim (`CHP02C7_WORKSPACE_PICKER_OPENCODE_PROJECT_HOME_VS_CLINEMM_HOST_WORKSPACE_AND_CLI_CWD`,
  OPENCODE_ONLY, intent ADOPT): no in-product ClineMM workspace/project picker located.
- Contrary positive source (all `apps/examples/desktop-app/`, clinemm-current):
  - `webview/app/page.tsx` blob ff522cd6246bd4fedace62cf2c3976fd8f97ceec — L1737-1746 history-ordered
    workspaces; L1855-1893 persistence; L2125-2212 switching, validation, directory selection; L3173-3192
    workspace context; L3334 provider mount.
  - `webview/components/views/chat/chat-input-bar.tsx` blob 45c6c83f... — L1760-1768 renders WorkspaceSelector.
  - `webview/components/views/chat/workspace-selector.tsx` blob fd6118ee1d0d2176e5fbdaf86a9e69b15a2c7118 —
    L40, L238, L329-369 listing/search.
  - `sidecar/workspace-picker.ts` blob fa18a081a455c58930e30a72f73a4dbefbcb4d29 — L75 host directory picker.
  - `webview/components/views/chat/welcome-chat.tsx` blob fa46887437ec8999c9f4794f95b0e600f4b67c93 — L490-514 controls.
- Successor claim: PARTIAL_OVERLAP; ClineMM REACHABLE_GATED / STATIC_PRODUCTION_PATH in the beta desktop host.
  ClineMM is a single-host workspace selector + directory picker with persisted history; OpenCode's
  cross-server Home project browser (server health, most-recently-active projects, remote path picker) remains
  distinct. VS Code host folder switching and CLI `--cwd` remain delegation/path flags, not a bundled picker.
  Intent stays ADOPT (host propagation candidate).
- New disposition: `CHP02C8_W0_CORRECTED_WORKSPACE_PICKER_PARTIAL_OVERLAP_CLINEMM_BETA_DESKTOP_WORKSPACE_SELECTOR`

## Mechanical counts
| Metric | C7 baseline | after W0 | after C8 |
| --- | --- | --- | --- |
| canonical IDs | 97 | 97 | 97 |
| UNQUALIFIED | 12 | 12 | 1 |
| PARTIAL_OVERLAP | 69 | 72 | 80 |
| CLINEMM_ONLY | 6 | 6 | 8 |
| OPENCODE_ONLY | 10 | 7 | 8 |
| KEEP intent | 75 | 75 | 84 |
| UNREVIEWED intent | 11 | 11 | 0 |
| ADAPT intent | 6 | 6 | 6 |
| ADOPT intent | 5 | 5 | 7 |
| coverage rows | 22 | 22 | 22 |
