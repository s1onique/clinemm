// ACT-CLINEMM-MPS-02-C2-HUB-IDENTITY-CONSERVATION-AND-DIRECT-EXECUTABLE-CORRESPONDENCE-01
//
// STRICT KEY-JOINED COMPARATOR (compiled model rows <-> ACTUAL receiving rows).
//
// It is a PURE function over already-observed rows so the NC-B negative
// controls can feed it fabricated, mutated exports and prove that it rejects
// each defect independently. It re-derives NO decision: the model side is the
// compiled model output and the receiver side is the exported production
// observation.

export interface ModelCandidate {
	address: number;
	bare: number;
	recordId: number;
	enabled: boolean;
	raw: string;
	admitted: boolean;
}

export interface ModelCandidateRow {
	caseId: string;
	candidates: ModelCandidate[];
	req: number;
	res: string;
	dec: string;
	offered: number[];
}

export interface ModelExpansionRow {
	mode: string;
	kind: string;
	expand: boolean;
	expanded: boolean;
	count: number;
}

export interface ObservedCandidate {
	id: string;
	name: string;
	disabled: boolean;
	invocationMode?: string;
}

export interface CandidateObservationRow {
	panel: "candidate";
	executionId: string;
	case: string;
	route: string;
	executorRoute: string;
	order: string;
	requestToken: number;
	request: string;
	declared: Array<{
		idToken: number;
		bareToken: number;
		enabled: boolean;
		raw: string;
		admitted: boolean;
	}>;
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

export interface ExpansionObservationRow {
	panel: "expansion";
	executionId: string;
	mode: string;
	kind: string;
	expand: boolean;
	input: string;
	rawText: string;
	expanded: boolean;
	markerCount: number;
	argsCount: number;
	modeOperative: boolean;
}

export interface CompareInput {
	runToken: string;
	tokenId: Record<string, string>;
	requestToken: Record<string, string>;
	modelCandidates: Map<string, ModelCandidateRow>;
	modelExpansion: Map<string, ModelExpansionRow>;
	reversedCases: string[];
	expectedRoutes: string[];
	expectedExecutorRoutes: string[];
	candidateRows: CandidateObservationRow[];
	expansionRows: ExpansionObservationRow[];
}

export interface CompareOutput {
	failures: string[];
	candidateCompared: number;
	candidateMismatches: number;
	expansionCompared: number;
	expansionMismatches: number;
	candidateByRoute: Record<string, number>;
	candidateByExecutorRoute: Record<string, number>;
}

/** Parse ONE emitted `C1|...` model candidate row. */
export function parseModelCandidateRow(line: string): ModelCandidateRow {
	const parts = line.split("|");
	const caseId = parts[1] ?? "";
	const candidates = parts
		.filter((p) => p.startsWith("c") && p.includes(":"))
		.map((token) => {
			const [address, bare, recordId, enabled, raw, admitted] = token
				.slice(1)
				.split(":");
			return {
				address: Number(address),
				bare: Number(bare),
				recordId: Number(recordId),
				enabled: enabled === "true",
				raw: raw ?? "",
				admitted: admitted === "true",
			};
		});
	const field = (prefix: string) =>
		parts.find((p) => p.startsWith(prefix)) ?? "";
	const offField = field("off=");
	const offMatch = /^off=(\d+)((?::\d+)*)$/.exec(offField);
	const offered =
		offMatch && offMatch[2] ? offMatch[2].slice(1).split(":").map(Number) : [];
	return {
		caseId,
		candidates,
		req: Number(field("req=").slice(4)),
		res: field("res=").slice(4),
		dec: field("dec=").slice(4),
		offered,
	};
}

/** Parse ONE emitted `E1|...` model expansion row. */
export function parseModelExpansionRow(line: string): ModelExpansionRow {
	const [, mode, kind, expand, expanded, count] = line.split("|");
	return {
		mode: mode ?? "",
		kind: kind ?? "",
		expand: expand === "true",
		expanded: expanded === "true",
		count: Number(count),
	};
}

const REFUSAL_KINDS = new Set([
	"none",
	"ambiguous",
	"disabled",
	"user-only",
	"not-found",
	"unclassified",
]);

function resolutionOf(refusalKind: string): string {
	if (refusalKind === "none") return "resolved";
	if (refusalKind === "ambiguous") return "ambiguous";
	if (refusalKind === "not-found") return "notfound";
	if (refusalKind === "disabled" || refusalKind === "user-only")
		return "resolved";
	return "unknown-kind";
}

function markerSummary(row: CandidateObservationRow): string {
	return Object.entries(row.markerCounts)
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([id, count]) => `${id}=${count}`)
		.join(",");
}

export function comparePanels(input: CompareInput): CompareOutput {
	const failures: string[] = [];
	const fail = (message: string) => {
		failures.push(message);
	};
	const fail_check = (ok: boolean, message: string) => {
		if (!ok) failures.push(message);
	};

	const { tokenId, requestToken, modelCandidates, modelExpansion } = input;
	const candidateByRoute: Record<string, number> = {};
	const candidateByExecutorRoute: Record<string, number> = {};
	let candidateCompared = 0;
	let candidateMismatches = 0;
	let expansionCompared = 0;
	let expansionMismatches = 0;

	// ---- candidate panel -----------------------------------------------------
	const expectedCandidateKeys: string[] = [];
	for (const caseId of modelCandidates.keys()) {
		const orders = ["declared"];
		if (input.reversedCases.includes(caseId)) orders.push("reversed");
		for (const order of orders) {
			expectedCandidateKeys.push(`${caseId}|combined|tool|${order}`);
			for (const executorRoute of input.expectedExecutorRoutes) {
				expectedCandidateKeys.push(`${caseId}|hub|${executorRoute}|${order}`);
			}
		}
	}

	const candidateByKey = new Map<string, CandidateObservationRow>();
	for (const row of input.candidateRows) {
		const key = `${row.case}|${row.route}|${row.executorRoute}|${row.order}`;
		if (candidateByKey.has(key)) {
			fail(`duplicate candidate observation key: ${key}`);
			continue;
		}
		candidateByKey.set(key, row);
	}
	const observedKeys = [...candidateByKey.keys()].sort();
	const expectedKeys = [...expectedCandidateKeys].sort();
	if (observedKeys.join(";") !== expectedKeys.join(";")) {
		fail(
			`candidate key set mismatch: missing=[${expectedKeys
				.filter((k) => !observedKeys.includes(k))
				.join(",")}] foreign=[${observedKeys
				.filter((k) => !expectedKeys.includes(k))
				.join(",")}]`,
		);
	}

	for (const key of expectedKeys) {
		const row = candidateByKey.get(key);
		if (!row) continue;
		candidateCompared += 1;
		const model = modelCandidates.get(row.case);
		if (!model) {
			candidateMismatches += 1;
			fail(`candidate observation for undeclared case: ${row.case}`);
			continue;
		}
		const before = failures.length;

		fail_check(
			row.executionId === input.runToken,
			`candidate row ${key}: foreign executionId`,
		);
		fail_check(
			input.expectedRoutes.includes(row.route),
			`candidate row ${key}: unknown route ${row.route}`,
		);
		fail_check(
			input.expectedExecutorRoutes.includes(row.executorRoute),
			`candidate row ${key}: unknown executor route ${row.executorRoute}`,
		);
		fail_check(
			REFUSAL_KINDS.has(row.refusalKind),
			`candidate row ${key}: unexpected refusal kind ${row.refusalKind}`,
		);
		const offeredList: string[] = Array.isArray(row.offered) ? row.offered : [];
		fail_check(
			Array.isArray(row.offered) &&
				offeredList.every((value) => typeof value === "string"),
			`candidate row ${key}: offered choices missing or malformed`,
		);

		// ---- INPUT TUPLE: declared fixture schema <-> model record fields ----
		fail_check(
			row.declared.length === model.candidates.length,
			`candidate row ${key}: declared count ${row.declared.length} != model ${model.candidates.length}`,
		);
		fail_check(
			row.observedCandidates.length === model.candidates.length,
			`candidate row ${key}: observed count ${row.observedCandidates.length} != model ${model.candidates.length}`,
		);
		for (const candidate of model.candidates) {
			const expectedId = tokenId[String(candidate.address)];
			const expectedName = tokenId[String(candidate.bare)];
			const declared = row.declared.find(
				(d) => d.idToken === candidate.address,
			);
			fail_check(
				declared !== undefined,
				`candidate row ${key}: model candidate ${candidate.address} not declared`,
			);
			if (declared) {
				fail_check(
					declared.bareToken === candidate.bare,
					`candidate row ${key}: bare token mismatch for ${candidate.address}`,
				);
				fail_check(
					declared.enabled === candidate.enabled,
					`candidate row ${key}: enabled input mismatch for ${candidate.address}`,
				);
				const declaredAsModelRaw =
					declared.raw === "user-only" ? "true" : "false";
				fail_check(
					declaredAsModelRaw === candidate.raw ||
						(declared.raw === "ordinary" && candidate.raw === "absent"),
					`candidate row ${key}: raw mode input mismatch for ${candidate.address}`,
				);
				fail_check(
					declared.admitted === candidate.admitted,
					`candidate row ${key}: admission input mismatch for ${candidate.address}`,
				);
			}
			const observed = row.observedCandidates.find((c) => c.id === expectedId);
			fail_check(
				observed !== undefined,
				`candidate row ${key}: observed candidate ${expectedId} absent`,
			);
			if (observed) {
				fail_check(
					observed.name === expectedName ||
						observed.id === expectedName ||
						observed.id.endsWith(`:${expectedName}`),
					`candidate row ${key}: candidate ${expectedId} not reachable by bare token ${expectedName} (name=${observed.name})`,
				);
				fail_check(
					observed.disabled === (candidate.enabled !== true),
					`candidate row ${key}: observed disabled ${observed.disabled} disagrees with model enabled ${candidate.enabled}`,
				);
				const expectedMode =
					candidate.raw === "true"
						? "user-only"
						: candidate.raw === "false" || candidate.raw === "absent"
							? "ordinary"
							: "malformed";
				fail_check(
					(observed.invocationMode ?? "ordinary") === expectedMode,
					`candidate row ${key}: observed mode ${String(observed.invocationMode)} != ${expectedMode}`,
				);
			}
		}
		fail_check(
			new Set(row.observedCandidates.map((c) => c.id)).size ===
				row.observedCandidates.length,
			`candidate row ${key}: duplicate observed candidate id`,
		);
		fail_check(
			row.requestToken === model.req,
			`candidate row ${key}: request token ${row.requestToken} != model ${model.req}`,
		);
		fail_check(
			row.request === requestToken[String(model.req)],
			`candidate row ${key}: request ${row.request} != declared ${String(requestToken[String(model.req)])}`,
		);

		// ---- OUTCOME: compiled model <-> ACTUAL receiving observation ----
		fail_check(
			resolutionOf(row.refusalKind) === model.res,
			`candidate row ${key}: resolution ${resolutionOf(row.refusalKind)} != model ${model.res}`,
		);
		const markerTotal = Object.values(row.markerCounts).reduce(
			(a, b) => a + b,
			0,
		);
		if (model.dec === "refuse") {
			fail_check(
				row.invokedBodyId === null,
				`candidate row ${key}: refusal delivered a body ${String(row.invokedBodyId)}`,
			);
			fail_check(
				markerTotal === 0,
				`candidate row ${key}: refusal text contains ${markerTotal} body marker(s)`,
			);
			fail_check(
				row.refusalKind !== "none",
				`candidate row ${key}: model refusal observed as invocation`,
			);
			fail_check(
				row.argsCount === 0,
				`candidate row ${key}: refusal text leaked ${row.argsCount} args marker(s)`,
			);
		} else if (model.dec.startsWith("invoke:")) {
			const expectedId = tokenId[model.dec.slice("invoke:".length)];
			fail_check(
				row.invokedBodyId === expectedId,
				`candidate row ${key}: invoked body ${String(row.invokedBodyId)} != model-resolved ${String(expectedId)}`,
			);
			fail_check(
				row.refusalKind === "none",
				`candidate row ${key}: model invocation observed as refusal ${row.refusalKind}`,
			);
			fail_check(
				row.markerCounts[String(expectedId)] === 1,
				`candidate row ${key}: invoked body emitted ${String(row.markerCounts[String(expectedId)])} times (expected once)`,
			);
			fail_check(
				markerTotal === 1,
				`candidate row ${key}: total body markers ${markerTotal} != 1`,
			);
			fail_check(
				row.argsCount === 1,
				`candidate row ${key}: args marker emitted ${row.argsCount} times (expected once)`,
			);
		} else {
			fail(`candidate row ${key}: undeclared model decision ${model.dec}`);
		}

		// ---- OFFERED CHOICES ----
		const expectedOffered = model.offered
			.map((token) => tokenId[String(token)])
			.filter((value): value is string => value !== undefined)
			.sort((a, b) => a.localeCompare(b));
		fail_check(
			expectedOffered.length === model.offered.length,
			`candidate row ${key}: undeclared model offered token`,
		);
		const offeredSorted = [...offeredList].sort((a, b) => a.localeCompare(b));
		fail_check(
			offeredList.join(",") === offeredSorted.join(","),
			`candidate row ${key}: offered choices are not in deterministic order`,
		);
		fail_check(
			new Set(offeredList).size === offeredList.length,
			`candidate row ${key}: duplicate offered choice`,
		);
		fail_check(
			offeredSorted.join(",") === expectedOffered.join(","),
			`candidate row ${key}: offered choices [${offeredList.join(",")}] != model [${expectedOffered.join(",")}]`,
		);
		for (const offeredId of offeredList) {
			const observed = row.observedCandidates.find((c) => c.id === offeredId);
			fail_check(
				observed !== undefined &&
					observed.disabled !== true &&
					observed.invocationMode !== "user-only",
				`candidate row ${key}: offered choice ${offeredId} is restricted/disabled`,
			);
		}
		for (const observed of row.observedCandidates) {
			if (observed.invocationMode === "user-only") {
				fail_check(
					!row.configuredSkillIds.includes(observed.id),
					`candidate row ${key}: model-facing projection exposed user-only ${observed.id}`,
				);
				fail_check(
					!row.catalogueAddresses.includes(observed.id),
					`candidate row ${key}: catalogue addressed user-only ${observed.id}`,
				);
			}
		}
		// A refused/not-found response must never leak a restricted identity
		// (compared as an identity TOKEN; the user's request echo and offered
		// admissible identities are legitimate).
		if (row.refusalKind !== "none") {
			let scrubbed = row.rawText.split(`"${row.request}"`).join(`"<request>"`);
			for (const offeredId of offeredList) {
				scrubbed = scrubbed.split(offeredId).join("<offered>");
			}
			const tokens = scrubbed.split(/[^A-Za-z0-9:._-]+/);
			for (const observed of row.observedCandidates) {
				if (observed.invocationMode === "user-only" || observed.disabled) {
					fail_check(
						!tokens.includes(observed.id),
						`candidate row ${key}: response text leaked restricted identity ${observed.id}`,
					);
				}
			}
		}

		if (failures.length > before) candidateMismatches += 1;
		candidateByRoute[row.route] = (candidateByRoute[row.route] ?? 0) + 1;
		candidateByExecutorRoute[row.executorRoute] =
			(candidateByExecutorRoute[row.executorRoute] ?? 0) + 1;
	}

	// Reverse-order production-only controls must match the declared-order
	// outcome of the SAME case (order independence of the receiving decision).
	for (const caseId of input.reversedCases) {
		for (const route of input.expectedRoutes) {
			const executorRoutes =
				route === "combined" ? ["tool"] : input.expectedExecutorRoutes;
			for (const executorRoute of executorRoutes) {
				const declaredRow = candidateByKey.get(
					`${caseId}|${route}|${executorRoute}|declared`,
				);
				const reversedRow = candidateByKey.get(
					`${caseId}|${route}|${executorRoute}|reversed`,
				);
				if (!declaredRow || !reversedRow) continue;
				const outcome = (row: CandidateObservationRow) =>
					`${row.refusalKind}|${String(row.invokedBodyId)}|${row.offered.join(",")}|${row.argsCount}|${markerSummary(row)}`;
				fail_check(
					outcome(declaredRow) === outcome(reversedRow),
					`reverse-order control ${caseId} ${route}/${executorRoute}: ${outcome(declaredRow)} != ${outcome(reversedRow)}`,
				);
			}
		}
	}

	// ---- expansion panel -----------------------------------------------------
	const expansionByKey = new Map<string, ExpansionObservationRow>();
	for (const row of input.expansionRows) {
		const key = `${row.mode}/${row.kind}/${String(row.expand)}`;
		if (expansionByKey.has(key)) {
			fail(`duplicate expansion observation key: ${key}`);
			continue;
		}
		expansionByKey.set(key, row);
	}
	const expectedExpansionKeys = [...modelExpansion.keys()].sort();
	const observedExpansionKeys = [...expansionByKey.keys()].sort();
	if (observedExpansionKeys.join(";") !== expectedExpansionKeys.join(";")) {
		fail(
			`expansion key set mismatch: missing=[${expectedExpansionKeys
				.filter((k) => !observedExpansionKeys.includes(k))
				.join(",")}] foreign=[${observedExpansionKeys
				.filter((k) => !expectedExpansionKeys.includes(k))
				.join(",")}]`,
		);
	}
	for (const key of expectedExpansionKeys) {
		const model = modelExpansion.get(key);
		const row = expansionByKey.get(key);
		if (!model || !row) continue;
		expansionCompared += 1;
		const before = failures.length;
		fail_check(
			row.executionId === input.runToken,
			`expansion row ${key}: foreign executionId`,
		);
		fail_check(
			row.modeOperative === (row.kind !== "workflow"),
			`expansion row ${key}: mode-operative disclosure wrong`,
		);
		fail_check(
			row.expanded === model.expanded,
			`expansion row ${key}: expanded ${row.expanded} != model ${model.expanded}`,
		);
		fail_check(
			row.markerCount === model.count,
			`expansion row ${key}: marker cardinality ${row.markerCount} != model ${model.count}`,
		);
		if (model.expanded) {
			fail_check(
				row.rawText !== row.input && row.argsCount === 1,
				`expansion row ${key}: expanded body/args wrong (args=${row.argsCount})`,
			);
		} else {
			fail_check(
				row.rawText === row.input,
				`expansion row ${key}: non-expanded output changed the input`,
			);
		}
		if (failures.length > before) expansionMismatches += 1;
	}

	// Workflow mode is an IRRELEVANT cross-product dimension: the two mode rows
	// of the same (workflow, expand) pair must be observationally identical.
	for (const expand of [false, true]) {
		const ordinary = expansionByKey.get(`ordinary/workflow/${String(expand)}`);
		const userOnly = expansionByKey.get(`user-only/workflow/${String(expand)}`);
		if (!ordinary || !userOnly) continue;
		fail_check(
			ordinary.expanded === userOnly.expanded &&
				ordinary.markerCount === userOnly.markerCount,
			`workflow mode is not inert for expand=${String(expand)}`,
		);
	}

	return {
		failures,
		candidateCompared,
		candidateMismatches,
		expansionCompared,
		expansionMismatches,
		candidateByRoute,
		candidateByExecutorRoute,
	};
}
