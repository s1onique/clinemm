/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1 — INDEPENDENTLY FROZEN AA QUALIFICATION
 * REQUIREMENTS CONTRACT.
 *
 * This file is the ONE canonical authority for what the AA target MUST cover.
 * It is deliberately written from the parent AA01 obligation, NOT derived from
 * the production-mutant roster or the correspondence roster that happen to be
 * implemented today.
 *
 *   * The REQUIRED proof-family roster (M01–M20, M20b, M21 + M-CAUSAL) is an
 *     independent literal — never `AA01C3C4_PRODUCTION_MUTANT_FAMILIES`.
 *   * The REQUIRED concrete protection roster carries independent property IDs
 *     and the exact proof families each protection discharges.
 *   * The REQUIRED correspondence row roster (P01–P16 + eight controls) and its
 *     required scope subproperties are independent literals.
 *
 * The canonical gate (`vtk-qualify.ts`) and the production-mutant producer
 * (`aa01c3c4c1.production-mutants.ts`) both read THIS contract. Removing a row,
 * family or protection from an implementation roster can therefore never make
 * the contract shrink.
 *
 * A production disposition map explicitly resolves every required protection to
 * one of:
 *   * KILLED_CONCRETE_MUTANT — a real isolated production mutant was killed;
 *   * VERIFIED_ACTUAL_GUARD — a named actual guard with an executed discriminator;
 *   * ABSTRACT_ONLY_EXCLUSION — the contract explicitly permits an abstract-only
 *     exclusion for this protection;
 *   * NOT_ESTABLISHED — nothing yet sustains the protection (fail closed).
 *
 * Source qualification requires ZERO outstanding `NOT_ESTABLISHED` entries.
 */

/** Independent required proof-family roster: M01–M20, M20b, M21 + M-CAUSAL. */
export const AA01C3C4C1_REQUIRED_PROOF_FAMILIES: readonly string[] = [
	"M01",
	"M02",
	"M03",
	"M04",
	"M05",
	"M06",
	"M07",
	"M08",
	"M09",
	"M10",
	"M11",
	"M12",
	"M13",
	"M14",
	"M15",
	"M16",
	"M17",
	"M18",
	"M19",
	"M20",
	"M20b",
	"M21",
	"M-CAUSAL",
]

export interface Aa01RequiredProtection {
	/** Independent required property identity (never a producer variant id). */
	readonly id: string
	/** Exact proof families this protection discharges (may be empty). */
	readonly proofFamilies: readonly string[]
	/** Whether the contract permits an ABSTRACT_ONLY_EXCLUSION for this protection. */
	readonly abstractExclusionPermitted: boolean
	/** Governing production behaviour the protection must establish. */
	readonly requirement: string
}

/**
 * Independent REQUIRED concrete protection roster.
 *
 * Proof-family ownership: each required proof family appears EXACTLY ONCE
 * across the union of `proofFamilies`, so a family can never be double-claimed.
 */
export const AA01C3C4C1_REQUIRED_PROTECTIONS: readonly Aa01RequiredProtection[] = [
	{
		id: "RP-01-CONTEXT-LOSS",
		proofFamilies: ["M01", "M-CAUSAL"],
		abstractExclusionPermitted: false,
		requirement:
			"manual-base host path context loss makes E01-A take the ASK/host_workspace_realpath_authority route with no auto dispatch",
	},
	{
		id: "RP-02-DENY-ABSORPTION",
		proofFamilies: ["M02"],
		abstractExclusionPermitted: false,
		requirement: "hard DENY / invalid hardened plan is absorbing under ALL and refuses before any invocation",
	},
	{
		id: "RP-03-BLOCKED-ASK-SEPARATE",
		proofFamilies: ["M03", "M13", "M21"],
		abstractExclusionPermitted: true,
		requirement:
			"frozen separate nonwaivable BlockedAsk/ESatisfy/residual contract; abstract-only exclusion only if no distinct production ingress, with adjacent hard-deny/positive/refusal controls",
	},
	{
		id: "RP-04-RESPONSE-IDENTITY",
		proofFamilies: ["M04", "M14", "M17", "M20"],
		abstractExclusionPermitted: false,
		requirement: "stale/foreign approval and rejection, owner/epoch/revision/response identity",
	},
	{
		id: "RP-05-OWN-RESPONSE-COALESCING",
		proofFamilies: ["M05", "M15"],
		abstractExclusionPermitted: false,
		requirement: "duplicate/replayed own response or same-occurrence re-admission settles at most once",
	},
	{
		id: "RP-06-PRE-ADMISSION-REVOCATION",
		proofFamilies: ["M06"],
		abstractExclusionPermitted: false,
		requirement: "pre-admission revocation and owner/cancel invalidation withdraw authority",
	},
	{
		id: "RP-07-AUTO-GRANT-NO-PENDING",
		proofFamilies: ["M07"],
		abstractExclusionPermitted: false,
		requirement: "auto-grant never manufactures its own pending; allow path short-circuits",
	},
	{
		id: "RP-08-PENDING-CONSERVATION",
		proofFamilies: ["M08"],
		abstractExclusionPermitted: false,
		requirement: "an unrelated lawful pending is not cleared by another eligible occurrence or terminal wake",
	},
	{
		id: "RP-09-DISTINCT-SAME-TEXT",
		proofFamilies: ["M09"],
		abstractExclusionPermitted: false,
		requirement: "distinct same-text occurrences are coalesced by identity, never by command text",
	},
	{
		id: "RP-10-PATH-FACTS",
		proofFamilies: ["M10", "M18"],
		abstractExclusionPermitted: false,
		requirement:
			"missing/outside/symlink/invalid/substituted path facts (operand/root/cwd) fail closed, never grant or broaden",
	},
	{
		id: "RP-11-NO-SETTLEMENT-REVIVAL",
		proofFamilies: ["M11", "M12"],
		abstractExclusionPermitted: false,
		requirement: "matching NO settles rejected and a later YES does not revive a settled rejection",
	},
	{
		id: "RP-12-STABLE-KEY-SUBSTITUTION",
		proofFamilies: ["M16"],
		abstractExclusionPermitted: false,
		requirement: "substitution under a stable occurrence key is refused by the source-derived immutable binding",
	},
	{
		id: "RP-13-PUBLICATION-IDENTITY",
		proofFamilies: ["M19"],
		abstractExclusionPermitted: false,
		requirement: "stale/foreign publication cannot originate a grant or mask an authoritative pending",
	},
	{
		id: "RP-14-FRESH-OCCURRENCE-ADMISSIBLE",
		proofFamilies: ["M20b"],
		abstractExclusionPermitted: false,
		requirement: "a legitimate fresh occurrence after an earlier matching rejection stays admissible",
	},
	{
		id: "RP-15-SEATBELT-OBLIGATION",
		proofFamilies: [],
		abstractExclusionPermitted: false,
		requirement:
			"runtime-issued mandatorySeatbeltExecution is consumed by the real manager; unavailable sandbox gate and prepare failure are fail-closed (S01/S02/S03)",
	},
	{
		id: "RP-16-CREATE-ONLY-ROOT",
		proofFamilies: [],
		abstractExclusionPermitted: false,
		requirement:
			"create-only per-command root/capability does not leak and forged model fields are not trusted (S04d/MKT-3, S04b/X14-4d)",
	},
	{
		id: "RP-17-HARDENED-PLAN",
		proofFamilies: [],
		abstractExclusionPermitted: false,
		requirement: "a required hardened plan is not dropped and raw input is not substituted (X04-1/X04-2/X04-3)",
	},
	{
		id: "RP-18-TEMP-READER-SNAPSHOT",
		proofFamilies: [],
		abstractExclusionPermitted: false,
		requirement: "stale or mixed temp reader snapshots and missing/invalid roots fail closed (T04/T02)",
	},
	{
		id: "RP-19-PARSER-FALLBACK",
		proofFamilies: [],
		abstractExclusionPermitted: false,
		requirement:
			"parser fallback or invalid provenance never escalates and a valid parser route preserves the hardened plan (X14-3b/c/be, X14-3d)",
	},
]

/** Exact required correspondence row roster: P01–P16 + eight auxiliary controls. */
export const AA01C3C4C1_REQUIRED_ROW_IDS: readonly string[] = [
	"P01",
	"P02",
	"P03",
	"P04",
	"P05",
	"P06",
	"P07",
	"P08",
	"P09",
	"P10",
	"P11",
	"P12",
	"P13",
	"P14",
	"P15",
	"P16",
]

export const AA01C3C4C1_REQUIRED_CONTROL_IDS: readonly string[] = [
	"C-SAFE-ONLY",
	"C-MANUAL-NO-OVERRIDE",
	"C-DENY",
	"C-SEATBELT",
	"C-PATH-MISSING",
	"C-PATH-OUTSIDE",
	"C-MKTEMP-EVIDENCE-SCOPE",
	"C-BASELINE",
]

export interface Aa01RequiredSubproperty {
	readonly id: string
	readonly row: string
	readonly requirement: string
}

/**
 * Required scope subproperties the correspondence roster must carry. These are
 * the non-vacuous scope closures the parent AA01 obligation named explicitly;
 * a row may not be satisfied by a looser prefix alone.
 */
export const AA01C3C4C1_REQUIRED_SUBPROPERTIES: readonly Aa01RequiredSubproperty[] = [
	{
		id: "SP-X14-3D-REAL-PARSER",
		row: "P14",
		requirement: "pinned V3 parser-helper output produced for exact benign command bytes with real artifact identity",
	},
	{
		id: "SP-S02-BARRIER",
		row: "C-SEATBELT",
		requirement: "deterministic barrier after authorization and before real manager consumption changes sandbox availability",
	},
	{
		id: "SP-MKT-ROOT-DOWNSTREAM",
		row: "C-MKTEMP-EVIDENCE-SCOPE",
		requirement: "raw getconf-root fallback is driven through actual downstream backend/profile validation",
	},
	{
		id: "SP-AUTO-IDENTITY-ORDER",
		row: "P09",
		requirement: "real source-owned ordering identity (owner/session/epoch/toolCallId/operation/dispatch) with inverse order",
	},
	{
		id: "SP-QUEUE-PROJECTION-JOIN",
		row: "P15",
		requirement: "actual job/owner/prompt/run/provider/occurrence join across queue, wake and committed UI projection",
	},
	{
		id: "SP-P06-A2-A7-SCOPE",
		row: "P06",
		requirement: "exact assumptions and actual guards conserved for A2/A7/P06 with source-held evidence and scope labels",
	},
]

export type Aa01ProductionDispositionClass =
	| "KILLED_CONCRETE_MUTANT"
	| "VERIFIED_ACTUAL_GUARD"
	| "ABSTRACT_ONLY_EXCLUSION"
	| "NOT_ESTABLISHED"

export interface Aa01ProductionDisposition {
	/** Required protection identity (must equal one entry of REQUIRED_PROTECTIONS). */
	readonly protection: string
	readonly disposition: Aa01ProductionDispositionClass
	/** Registered production-variant ids contributing executed evidence (KILLED only). */
	readonly variants: readonly string[]
	/** Named executed case/witness identities or exclusion justification. */
	readonly evidence: string
}

/**
 * PRODUCTION DISPOSITION MAP.
 *
 * Every REQUIRED protection appears exactly once. The map resolves each
 * protection to the strongest disposition actually sustained by executed
 * evidence today. It is fail-closed: an unresolved protection is
 * NOT_ESTABLISHED and blocks source qualification.
 *
 * Initially this records the honest state inherited from ACT-CLINEMM-VTK-AA-01-
 * C3-C4 (six concrete variants). W1 raises entries as real isolated mutations
 * are executed and killed.
 */
export const AA01C3C4C1_PRODUCTION_DISPOSITIONS: readonly Aa01ProductionDisposition[] = [
	{
		protection: "RP-01-CONTEXT-LOSS",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M01"],
		evidence: "E01-A manual-base host path context-loss mutation",
	},
	{
		protection: "RP-02-DENY-ABSORPTION",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M02"],
		evidence: "P04-A/C-DENY-A hard-veto short-circuit mutation",
	},
	{
		protection: "RP-03-BLOCKED-ASK-SEPARATE",
		disposition: "ABSTRACT_ONLY_EXCLUSION",
		variants: [],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1 (W1). ABSTRACT_ONLY_EXCLUSION under the frozen contract's own condition (abstract-only exclusion only if no distinct production ingress, with adjacent hard-deny/positive/refusal controls). Permitted for this protection (abstractExclusionPermitted: true); it is NOT a concrete-mutant kill, NOT removal of the M03/M13/M21 proof-family obligations, and NOT an assertion that a separate-authority feature exists.\n\nSOURCE-DOMAIN INVENTORY (current source, reviewed paths + typed consumers): grep of BlockedAsk|ESatisfy over apps/vscode/src, sdk/packages, src returns ZERO production hits; the symbols exist only in the frozen Dafny model tools/formal-verification/verification/aa01.auto-approval-authority.dfy (sha256 31a00ddc5a5f16e52c0cfe46e1e7b3bb39eed4dd111b9d0028bd25b6597d1ac3, unchanged) and in the model's mutant script tools/formal-verification/verification/aa01.mutants.ts. The REAL selected command-authority path carries only three reachable decision classes: the canonical typed command-policy lattice in sdk/packages/core/src/runtime/command-policy/command-policy.ts (CommandDecision kind allow|ask|deny) consumed by apps/vscode/src/sdk/sdk-tool-policies.ts evaluateCommandToolApprovalWithPlan (decision kinds deny execution_plan_invalid / host_hard_deny, allow host_mode_all / host_mode_safe_only_rule / risk_v2_structured_promotion, ask host_mode_manual / risk_hard_floor), the coordinator pending/settle path apps/vscode/src/sdk/sdk-interaction-coordinator.ts resolvePendingToolApproval (mintApprovalRequestId + approvalRequestIdentityMatches occurrence-bound consume; messageResponse never settles), and the executor-side typed obligation apps/vscode/src/sdk/command-job-manager.ts (mandatorySeatbeltExecutionOnContext -> seatbelt-required-but-unavailable / sandbox-unavailable / sandbox-prepare-failed refusal, zero host-shell fallback). Operator ingress is the ordinary webview ask response (apps/vscode/src/core/controller/task/askResponse.ts -> ClineAskResponse yesButtonClicked|noButtonClicked|messageResponse) which can ONLY settle an own identity-matched pending occurrence (own YES = one admission; NO = zero; foreign/stale/malformed = inert). NO distinct nonwaivable separate operator satisfaction transition (a production analogue of BlockedAsk/ESatisfy with a residual-ordinary re-admission) is reachable from any production input; none was fabricated.\n\nADJACENT CONTROLS EXECUTED AT SUBJECT 046fd4053ae7d80f75058cf59fd6eb9f4283dea6 / 030fc1a28ed91f835ab4eebd9507770fa5154023 (raw report .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C6-C1/W1-RP03/c5-execution-constraint-authority.report.json, 51 tests / 51 passed / 0 failed / 0 pending / 0 todo, zero-skip): X04-4/S04a hard DENY absorbing under bound ALL with model hint, ordinary YES inert, 0 admissions and 0 downstream effects; X04-3a/X04-3b/S04c genuine manual ASK retains the plan, matching NO -> 0 admissions, own YES -> exactly 1 admission, foreign/stale response inert; S04b/X14-4d forged model authority metadata refused by the actual schema/runtime, host facts win, missing/outside operands never auto-granted; SP-S02-BARRIER/S02/S03a/S03b availability change after authorization and backend absent/prepare-throw keep the mandatory obligation and refuse with 0 supervisors and no host-shell fallback (lawful positive control admits/prepares once); X14-4a/b/c deliberate operand/root/cwd substitution fail closed; T02/T03/T04 temp-root expiry/fresh-read/single-snapshot. Full machine integration (M03/M13/M21 proof-family wiring) belongs to the next canonical-join ACT.",
	},
	{
		protection: "RP-04-RESPONSE-IDENTITY",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M04", "PM-M04-NO"],
		evidence:
			"source mutant approvalRequestIdentityMatches always-true (fresh membersec identity equality) killed at designated R16-2 (stale YES while B pending: R16_STALE_YES_CLEARED_FRESH_PENDING_B) and R16-3 (stale NO while B pending: R16_STALE_NO_CLEARED_FRESH_PENDING_B); same mutant also fails the foreign/no-slot identity cases ID-FOREIGN, ID-MISSING in the raw report. One source mutation, two designated runs.",
	},
	{
		protection: "RP-05-OWN-RESPONSE-COALESCING",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M05"],
		evidence:
			"source mutant settlement no longer clears the pending occurrence slot killed at designated A09-3 (A09_3_SETTLED_OCCURRENCE_SLOT_STILL_LIVE); adjacent same-key re-entry A09-1/A09-2 also fail in the raw report. PROSE CORRECTION (ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1): A09-8 PASSED under PM-M05 in the historic b1run1 raw report; it is a same-key duplicate positive control and is NOT claimed as an RP-05 mutant kill. Historic receipt scope: ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C1 b1run1, subset {PM-M04, PM-M04-NO, PM-M05}, scoped replay accepted 0d25cbfd733db28641af464b90de1d5831fdfffb4b3dc09ec37fd959fcc3b4bf; not re-executed here.",
	},
	{
		protection: "RP-06-PRE-ADMISSION-REVOCATION",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M06", "PM-M06-ADMISSION", "PM-M06-ABA"],
		evidence:
			"Historic: R11-P4b post-evaluation owner/epoch fence mutation (PM-M06 original kill, conserved). ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1 run c3c4run2 (subject a79237825a9a636580e60af5d1f601365625f64c / 15c570eae5be93f21717ff9fc9c9adca8f39f93b, source-bound apps/vscode/vitest.config.aa01-agents-source.ts, owned detached worktree): PM-M06 (same bytes as the historic M06 edit, re-designated to the composed guard occurrence) killed at R11-P5f (RP06_BASE_AUTO_OWNER_INVALIDATED_ADMISSION: expected 1 to be 0); PM-M06-ADMISSION (synchronous admissionRevalidation consumption bypass in sdk/packages/agents/src/agent-runtime.ts) killed at designated R11-P5a (RP06_LATE_REVOKE_STALE_ADMISSION: expected 1 to be 0); PM-M06-ABA (owner generation equality comparison bypass in apps/vscode/src/sdk/sdk-interaction-coordinator.ts) killed at designated R11-P5d (RP06_ABA_STALE_ADMISSION: expected 1 to be 0); baseline and restore R11-P5 suite 6/6 zero-skip PASS; scoped canonical replay accepted 3b8b4614920f9f6694a9d69ba45fb7cbba1f1ecd39009442c5cd5ab21fda4504. Note: PM-M06 is NOT_KILLED on the historic R11-P4b case under the current source-bound composition because the composed admission guard subsumes that branch; the historic kill is conserved as historical evidence and PM-M06 is re-designated to the composed-guard witness R11-P5f. SCOPE actual SP-AUTO-IDENTITY-ORDER executed receipt for this cohort (cases SP-AIO-1..6, receipt sha256 96f2f74874b410ea34975573e51b6b547b3fd91e156a3886c642ace4885605a4, subject a79237825a9a636580e60af5d1f601365625f64c / 15c570eae5be93f21717ff9fc9c9adca8f39f93b) is recorded separately in .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C3-C1/w2-sp-identity-order/; full AA01 guard remains fail closed on outstanding protections/families/subproperties and RP-14 M20b machine-joined guard integration remains outstanding.",
	},
	{
		protection: "RP-07-AUTO-GRANT-NO-PENDING",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M07"],
		evidence: "E01-A auto-grant short-circuit mutation",
	},
	{
		protection: "RP-08-PENDING-CONSERVATION",
		disposition: "VERIFIED_ACTUAL_GUARD",
		variants: [],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2 run rp08run1 (subject 36038deea02fa56e39b1253df515b289a3940336 / b7b23b4dd8550bb7b97857b6f76931e2405e92c0; test-side witness only, production source unchanged). No single concrete PM-M08 transformation produces an actual reachable M08 violation. GOVERNING ACTUAL GUARDS (committed source): LocalRuntimeHost.runTurn resolvedDelivery = input.delivery ?? (session.interactive && !canStartRun ? 'queue' : undefined) then enqueue+return (apps/vscode → sdk/packages/core/src/runtime/host/local-runtime-host.ts sha256 6c8b64582c08b64a7be8b39ad0b4fc8df18ebf96acd4dc36c223639e6f15043a, L2556-2560/L2584-2599); PendingPromptsController.scheduleDrain/drain refuse on !session.agent.canStartRun() (sdk/packages/core/src/runtime/turn-queue/pending-prompt-service.ts sha256 dab15f6229d32d324874355c400b46d686598a5491a310c50c965999d885a420, L712-724/L726-734, requeueFront catch L855-858); AgentRuntime.execute refuses a second concurrent run ('Agent runtime is already running', sdk/packages/agents/src/agent-runtime.ts sha256 d8597bd9a74e1de97a7346b2b4c9fa89b8d05feb269a8dc33f7a69a4fa17476f, L6933-6935); SdkInteractionCoordinator.settle is identity-bound (approvalRequestIdentityMatches refusal leaves the pending slot untouched; only the matched pending slot is cleared — apps/vscode/src/sdk/sdk-interaction-coordinator.ts sha256 40c2170714a8f22a62cac191f46c1699a4daf8edf5971f7f6b233fc8fffca845, L883-884/L1185-1199); the terminal-wake CB-1 applicability branch manufactures no marker and never writes the pending slot (apps/vscode/src/sdk/sdk-session-event-coordinator.ts sha256 89a78d1b7f509b07e6eb01fa6e0a13962cc8093b7716ff7a8a5fbb8bc1651520, L2039-2041). MASKING: a competing occurrence reaching its own pending would have to defeat resolvedDelivery AND both scheduleDrain/drain canStartRun guards AND the runtime single-run refusal in sequence; a mutation of one changes queued-vs-rejected busy input or records an early claim that is requeued and triggers the runtime exception — NOT an M08 pending violation (masked/irrelevant mutant = NOT_KILLED, not a concrete kill). EXECUTED JOINED WITNESS on the authentic host queue + ACTUAL SdkSessionEventCoordinator (apps/vscode/src/sdk/__tests__/act-clinemm-vtk-aa-01-c3-c3-c4-c1.authentic-queue-consumption.host.test.ts sha256 c6704771fcf450eb7c92c9ff8d875f0c8f9cf465aa53abe98d4fdf5a052c74e4 under apps/vscode/vitest.config.aa01c3c3c4c1.ts sha256 6d51d27f7d6fdc3a7873e1c610f14fb2d1ee11d87a2674da4d285a3c4a3fa378): RP08-1 (M manual pending; J clean terminal wake through real manager/receipt/compiled-Elm consumption + real terminal ingress; competing ordinary X through the real same-owner ingress; matching bound M YES; post-settlement drain J then X; fresh A with own approvalRequestId, stale-token refusal and own YES) and RP08-2 (bound NO control: M at zero admissions, queued entries still execute after lawful settlement). Named assertions: RP08_OWNED_PENDING_IDENTITY_CONSERVED, RP08_NO_PRESETTLEMENT_COMPETING_ADMISSION (pre-settlement claimed 0 / dispatched 0 / runtimeTurnsStarted 1 / mAdmissions 0 / executorInvocations 0), RP08_OWNED_M_SETTLEMENT_CARDINALITY (YES 1 / NO 0), RP08_FRESH_POST_SETTLEMENT_ADMISSION (fresh A admitted once under its own identity, 2 executor entries total in RP08-1). Raw zero-skip report rp08-witness-report.json (12 total, 12 passed, 0 failed, 0 pending, 0 todo); ordered event artifact rp08-event-artifact.json; local guard receipt rp08-actual-guard-receipt.json in .factory/evidence/ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C3-C2/. LIMIT: RP-08 is a VERIFIED_ACTUAL_GUARD disposition with an executed positive and NO control, NOT a killed concrete mutant; the dedicated-config suite could not be bound to the incumbent isolated producer without an unbounded harness change, so the M08 mutant/receipt join remains unresolved and the full AA01 guard still fails closed on outstanding protections/families and machine-joined guard-receipt integration.",
	},
	{
		protection: "RP-09-DISTINCT-SAME-TEXT",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M09"],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C1 run m09run1 (subject 6cb719d755530a1f71550781006cf35fe0379bda / 3beb3bc630cd5984b22e0699633228eb6d85271e): isolated source mutant of sdk/packages/agents/src/agent-runtime.ts complete-tool-call occurrence key selection (toolCallId identity) replaced by input-text coalescing, bound to the OWNED worktree source via apps/vscode/vitest.config.aa01-agents-source.ts + raw Vite loader trace, killed at designated A09-9 (RP09_SAME_STREAM_DISTINCT_OCCURRENCE_COUNT: expected 1 to be 2); baseline and restored P09 suite 10/10 PASS; scoped canonical replay accepted 3d0648bcef1e2298d5589420cb83d07ab25f0edba5ce32b8e593652acc4b3186.",
	},
	{
		protection: "RP-10-PATH-FACTS",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M10", "PM-M18"],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 (W1/W3 conservation at the new subject). Combined campaign run c1run3 at subject 60401eb5817b52e63fb7213d41de2b9da3304993 / c881c775e66d0175a7a95ecebc5452536568343e (source-bound apps/vscode/vitest.config.aa01-agents-source.ts, owned detached worktree .worktrees/aa01c3c4-pm-c1run3, raw loader traces): baseline 49/49 zero-skip PASS. PM-M10 (operand identity binding disabled in sdk/packages/core/src/runtime/command-policy/command-policy.ts, original 808e64fab265958d8fbaa9ab8e049b370e724ad8371f0020f3b1de6449627cc9 / mutant 9d64496d6853b1ff9a4ab0b104b009e43d8e855c8bc4b1eb708e4fc492e7cce9) KILLED at designated X14-4a (X14_4A_OPERAND_SUBSTITUTION_MUST_NOT_GRANT: expected true to be false); PM-M18 (canonical root identity binding disabled, original 808e64fa… / mutant 92aa80176faab43c72832c576c6d7894d52f90c105c6f9bc20bedd12a6e83768) KILLED at designated X14-4b (X14_4B_ROOT_SUBSTITUTION_MUST_NOT_GRANT: expected true to be false); restore 49/49 zero-skip PASS, SOURCE_CONSERVED original. Raw role=source trace hashes verified per phase by verify-c1run3-core-traces.ts (command-policy.ts original 808e64fa in baseline/restore/PM-M18/RP19 phases and 9d64496d / 92aa8017 in the M10 / M18 phases; all inside the owned worktree, escape only at main-repo dist). Scoped canonical replay of the genuine receipt/detail through validateAa01GateReceipt accepted ade10b10ce2ebb9df8062e7159bb6423b0fd431042bcbe3db906388d49a36fd6 for subset {PM-M10,PM-M18,PM-RP19} with invocation-supplied subject HEAD/TREE/run id. Both are earned local KILLED_CONCRETE_MUTANT and exact-current-subject CONSERVATION of the predecessor RP-10 kills (predecessor pm-rp10-run1 accepted db7c833277122e97a3aa26c8b41cd904c35c10b46f64f50931d522c36309061c), not newly discovered kills. LIMIT: full AA target still fails closed on outstanding required proof families and unresolved protections.",
	},
	{
		protection: "RP-11-NO-SETTLEMENT-REVIVAL",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M11", "PM-M12"],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 run c2run1 (subject 6bfd41fcd9507bb0da97fdfc6f17873e385b7844 / c25e452f748309df6738f31104d6acba0f8023cc). FIRST-REJECTION part: incumbent PM-M11 (coordinator matching-NO treated as approval) killed at designated E01-A-NEG in the unbound E01A suite (executor called once instead of zero). LATER-REVIVAL part: isolated mutant PM-M12 of apps/vscode/src/sdk/sdk-followup-coordinator.ts (sha256 7c67e423dc8953ec09a87b7609af5be7d9f4bfa31ecd2107865d2b0403382156) disables the consumed no-op route guard for a bound approval decision that settled nothing (no live pending slot), so a delayed bound YES(A)/NO(A) falls through into generic follow-up queueing; killed at designated A09-10 with named assertion RP11_STALE_BOUND_RESPONSE_ROUTE: expected 3 to be +0 (queuedFollowUps grew from 0 to 3 while rejected A stayed at zero admissions and zero executor invocations). P09 suite source-bound to the owned-worktree @cline/agents source (baseline and restore 13/13 PASS zero skips); scoped canonical replay accepted a49b1db64865ee7b5a6fa5420a857918287dbf5f904f36fb7b1b420202b66e8d. PM-M05 (settlement slot not cleared) and PM-M09 (stream occurrence key) were run in the same cohort as RP-09/RP-05 conservation controls only; PM-M05 is NOT claimed as a kill of A09-10.",
	},
	{
		protection: "RP-12-STABLE-KEY-SUBSTITUTION",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M16"],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 run c2run1 (subject 6bfd41fcd9507bb0da97fdfc6f17873e385b7844 / c25e452f748309df6738f31104d6acba0f8023cc). Isolated mutant PM-M16 of apps/vscode/src/sdk/approval-request-identity.ts (sha256 cca213f9e9e0f313907837610320b105d85dc276f2fc67d048a25ad24b693137) drops the fresh host-minted messageTs from the minted occurrence identity, so the identity becomes a REUSE of the stable session+epoch+toolCallId key and a second lawful fresh occurrence with the same toolCallId mints the SAME approvalRequestId; killed at designated A09-11 with named assertion RP12_FRESH_HOST_IDENTITY: expected 'apv1.task-c3c3c3c1-a09-11.0.tc_a09_11' not to be 'apv1.task-c3c3c3c1-a09-11.0.tc_a09_11'. Witness A09-11 also binds owner/session/epoch/messageTs at the pending row and executor boundary and shows the old A token cannot touch B and admits zero B input; killed only via the first identity-reuse assertion. Source-bound P09 baseline and restore 13/13 PASS zero skips; scoped canonical replay accepted a49b1db64865ee7b5a6fa5420a857918287dbf5f904f36fb7b1b420202b66e8d.",
	},
	{
		protection: "RP-13-PUBLICATION-IDENTITY",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-M19"],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C1 run 18fb202a8325de3f at subject 6b1a89129e09c78beda6edc6756509f8dbad6205 / 259a532b86d318bb26fb5aee99de11c4222873d6 (SCOPED selection {PM-M19}, not the full AA target; owned detached worktree .worktrees/aa01c3c4-pm-18fb202a8325de3f). Isolated source mutant PM-M19 of apps/vscode/webview-ui/src/components/chat/chat-view/messageReducer.ts (original 15d860abed1e99bd152eb134685a659ff1dce02183e71b20721a7edc9eef8e73 / mutant dc08baa8334255c7f69071024115a51a24ae2a38a657f425b68ea740e7271fff) replaces the stale/equal publication revision guard's applyTurnState with resetTo, so a stale publication overwrites the committed state. Registered webview-paired adapter: the incumbent authentic-queue host phase produced a FRESH publication artifact for the same run/subject (RP08-1/RP08-2; host report 12/12 zero-skip), and the consumer phases ran the committed webview suite (QP-1..QP-5) in the owned worktree against the SAME immutable host artifact bytes. Baseline and restore 5/5 zero-skip PASS; mutant exit 1 with designated QP-3 failed on the named assertion \"stale F1_M_pending: settled revision conserved\" (expected 8 to be 13); QP-2/QP-3/QP-4 failures classified as collateral (all real baseline cases). Host/consumer protobuf byte join verified for every phase; loader trace shows the owned-worktree reducer (15d860ab baseline/restore, dc08baa8 mutant) and the committed consumer suite with zero escapes; SOURCE_CONSERVED 15d860ab. Scoped canonical replay of the genuine receipt/detail/raw artifacts through validateAa01GateReceipt accepted d2484a021580ce884283bcf34d30ea9afc885fc91735d7d07faa828a482f343d; rehashed semantic negatives rejected (designated-pass -> AA01_DETAIL_INTEGRITY; tampered host bytes -> AA01_RP13_ADAPTER). Full AA guard remains fail-closed (AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY).",
	},
	{
		protection: "RP-14-FRESH-OCCURRENCE-ADMISSIBLE",
		disposition: "VERIFIED_ACTUAL_GUARD",
		variants: [],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C2-C2 run c2run1 (subject 6bfd41fcd9507bb0da97fdfc6f17873e385b7844 / c25e452f748309df6738f31104d6acba0f8023cc). No concrete mutation suppresses a fresh lawful occurrence after an earlier matching rejection, and no speculative global rejection-poison flag was created. GOVERNING ACTUAL GUARD (exact committed source apps/vscode/src/sdk/sdk-interaction-coordinator.ts, sha256 015d6d76b80c81c77ba0dc3c689629dbcb74d70bca5e66ca13281962002bf99a): the matching-NO settlement path clears the pending slot (pendingToolApprovalResolve/pendingToolApprovalMessage = undefined, lines 1167-1168), records the denial keyed to the REJECTED OCCURRENCE's own toolCallId (recordDeniedToolApproval(pendingMessage.toolCallId, ...), line 1198), and resolves {approved:false, reason: denialReason} (lines 1201-1204) — it writes NO cross-occurrence state. The fresh-occurrence path publishes a NEW pending slot bound to its own owner and its own host-minted approvalRequestId (lines 848-857) and its own authority is evaluated BEFORE any pending is opened (auto-ALLOW short-circuit); a fresh occurrence reads neither a prior rejection record, nor a denial flag, nor a prior pending owner (pure observation guard hasMatchingPendingToolApproval returns false when nothing is pending, lines 1341-1346). Negative and positive cases executed in the same source-bound P09 suite: NEGATIVE A09-10 (rejected A stays terminal: zero A admission, pending settled, stale bound tokens dispatch nothing), NEGATIVE A09-11 (A's token cannot admit B); POSITIVE A09-12 (fresh manual B evaluated on its own authority, admitted exactly once with its exact current input, plus a valid scoped ALL control admitting fresh C once; A never revived). Raw zero-skip report: pm-c2run1-baseline-act-clinemm-vtk-aa-01-c3-c3-c3-c1.p09-readmission.host.test.ts-report.json (13 total, 13 passed, 0 failed, 0 pending, 0 todo). LIMIT: RP-14 is a VERIFIED_ACTUAL_GUARD disposition with an executed adjacent positive, NOT a killed concrete mutant; proof family M20b therefore has no killed variant and the canonical gate does not machine-verify a guard record — machine-joined guard-receipt integration at final AA scope remains an outstanding integration obligation (the full AA guard still fails closed on AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY).",
	},
	{
		protection: "RP-15-SEATBELT-OBLIGATION",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-RP15-OBLIGATION", "PM-RP15-UNAVAILABLE"],
		evidence: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W1). RP-15 carries NO proof family (families: [], an EXTRA production protection). Two independent named mutants at subject d44926d237af43842177be05356773f4c0642e9d / 207e3b6e7394146e128f6855158adf219a1cfe20, combined campaign run c5arun3 (baseline 51/51 zero-skip PASS, restore 51/51 zero-skip PASS): (1) PM-RP15-OBLIGATION of apps/vscode/src/sdk/sdk-tool-policies.ts (original 3b9d6c34 / mutant 5b01439c) drops the executor-side typed obligation projection; KILLED at designated SP-S02-BARRIER with SP_S02_BARRIER_DECISION_OBLIGATION_TYPED (expected false to be true). (2) PM-RP15-UNAVAILABLE of apps/vscode/src/sdk/command-job-manager.ts (original 9c1efc12 / mutant 996aac5b) disables the seatbelt-required-but-unavailable refusal so the obligated command falls through to a host-shell spawn; KILLED at designated SP-S02-BARRIER with SP_S02_BARRIER_NO_HOST_SHELL_FALLBACK (expected host-shell array to have length +0 but got 1). Scoped canonical replay of the c5arun3 receipt accepted e7e61f5db7b1a5d2320e91bd0478c49488506c59f59443aaf553ab301235b7dc. Scope receipt SP-S02-BARRIER at the same subject, run c5sps02run1: ordered observations begin at the real authorization decision (allow / host_mode_all_seatbelt_required / mandatorySeatbeltExecution true), availability is seatbelt-experimental at the barrier BEFORE the write and null AFTER, and the real manager consumes the runtime-issued obligation at manager-start-entry with mandatorySeatbeltExecutionOnContext true, refusing with prepares 0 / supervisors 0 and the refusal signal present (raw report 51/51 zero-skip); receipt validator accepted 9e2037f3c9f6c9121432d428a4f7a0d7945b45746b68e376a6a630c0c4a0ca76 and 9/9 negative self-controls rejected at their expected tokens. Controlled backend (SandboxBackend.prepare injection) and controlled supervisor (spawnFactory injection): NOT an OS spawn and NOT native Seatbelt enforcement.",
	},
	{
		protection: "RP-16-CREATE-ONLY-ROOT",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-RP16-LEAK"],
		evidence: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W2). RP-16 carries NO proof family (families: [], an EXTRA production protection). Isolated mutant PM-RP16-LEAK of sdk/packages/core/src/runtime/command-policy/command-execution-plan.ts (original 464f7852 / mutant ef06bb51) derives entry i's typed capability from entry 0 instead of the entry's own evaluated command, so in the mixed plan [reviewed /usr/bin/mktemp -d, lawful ordinary neighbor] the neighbor receives the SAME typed filesystem-create-only root. Combined campaign run c5brun2 at subject 3ab414acb2d2566de4ce17650792dffe48b68d7a / 8cb42664880519d47b6fc4d942775a87721bd10f (baseline 51/51 zero-skip PASS, restore 51/51 zero-skip PASS) KILLED it at designated S04d with PER_COMMAND_CAPABILITY_LEAK (expected [ Array(1) ] to be undefined) — the real selected run_commands tool/manager prepare for the neighbor command carried createOnlyRoots where the reviewed command carries them. Scoped canonical replay accepted 49fa6ef8412c0af3a93f50688f5896a4c6032ef0fb04f73468e583dc17064fd6. LIMIT: the residual scope property SP-MKT-ROOT-DOWNSTREAM (host getconf raw root downstream backend/profile validation) is NOT established in this ACT; the forged-model-facts arm is covered by the incumbent S04b strict-schema refusal (zero decisions, zero admissions) and is NOT a new kill.",
	},
	{
		protection: "RP-17-HARDENED-PLAN",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-RP17-CONSUME", "PM-RP17-VETO"],
		evidence: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W1). RP-17 carries NO proof family (families: [], an EXTRA production protection). Two independent named mutants at subject d44926d237af43842177be05356773f4c0642e9d / 207e3b6e7394146e128f6855158adf219a1cfe20, campaign run c5arun3: (1) PM-RP17-CONSUME of sdk/packages/agents/src/agent-runtime.ts (original d8597bd9 / mutant c39dd2ea) deletes the runtime adoption of the hardened transformedInput; KILLED at designated RP-17 with RP17_RAW_COMMAND_NOT_SUBSTITUTED (the admitted input became commands=[git diff --stat] at the real selected run_commands tool). (2) PM-RP17-VETO of apps/vscode/src/sdk/sdk-tool-policies.ts (original 3b9d6c34 / mutant 29d9a5b7) disables the required-hardened-plan invalid-plan veto; KILLED at designated X04-1 with RP17_INVALID_REQUIRED_PLAN_VETO (expected true to be false). The adjacent positive RP-17 witness asserts the transformed hardened argv at the admitted input, at the real manager start command and at the controlled prepared supervisor argv (--no-ext-diff/--no-textconv present, raw command absent). Scoped replay accepted e7e61f5db7b1a5d2320e91bd0478c49488506c59f59443aaf553ab301235b7dc.",
	},
	{
		protection: "RP-18-TEMP-READER-SNAPSHOT",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-RP18-EXPIRY", "PM-RP18-SNAPSHOT"],
		evidence: "ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C5 (W2). RP-18 carries NO proof family (families: [], an EXTRA production protection). Two independent named mutants at subject 3ab414acb2d2566de4ce17650792dffe48b68d7a / 8cb42664880519d47b6fc4d942775a87721bd10f, campaign run c5brun2: (1) PM-RP18-EXPIRY of apps/vscode/src/shared/storage/temporaryExternalPathAuthorities.ts (original 19f9b593 / mutant 73d049d2) disables the expiry filter so an expired/exact-boundary root is accepted as active authority; KILLED at designated T02 with RP18_INACTIVE_ROOT_MUST_NOT_AUTO_ADMIT (expected 'kind=allow approved=true admissions=1' to be 'ask'). (2) PM-RP18-SNAPSHOT of apps/vscode/src/sdk/SdkController.ts (original 802d8595 / mutant d30029f7) breaks single-snapshot threading by re-reading the temporary roots after the path-evidence await; KILLED at designated T04 with RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT (expected [] to deeply equal [ Array(1) ]). Scoped replay accepted 49fa6ef8412c0af3a93f50688f5896a4c6032ef0fb04f73468e583dc17064fd6. Contract unchanged: snapshot coherence per occurrence (a fresh next occurrence reads again); no instant mid-occurrence revocation is claimed.",
	},
	{
		protection: "RP-19-PARSER-FALLBACK",
		disposition: "KILLED_CONCRETE_MUTANT",
		variants: ["PM-RP19"],
		evidence:
			"ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C4-C1 (W1/W2/W3). RP-19 carries NO proof family (families: [], an EXTRA production protection, not an invented family). NEW isolated source mutant PM-RP19 of sdk/packages/core/src/runtime/command-policy/structured-command-risk.ts disables the parser-result provenance digest binding in verifySourceBinding (original aa108c49bdb07592e4d03205bc2517a6a12b3face57ed0b6c296f7b94bc99e09 / mutant 1bf5b99c45294a1c1a2c4014db8964154eed9f74cfe6b60290746d4bb49be5c9): combined campaign run c1run3 at subject 60401eb5817b52e63fb7213d41de2b9da3304993 / c881c775e66d0175a7a95ecebc5452536568343e, baseline 49/49 zero-skip PASS, KILLED at designated X14-3p (X14_3P_PROVENANCE_DIGEST_MISMATCH_MUST_NOT_GRANT: expected 'kind=allow approved=true admissions=1' to be 'ask' — the mismatched sourceSha256 is accepted and the structure-only ASK is promoted to an ALLOW), restore 49/49 zero-skip PASS; raw role=source trace verified per phase (structured-command-risk.ts original aa108c49 in baseline/M10/M18/restore phases, mutant 1bf5b99c in the RP19 phase, inside the owned detached worktree). Scoped canonical replay accepted ade10b10ce2ebb9df8062e7159bb6423b0fd431042bcbe3db906388d49a36fd6 for {PM-M10,PM-M18,PM-RP19}; the gate's detail parser was given ONE bounded allowance for an empty FAMILIES value ONLY when the registered spec has families: [] (exact equality preserved, required proof-family coverage untouched). LOCAL scope receipt SP-X14-3D-REAL-PARSER at subject 60401eb5/c881c775 run c1sprun1: the REAL parser helper binary (sha256 874741a388b621596b59cf75c7d59c62cf919931d7f164174a60b1920d7df1d3) parsed the exact command bytes bcf996cc2c0b7eb7e8ddcd15c1c22e596e11fd6556591a38ebc741509209e1a5 (protocol request sha256 80f46beac306ad07daad2780632b029686babc4c2b1a57e5f99a6d8ac7754d3a), the returned decoded ParsedShell object (canonical serialization sha256 407def37b709b17381394c84f7e07d65298e3dd258576c4fcec13017be917503, protocolVersion 4, parseStatus complete) was passed BY REFERENCE to the real selected callback producing host_safe_git_diff_profile with transformed command != raw command and exactly 1 counted executor admission; separate direct binary probe response sha256 407def37… parsed losslessly equal to the observed decoded object; receipt validated against invocation-supplied expectations (accepted sha256 b7aaf4ff47302f812d6116ab98b089e67bc98c545535d8dacc9252a5bdce3ef1) and 12 negative self-controls rejected at their expected semantic boundaries. No analyzed-command execution and no native/VSIX claim. LIMIT: map/canonical integration status remains separate — the full AA target still fails closed on missing required proof families (AA01_REQUIRED_COVERAGE_MISSING_PROOF_FAMILY) and unresolved protections.",
	},
]

/** Required proof-family → protection ownership (exactly one owner each). */
export function aa01c3c4c1ProofFamilyOwner(family: string): string | null {
	for (const protection of AA01C3C4C1_REQUIRED_PROTECTIONS) {
		if (protection.proofFamilies.includes(family)) return protection.id
	}
	return null
}

