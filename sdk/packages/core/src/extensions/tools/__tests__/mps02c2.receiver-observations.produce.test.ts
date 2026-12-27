// ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01
//
// PRODUCTION RECEIVER OBSERVATION EXPORTER (executed by the correspondence
// runner `tools/formal-verification/verification/mps02.formal-correspondence.ts`).
//
// This file EXECUTES the real production receiving routes over frozen inert
// fixtures and exports the RAW observations. It re-implements NO decision: the
// compiled formal model is joined against these rows by strict keys in the
// runner. Nothing here contains an expected outcome.
//
// Routes:
//   combined — `combineUserInstructionConfigServices` over a native/strict
//              fixture loading service and Agent-Plugin service(s), driven
//              through `createSkillsTool` (the model-facing adapter);
//   hub      — `createHubClientContributionRuntime` snapshot proxy,
//              `service.createSkillsExecutor()` driven through BOTH
//              `createSkillsTool` and the direct executor.
//
// SYNTHETIC_REAL: only the upstream snapshot `requestCapability` response is
// fabricated for the hub route; the loader, the resolver, the proxy, the
// executors and the tool are REAL production code. Fixtures are inert (unique
// body markers, no third-party content).
//
// The export destination and run token are supplied by the runner through
// MPS02C2_EXPORT_FILE / MPS02C2_RUN_TOKEN. When they are absent the file still
// runs its own controls but exports nothing (the runner fails closed).

import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
	createHubClientContributionRuntime,
	HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
} from "../../../hub/server/hub-client-contributions";
import {
	AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
	loadAgentPluginPackages,
} from "../../agent-plugin/loader";
import {
	combineUserInstructionConfigServices,
	createUserInstructionConfigService,
	type UserInstructionConfigService,
} from "../../config/user-instruction-service";
import { createSkillsTool, formatSkillsCatalogue } from "../definitions";

const TOOL_CONTEXT = {
	agentId: "mps02c2-exporter",
	conversationId: "mps02c2-conv",
	iteration: 1,
} as never;

const ARGS_MARKER = "MPS02C2_ARGS_MARKER";

// ===========================================================================
// FROZEN INJECTIVE FIXTURE IDENTITY MAPPING (declared, never output-derived)
//
// The formal model addresses candidates by integer tokens. This mapping is
// injective and fixed before any execution: it maps a model token to ONE
// concrete native/plugin identity. Marker bodies and descriptions are unique
// per identity and inert.
// ===========================================================================

const TOKEN_ID: Record<number, string> = {
	7: "shared",
	2: "review.public:shared",
	3: "review.private:shared",
	4: "review.disabled:shared",
	5: "review.hidden:shared",
	6: "review.plain:shared",
};

/** Request-only token that addresses no record at all (unknown request). */
const UNKNOWN_REQUEST_TOKEN = 99;
const REQUEST_TOKEN: Record<number, string> = {
	...TOKEN_ID,
	[UNKNOWN_REQUEST_TOKEN]: "mps02c2-unknown-request-token",
};

function markerFor(id: string): string {
	return `MPS02C2_BODY_${id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
}

function descriptionFor(id: string): string {
	return `MPS02C2_DESC_${id.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`;
}

interface DeclaredCandidate {
	/** Model token of the exact addressable identity. */
	idToken: number;
	/** Model token of the bare (name) identity. */
	bareToken: number;
	/** Model `enabled` (production `disabled` is its negation). */
	enabled: boolean;
	/** Model raw mode: ordinary / user-only. */
	raw: "ordinary" | "user-only";
	/** Model independent admission input. */
	admitted: boolean;
}

interface CaseSpec {
	candidates: DeclaredCandidate[];
	requestToken: number;
}

/**
 * FROZEN CASE POPULATION. The 9 C1 competing-candidate cases plus the 2 C2
 * cases (H1 disabled exact + ordinary suffix, H2 ordinary exact + user-only
 * suffix). This is an INPUT declaration only.
 */
const CASES: Record<string, CaseSpec> = {
	R1_exact_native_user_only_with_plugin_ordinary: {
		candidates: [
			{
				idToken: 7,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
			{
				idToken: 2,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
		],
		requestToken: 7,
	},
	R1_explicit_ordinary_address: {
		candidates: [
			{
				idToken: 7,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
			{
				idToken: 2,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
		],
		requestToken: 2,
	},
	R1_reversed_order_exact_user_only: {
		candidates: [
			{
				idToken: 2,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
			{
				idToken: 7,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
		],
		requestToken: 7,
	},
	R1_mixed_ambiguity: {
		candidates: [
			{
				idToken: 3,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
			{
				idToken: 2,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
		],
		requestToken: 7,
	},
	R1_all_restricted_collision: {
		candidates: [
			{
				idToken: 3,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
			{
				idToken: 5,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
		],
		requestToken: 7,
	},
	R1_disabled_shadow_ambiguity: {
		candidates: [
			{
				idToken: 4,
				bareToken: 7,
				enabled: false,
				raw: "ordinary",
				admitted: true,
			},
			{
				idToken: 2,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
		],
		requestToken: 7,
	},
	R1_ordinary_bare_unique: {
		candidates: [
			{
				idToken: 7,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
			{
				idToken: 6,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
		],
		requestToken: 6,
	},
	R1_ordinary_only_exact: {
		candidates: [
			{
				idToken: 6,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
		],
		requestToken: 6,
	},
	R1_unknown_request: {
		candidates: [
			{
				idToken: 7,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
			{
				idToken: 2,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
		],
		requestToken: UNKNOWN_REQUEST_TOKEN,
	},
	H1_disabled_exact_with_ordinary_suffix: {
		candidates: [
			{
				idToken: 7,
				bareToken: 7,
				enabled: false,
				raw: "ordinary",
				admitted: true,
			},
			{
				idToken: 2,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
		],
		requestToken: 7,
	},
	H2_ordinary_exact_with_user_only_suffix: {
		candidates: [
			{
				idToken: 7,
				bareToken: 7,
				enabled: true,
				raw: "ordinary",
				admitted: true,
			},
			{
				idToken: 3,
				bareToken: 7,
				enabled: true,
				raw: "user-only",
				admitted: true,
			},
		],
		requestToken: 7,
	},
};

/** Reverse-order production-only controls (same candidate set, inputs swapped). */
const REVERSED_CASES = [
	"H1_disabled_exact_with_ordinary_suffix",
	"H2_ordinary_exact_with_user_only_suffix",
];

// ===========================================================================
// FIXTURE MATERIALIZATION (inert temporary files; removed after each case)
// ===========================================================================

const ROOTS: string[] = [];

function makeRoot(label: string): string {
	const dir = mkdtempSync(join(tmpdir(), `mps02c2-${label}-`));
	ROOTS.push(dir);
	return dir;
}

afterEach(() => {
	for (const dir of ROOTS.splice(0)) {
		rmSync(dir, { recursive: true, force: true });
	}
});

interface MaterializedRecord {
	token: number;
	id: string;
	name: string;
	disabled: boolean;
	invocationMode: "ordinary" | "user-only";
	marker: string;
	description: string;
}

function materialize(spec: DeclaredCandidate): MaterializedRecord {
	const id = TOKEN_ID[spec.idToken];
	const name = TOKEN_ID[spec.bareToken];
	if (!id || !name) {
		throw new Error(
			`undeclared token in case: ${spec.idToken}/${spec.bareToken}`,
		);
	}
	return {
		token: spec.idToken,
		id,
		name,
		disabled: spec.enabled !== true,
		invocationMode: spec.raw,
		marker: markerFor(id),
		description: descriptionFor(id),
	};
}

function renderSkillMarkdown(
	record: MaterializedRecord,
	frontmatterName: string = record.name,
): string {
	return [
		"---",
		`name: ${frontmatterName}`,
		`description: "${record.description}"`,
		...(record.invocationMode === "user-only"
			? ["disable-model-invocation: true"]
			: []),
		...(record.disabled ? ["disabled: true"] : []),
		"---",
		"",
		record.marker,
		"",
	].join("\n");
}

function safeDirectoryName(record: MaterializedRecord): string {
	return `mps02c2-${record.id.replace(/[^a-zA-Z0-9_-]+/g, "-")}`;
}

/** Build the ACTUAL combined composition (native/strict loader + Agent Plugin). */
async function buildCombinedService(
	root: string,
	records: MaterializedRecord[],
): Promise<UserInstructionConfigService> {
	const skillsDir = join(root, "native-skills");
	mkdirSync(skillsDir, { recursive: true });
	const pluginSearch = join(root, "plugins");
	mkdirSync(pluginSearch, { recursive: true });

	// Native/strict fixtures: records whose id has no namespace separator, AND
	// disabled namespaced records. The strict Agent Skill frontmatter does NOT
	// admit a `disabled` field (an unknown field makes the loader skip the
	// skill in isolation), so a DISABLED namespaced fixture is materialized
	// through the permissive native loader under its addressable name. The
	// registered semantics are conserved exactly: addressable id == `:<bare>`
	// reachable by the bare request through the suffix, disabled = true.
	const nativeRecords = records.filter(
		(entry) => !entry.id.includes(":") || entry.disabled === true,
	);
	for (const record of nativeRecords) {
		const dir = join(skillsDir, safeDirectoryName(record));
		mkdirSync(dir, { recursive: true });
		writeFileSync(
			join(dir, "SKILL.md"),
			renderSkillMarkdown(
				record,
				record.id.includes(":") ? record.id : record.name,
			),
			"utf8",
		);
	}

	// Agent Plugin fixtures: `<plugin>:<skill>` ids materialize as a plugin
	// manifest plus a skill directory inside it.
	const pluginNames = [
		...new Set(
			records
				.filter((entry) => entry.id.includes(":"))
				.map((entry) => entry.id.split(":")[0] ?? ""),
		),
	].sort();
	for (const pluginName of pluginNames) {
		const pluginRoot = join(pluginSearch, pluginName);
		mkdirSync(pluginRoot, { recursive: true });
		writeFileSync(
			join(pluginRoot, "plugin.json"),
			JSON.stringify({
				$schema: AGENT_PLUGINS_V1_MANIFEST_SCHEMA,
				name: pluginName,
				version: "0.0.1",
				description: "MPS-02-C2 inert fixture plugin",
			}),
			"utf8",
		);
		for (const record of records.filter(
			(entry) => entry.id.split(":")[0] === pluginName,
		)) {
			const dir = join(pluginRoot, "skills", record.id.split(":")[1] ?? "");
			mkdirSync(dir, { recursive: true });
			writeFileSync(join(dir, "SKILL.md"), renderSkillMarkdown(record), "utf8");
		}
	}

	const pluginReport = await loadAgentPluginPackages({
		searchPaths: [pluginSearch],
	});
	const native = createUserInstructionConfigService({
		skills: { directories: [skillsDir], workspacePath: root },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 25,
	});
	const plugin = createUserInstructionConfigService({
		skills: { directories: [], agentPluginSkills: pluginReport.skills },
		rules: { directories: [] },
		workflows: { directories: [] },
		debounceMs: 25,
	});
	await native.start();
	await plugin.start();
	const combined = combineUserInstructionConfigServices([native, plugin]);
	return {
		...combined,
		stop: () => {
			combined.stop();
			native.stop();
			plugin.stop();
		},
	} as UserInstructionConfigService;
}

/** Build the ACTUAL hub snapshot receiving proxy (SYNTHETIC_REAL snapshot). */
async function buildHubService(
	records: MaterializedRecord[],
	commands: ReadonlyArray<{
		name: string;
		kind: "skill" | "workflow";
		instructions: string;
		invocationMode?: "ordinary" | "user-only";
	}> = [],
): Promise<UserInstructionConfigService> {
	const runtime = createHubClientContributionRuntime({
		sessionId: "mps02c2-exporter-session",
		targetClientId: "mps02c2-exporter-client",
		contributions: [
			{
				kind: "userInstructionService",
				capabilityName: HUB_USER_INSTRUCTIONS_SNAPSHOT_CAPABILITY,
			},
		],
		requestCapability: async () => ({
			snapshot: {
				records: {
					rule: [],
					workflow: [],
					skill: records.map((record) => ({
						type: "skill",
						id: record.id,
						filePath: `/client/.claude/skills/${record.id}/SKILL.md`,
						item: {
							name: record.name,
							description: record.description,
							instructions: record.marker,
							frontmatter: {
								"disable-model-invocation":
									record.invocationMode === "user-only",
							},
							invocationMode: record.invocationMode,
							...(record.disabled ? { disabled: true } : {}),
						},
					})),
				},
				runtimeCommands: commands.map((command) => ({
					id: command.name,
					name: command.name,
					instructions: command.instructions,
					description: `MPS02C2_DESC_${command.name.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
					kind: command.kind,
					...(command.invocationMode
						? { invocationMode: command.invocationMode }
						: {}),
				})),
			},
		}),
	});
	const service = runtime.localRuntime.userInstructionService;
	if (!service) {
		throw new Error("hub runtime did not create a user-instruction proxy");
	}
	await service.start();
	return service;
}

// ===========================================================================
// RAW OBSERVATION EXTRACTION (no expected values anywhere)
// ===========================================================================

interface ObservedCandidate {
	id: string;
	name: string;
	disabled: boolean;
	invocationMode?: string;
}

interface CandidateObservation {
	panel: "candidate";
	executionId: string;
	case: string;
	route: "combined" | "hub";
	executorRoute: "tool" | "direct";
	order: "declared" | "reversed";
	requestToken: number;
	request: string;
	declared: DeclaredCandidate[];
	observedCandidates: ObservedCandidate[];
	rawText: string;
	markerCounts: Record<string, number>;
	invokedBodyId: string | null;
	argsCount: number;
	refusalKind: string;
	offered: string[];
	configuredSkillIds: string[];
	catalogueAddresses: string[];
}

function observeCandidates(executor: {
	resolutionSkills?: ReadonlyArray<{
		id: string;
		name: string;
		disabled?: boolean;
		invocationMode?: string;
	}>;
	configuredSkills?: ReadonlyArray<{
		id: string;
		name: string;
		disabled?: boolean;
		invocationMode?: string;
	}>;
}): { observedCandidates: ObservedCandidate[]; configuredSkillIds: string[] } {
	const observedCandidates = (executor.resolutionSkills ?? []).map((entry) => ({
		id: entry.id,
		name: entry.name,
		disabled: entry.disabled === true,
		...(entry.invocationMode ? { invocationMode: entry.invocationMode } : {}),
	}));
	const configuredSkillIds = (executor.configuredSkills ?? [])
		.map((entry) => entry.id)
		.sort();
	return { observedCandidates, configuredSkillIds };
}

function classifyRefusal(text: string): string {
	if (/is ambiguous/.test(text)) return "ambiguous";
	if (/is configured but disabled/.test(text)) return "disabled";
	if (/only through an explicit user invocation/.test(text)) return "user-only";
	if (
		/not found/.test(text) ||
		/No skills are currently available/.test(text)
	) {
		return "not-found";
	}
	return "unclassified";
}

function parseOffered(text: string): string[] {
	const match = /Use one of:\s*(.+)$/m.exec(text);
	if (!match?.[1]) return [];
	return match[1]
		.split(",")
		.map((part) => part.trim())
		.filter((part) => part.length > 0);
}

function parseCatalogueAddresses(rendered: string | undefined): string[] {
	return (rendered ?? "")
		.split(", ")
		.map((segment) => segment.split(" — ")[0] ?? "")
		.filter((address) => address.length > 0);
}

const RUN_TOKEN = process.env.MPS02C2_RUN_TOKEN ?? "";

interface CandidateRunInput {
	caseId: string;
	declared: DeclaredCandidate[];
	records: MaterializedRecord[];
	requestToken: number;
	request: string;
	route: "combined" | "hub";
	executorRoute: "tool" | "direct";
	order: "declared" | "reversed";
	service: UserInstructionConfigService;
}

async function runCandidate(
	input: CandidateRunInput,
): Promise<CandidateObservation> {
	const executor = input.service.createSkillsExecutor?.();
	if (!executor) throw new Error("skills executor missing");
	const { observedCandidates, configuredSkillIds } =
		observeCandidates(executor);
	const rawText =
		input.executorRoute === "tool"
			? await createSkillsTool(executor).execute(
					{ skill: input.request, args: ARGS_MARKER },
					TOOL_CONTEXT,
				)
			: await executor(input.request, ARGS_MARKER, TOOL_CONTEXT);
	const markerCounts: Record<string, number> = {};
	let invokedBodyId: string | null = null;
	for (const record of input.records) {
		const count = rawText.split(record.marker).length - 1;
		markerCounts[record.id] = count;
		if (count > 0) invokedBodyId = record.id;
	}
	return {
		panel: "candidate",
		executionId: RUN_TOKEN,
		case: input.caseId,
		route: input.route,
		executorRoute: input.executorRoute,
		order: input.order,
		requestToken: input.requestToken,
		request: input.request,
		declared: input.declared,
		observedCandidates,
		rawText: rawText.slice(0, 1000),
		markerCounts,
		invokedBodyId,
		argsCount: rawText.split(ARGS_MARKER).length - 1,
		refusalKind: invokedBodyId !== null ? "none" : classifyRefusal(rawText),
		offered: parseOffered(rawText),
		configuredSkillIds,
		catalogueAddresses: parseCatalogueAddresses(
			formatSkillsCatalogue(executor.configuredSkills),
		),
	};
}

interface ExpansionObservation {
	panel: "expansion";
	executionId: string;
	mode: "ordinary" | "user-only";
	kind: "skill" | "workflow";
	expand: boolean;
	input: string;
	rawText: string;
	expanded: boolean;
	markerCount: number;
	argsCount: number;
	modeOperative: boolean;
}

/** 2 modes x 2 kinds x 2 expandSkillCommands values, on the ACTUAL hub proxy. */
async function runExpansion(): Promise<ExpansionObservation[]> {
	const rows: ExpansionObservation[] = [];
	const modes = ["ordinary", "user-only"] as const;
	const kinds = ["skill", "workflow"] as const;
	for (const mode of modes) {
		for (const kind of kinds) {
			const marker = `MPS02C2_EXP_${mode.toUpperCase().replace("-", "_")}_${kind.toUpperCase()}`;
			const commandName = `mps02c2-exp-${mode}-${kind}`;
			const input = `/${commandName} ${ARGS_MARKER}`;
			const service = await buildHubService(
				[],
				[
					{
						name: commandName,
						kind,
						instructions: marker,
						// For a workflow the mode field is INERT metadata carried by
						// the transport; it is not a loader-produced value.
						invocationMode: mode,
					},
				],
			);
			try {
				for (const expand of [false, true]) {
					const rawText = service.resolveRuntimeSlashCommand(input, {
						expandSkillCommands: expand,
					});
					rows.push({
						panel: "expansion",
						executionId: RUN_TOKEN,
						mode,
						kind,
						expand,
						input,
						rawText: rawText.slice(0, 1000),
						expanded: rawText !== input,
						markerCount: rawText.split(marker).length - 1,
						argsCount: rawText.split(ARGS_MARKER).length - 1,
						modeOperative: kind !== "workflow",
					});
				}
			} finally {
				service.stop();
			}
		}
	}
	return rows;
}

interface ExpansionControlObservation {
	panel: "expansion-control";
	executionId: string;
	control: string;
	input: string;
	rawText: string;
	unchanged: boolean;
}

/** Conserved incumbent controls: disabled command unavailable, unknown unchanged. */
async function runExpansionControls(): Promise<ExpansionControlObservation[]> {
	const rows: ExpansionControlObservation[] = [];
	const disabledRecord: MaterializedRecord = {
		token: 7,
		id: "review-disabled",
		name: "review-disabled",
		disabled: true,
		invocationMode: "user-only",
		marker: markerFor("review-disabled"),
		description: descriptionFor("review-disabled"),
	};
	const service = await buildHubService([disabledRecord], []);
	try {
		for (const [control, rawInput] of [
			["disabled_skill_command_unavailable", "/review-disabled ARGS"],
			["unknown_command_unchanged", "/mps02c2-unknown-command ARGS"],
		] as const) {
			const rawText = service.resolveRuntimeSlashCommand(rawInput, {
				expandSkillCommands: false,
			});
			rows.push({
				panel: "expansion-control",
				executionId: RUN_TOKEN,
				control,
				input: rawInput,
				rawText: rawText.slice(0, 1000),
				unchanged: rawText === rawInput,
			});
		}
	} finally {
		service.stop();
	}
	return rows;
}

// ===========================================================================
// EXPORT
// ===========================================================================

interface ExportPayload {
	act: string;
	panelSet: {
		cases: string[];
		reversedCases: string[];
		routes: string[];
		executorRoutes: string[];
		expansionKeys: string[];
	};
	/** Declared INJECTIVE identity mapping (model token -> concrete id). */
	tokenId: Record<string, string>;
	/** Declared request token mapping (incl. the unknown request token). */
	requestToken: Record<string, string>;
	runToken: string;
	rows: unknown[];
}

describe("MPS-02-C2 production receiver observation exporter", () => {
	it("executes the frozen roster on both real routes and writes one exclusive export", async () => {
		const rows: unknown[] = [];

		for (const [caseId, spec] of Object.entries(CASES)) {
			const declaredRecords = spec.candidates.map(materialize);
			const requestToken = spec.requestToken;
			const request = REQUEST_TOKEN[requestToken];
			if (!request)
				throw new Error(`no declared request token ${requestToken}`);

			for (const order of ["declared", "reversed"] as const) {
				if (order === "reversed" && !REVERSED_CASES.includes(caseId)) continue;
				const records =
					order === "reversed"
						? [...declaredRecords].reverse()
						: declaredRecords;
				const declared = records.map(
					(record) =>
						spec.candidates.find(
							(candidate) => candidate.idToken === record.token,
						)!,
				);

				// Combined child-service composition (native/strict + plugin), tool adapter.
				const combinedRoot = makeRoot(`combined-${caseId}-${order}`);
				const combined = await buildCombinedService(combinedRoot, records);
				try {
					rows.push(
						await runCandidate({
							caseId,
							declared,
							records,
							requestToken,
							request,
							route: "combined",
							executorRoute: "tool",
							order,
							service: combined,
						}),
					);
				} finally {
					combined.stop();
				}

				// Hub contribution snapshot receiving proxy: tool adapter AND direct executor.
				const hub = await buildHubService(records);
				try {
					for (const executorRoute of ["tool", "direct"] as const) {
						rows.push(
							await runCandidate({
								caseId,
								declared,
								records,
								requestToken,
								request,
								route: "hub",
								executorRoute,
								order,
								service: hub,
							}),
						);
					}
				} finally {
					hub.stop();
				}
			}
		}

		const expansion = await runExpansion();
		const expansionControls = await runExpansionControls();
		rows.push(...expansion, ...expansionControls);

		const payload: ExportPayload = {
			act: "ACT-CLINEMM-MPS-02-C2",
			panelSet: {
				cases: Object.keys(CASES),
				reversedCases: REVERSED_CASES,
				routes: ["combined", "hub"],
				executorRoutes: ["tool", "direct"],
				expansionKeys: expansion.map(
					(row) => `${row.mode}/${row.kind}/${String(row.expand)}`,
				),
			},
			tokenId: Object.fromEntries(
				Object.entries(TOKEN_ID).map(([token, id]) => [String(token), id]),
			),
			requestToken: Object.fromEntries(
				Object.entries(REQUEST_TOKEN).map(([token, id]) => [String(token), id]),
			),
			runToken: RUN_TOKEN,
			rows,
		};

		const file = process.env.MPS02C2_EXPORT_FILE;
		if (file) {
			// EXCLUSIVE creation: an existing file is a stale export and fails.
			writeFileSync(file, JSON.stringify(payload, null, 2), {
				encoding: "utf8",
				flag: "wx",
			});
		}

		// Structural sanity only — no expected outcome is asserted here.
		expect(expansion.length).toBe(8);
		expect(expansionControls.length).toBe(2);
		expect(rows.length).toBeGreaterThan(0);
	}, 120_000);
});
