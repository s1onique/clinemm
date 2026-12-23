import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import type {
	GatewayStreamRequest,
	InstructionCompositionProvenance,
	InstructionDocumentProvenance,
} from "@cline/shared";
import {
	// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the
	// composition digest is RECOMPUTED at the capture boundary to verify that
	// the claimed identity is consistent with the document inventory.
	computeCompositionSha256,
	estimateTokens,
	hasModelBehaviorWireReasoningObserver,
	// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the transport metadata key
	// that carries the instruction-composition provenance to this capture.
	INSTRUCTION_PROVENANCE_METADATA_KEY,
	isModelBehaviorWireReasoningObserverActive,
	// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-CORRECTION01: the
	// forensic capture's own switch is a THIRD, INDEPENDENT reason to wrap
	// the provider fetch and to read the request body.
	isPrefixForensicsEnabled,
	MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY,
	notifyModelBehaviorWireReasoningObservers,
} from "@cline/shared";
// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-01: the opt-in structural
// capture of the serialized provider request. DEFAULT OFF.
import { recordPrefixForensics } from "./prefix-forensics-capture";
// ACT-CLINEMM-HAA-05-04-01: the HONEST final-request recall-provenance
// observation. It observes the HAA-05-02 record at the SAME sanitized capture
// boundary and validates it against the ACTUAL observed request representation.
// It is `undefined` when the request carries no recall-provenance metadata, so
// the feature-OFF capture record is conserved byte-for-byte.
import { observeRecallProvenanceAtFinalRequest } from "./recall-provenance-observation";

type CaptureMode = "off" | "summary" | "full";
type CaptureStage = "ai_sdk_prompt" | "wire_request";

const DEFAULT_MAX_PREVIEW_BYTES = 64 * 1024;
const CAPTURE_FILE_EXTENSION = ".provider-request.json";
const CAPTURE_TMP_EXTENSION = ".tmp";
const CLEANUP_TTL_MS = 24 * 60 * 60 * 1000;
const cleanupDirs = new Set<string>();
const attemptCounters = new Map<string, number>();

function readCaptureMode(): CaptureMode {
	const raw = process.env.CLINE_CAPTURE_PROVIDER_REQUEST?.trim().toLowerCase();
	if (raw === "summary" || raw === "full") {
		return raw;
	}
	return "off";
}

function isWireCaptureEnabled(): boolean {
	return process.env.CLINE_CAPTURE_WIRE?.trim().toLowerCase() === "true";
}

function readMaxPreviewBytes(): number {
	const parsed = Number(process.env.CLINE_CAPTURE_MAX_PREVIEW_BYTES);
	return Number.isFinite(parsed) && parsed > 0
		? Math.floor(parsed)
		: DEFAULT_MAX_PREVIEW_BYTES;
}

function isCleanupEnabled(): boolean {
	return process.env.CLINE_CAPTURE_CLEANUP?.trim().toLowerCase() !== "off";
}

function resolveCaptureDir(): string | undefined {
	const explicit = process.env.CLINE_CAPTURE_DIR?.trim();
	if (explicit) {
		return resolve(explicit);
	}
	const dataDir = process.env.CLINE_DATA_DIR?.trim();
	if (dataDir) {
		return resolve(dataDir, "provider-request-captures");
	}
	return undefined;
}

function safeStringify(value: unknown): string {
	const seen = new WeakSet<object>();
	try {
		return (
			JSON.stringify(value, (_key, nestedValue: unknown) => {
				if (typeof nestedValue === "bigint") {
					return nestedValue.toString();
				}
				if (typeof nestedValue !== "object" || nestedValue === null) {
					return nestedValue;
				}
				if (seen.has(nestedValue)) {
					return "[Circular]";
				}
				seen.add(nestedValue);
				return nestedValue;
			}) ?? ""
		);
	} catch {
		return String(value ?? "");
	}
}

function hashString(value: string): string {
	return createHash("sha256").update(value).digest("hex");
}

function byteLength(value: string): number {
	return Buffer.byteLength(value, "utf8");
}

function previewValue(
	value: unknown,
	maxBytes = DEFAULT_MAX_PREVIEW_BYTES,
): unknown {
	const serialized = safeStringify(value);
	if (byteLength(serialized) <= maxBytes) {
		return value;
	}
	const previewBuffer = Buffer.from(serialized, "utf8").subarray(0, maxBytes);
	let preview = previewBuffer.toString("utf8");
	while (byteLength(preview) > maxBytes) {
		preview = preview.slice(0, -1);
	}
	return {
		truncated: true,
		bytes: byteLength(serialized),
		sha256: hashString(serialized),
		preview,
	};
}

function summarizeContent(value: unknown): {
	bytes: number;
	estimatedTokens: number;
	sha256: string;
	kind: string;
} {
	const serialized = typeof value === "string" ? value : safeStringify(value);
	return {
		bytes: byteLength(serialized),
		estimatedTokens: estimateTokens(byteLength(serialized)),
		sha256: hashString(serialized),
		kind: Array.isArray(value) ? "array" : typeof value,
	};
}

function summarizeMessages(messages: unknown): Record<string, unknown> {
	if (!Array.isArray(messages)) {
		return summarizeContent(messages);
	}

	const roleCounts: Record<string, number> = {};
	let reasoningBlockCount = 0;
	let toolResultCount = 0;
	const messageSummaries = messages.map((message, index) => {
		const record =
			message && typeof message === "object"
				? (message as Record<string, unknown>)
				: {};
		const role = typeof record.role === "string" ? record.role : "unknown";
		roleCounts[role] = (roleCounts[role] ?? 0) + 1;
		const content = record.content;
		const contentArray = Array.isArray(content) ? content : [content];
		for (const part of contentArray) {
			if (!part || typeof part !== "object") continue;
			const type = (part as Record<string, unknown>).type;
			if (type === "reasoning") reasoningBlockCount += 1;
			if (type === "tool-result" || role === "tool") toolResultCount += 1;
		}
		const contentSummary = summarizeContent(content);
		return {
			index,
			role,
			contentParts: contentArray.length,
			contentBytes: contentSummary.bytes,
			estimatedTokens: contentSummary.estimatedTokens,
			sha256: contentSummary.sha256,
		};
	});

	const largestMessages = [...messageSummaries]
		.sort((a, b) => b.contentBytes - a.contentBytes)
		.slice(0, 5)
		.map((message) => ({ ...message }));
	const serialized = safeStringify(messages);
	return {
		messageCount: messages.length,
		roleCounts,
		totalBytes: byteLength(serialized),
		estimatedTokens: estimateTokens(byteLength(serialized)),
		sha256: hashString(serialized),
		reasoningBlockCount,
		toolResultCount,
		largestMessages,
		messages: messageSummaries,
	};
}

function parseJsonString(value: unknown): unknown {
	if (typeof value !== "string") return undefined;
	const trimmed = value.trim();
	if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return undefined;
	try {
		return JSON.parse(trimmed);
	} catch {
		return undefined;
	}
}

function extractProviderMessages(
	payloadRecord: Record<string, unknown>,
): unknown {
	if ("messages" in payloadRecord) return payloadRecord.messages;
	const body = payloadRecord.body;
	const parsedBody = parseJsonString(body);
	if (parsedBody && typeof parsedBody === "object") {
		const bodyRecord = parsedBody as Record<string, unknown>;
		if ("messages" in bodyRecord) return bodyRecord.messages;
		if ("prompt" in bodyRecord) return bodyRecord.prompt;
		if ("contents" in bodyRecord) return bodyRecord.contents;
	}
	return undefined;
}

function captureCorrelation(
	request: GatewayStreamRequest,
): Record<string, unknown> {
	const metadata =
		request.metadata && typeof request.metadata === "object"
			? request.metadata
			: {};
	return {
		...metadata,
		providerId: request.providerId,
		modelId: request.modelId,
	};
}

/**
 * ACT-CLINEMM-MINIMAX-REASONING-HARNESS-DISCRIMINATOR01 (R1).
 *
 * The reasoning-relevant fields of a SERIALIZED provider request body.
 *
 * Only the reasoning CONTROL FIELDS are extracted — never the prompt, never
 * the messages, never the tool arguments, never the credentials. The values
 * are small enumerations and numbers.
 *
 * - `wireThinkingMode` — the serialized thinking mode ("adaptive",
 *   "disabled", "enabled"), or absent when the body carries none.
 * - `wireReasoningEffort` — the serialized effort, or absent.
 * - `wireOutputConfigEffort` — the Anthropic-compatible
 *   `output_config.effort`, or absent.
 * - `wireReasoning` — the serialized `reasoning` object, reduced to its
 *   control fields only.
 * - `wireReasoningEffort` — the OpenAI-compatible `reasoning_effort`, or
 *   absent.
 * - `wireOutputTokenLimit` — the serialized output-token cap, when present.
 *
 * ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01: exported so the
 * light-weight wire observer reuses the EXACT same summarizer as the full
 * provider-request capture. There is therefore ONE definition of "the
 * reasoning-relevant view of a serialized body" — the two consumers can
 * never disagree about what the wire carried.
 */
export function summarizeWireReasoning(body: unknown): Record<string, unknown> {
	const parsedBody = parseJsonString(body);
	if (!parsedBody || typeof parsedBody !== "object") {
		return {};
	}
	const bodyRecord = parsedBody as Record<string, unknown>;
	const result: Record<string, unknown> = {};

	const thinking = bodyRecord.thinking;
	if (thinking && typeof thinking === "object") {
		const thinkingRecord = thinking as Record<string, unknown>;
		if (typeof thinkingRecord.type === "string") {
			result.wireThinkingMode = thinkingRecord.type;
		}
	}

	const reasoning = bodyRecord.reasoning;
	if (reasoning && typeof reasoning === "object") {
		const reasoningRecord = reasoning as Record<string, unknown>;
		if (typeof reasoningRecord.effort === "string") {
			result.wireReasoningEffort = reasoningRecord.effort;
		}
		if (typeof reasoningRecord.enabled === "boolean") {
			result.wireReasoningEnabled = reasoningRecord.enabled;
		}
		if (typeof reasoningRecord.exclude === "boolean") {
			result.wireReasoningExcluded = reasoningRecord.exclude;
		}
	}

	if (typeof bodyRecord.reasoning_effort === "string") {
		result.wireReasoningEffort = bodyRecord.reasoning_effort;
	}

	const outputConfig = bodyRecord.output_config;
	if (outputConfig && typeof outputConfig === "object") {
		const outputConfigRecord = outputConfig as Record<string, unknown>;
		if (typeof outputConfigRecord.effort === "string") {
			result.wireOutputConfigEffort = outputConfigRecord.effort;
		}
	}

	const maxTokens =
		bodyRecord.max_tokens ??
		bodyRecord.max_output_tokens ??
		bodyRecord.max_completion_tokens;
	if (typeof maxTokens === "number") {
		result.wireOutputTokenLimit = maxTokens;
	}

	return result;
}

function safeFilePart(value: unknown): string | undefined {
	if (typeof value !== "string" && typeof value !== "number") return undefined;
	const raw = String(value).trim();
	if (!raw) return undefined;
	const safe = raw.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
	return safe || undefined;
}

function captureIdForCorrelation(correlation: Record<string, unknown>): string {
	const explicit = safeFilePart(correlation.captureId);
	if (explicit) return explicit;
	const hash = hashString(safeStringify(correlation)).slice(0, 16);
	const runId = safeFilePart(correlation.runId);
	const iteration = safeFilePart(correlation.iteration);
	return ["cap", runId, iteration, hash].filter(Boolean).join("_");
}

function nextAttempt(captureId: string, stage: CaptureStage): number {
	const key = `${captureId}:${stage}`;
	const next = (attemptCounters.get(key) ?? 0) + 1;
	attemptCounters.set(key, next);
	return next;
}

function cleanupOldCaptures(dir: string): void {
	if (!isCleanupEnabled() || cleanupDirs.has(dir)) return;
	cleanupDirs.add(dir);
	try {
		const cutoff = Date.now() - CLEANUP_TTL_MS;
		for (const file of readdirSync(dir)) {
			if (
				!file.endsWith(CAPTURE_FILE_EXTENSION) &&
				!(
					file.includes(CAPTURE_FILE_EXTENSION) &&
					file.endsWith(CAPTURE_TMP_EXTENSION)
				)
			) {
				continue;
			}
			const path = join(dir, file);
			const stat = statSync(path);
			if (stat.mtimeMs < cutoff) {
				rmSync(path, { force: true });
			}
		}
	} catch {
		// Capture cleanup must never affect model execution.
	}
}

function writeCapture(record: Record<string, unknown>): void {
	try {
		const dir = resolveCaptureDir();
		if (!dir) return;
		mkdirSync(dir, { recursive: true });
		cleanupOldCaptures(dir);
		const correlation =
			record.correlation && typeof record.correlation === "object"
				? (record.correlation as Record<string, unknown>)
				: {};
		const captureId = captureIdForCorrelation(correlation);
		const stage =
			record.captureStage === "ai_sdk_prompt" ||
			record.captureStage === "wire_request"
				? record.captureStage
				: "ai_sdk_prompt";
		const attempt = nextAttempt(captureId, stage);
		const finalPath = join(
			dir,
			`${captureId}.${stage}.${attempt}${CAPTURE_FILE_EXTENSION}`,
		);
		const tmpPath = `${finalPath}.${process.pid}.${Date.now()}${CAPTURE_TMP_EXTENSION}`;
		writeFileSync(tmpPath, `${safeStringify({ ...record, attempt })}\n`, {
			encoding: "utf8",
			mode: 0o600,
		});
		renameSync(tmpPath, finalPath);
		if (existsSync(tmpPath)) rmSync(tmpPath, { force: true });
	} catch {
		// Provider-request capture must never affect model execution.
	}
}

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the explicit
 * allowlist of instruction-document fields that may be EXPORTED.
 *
 * The provenance carrier is an untyped transport channel, so a record arriving
 * here may carry arbitrary extra fields. Only these fields are projected onto
 * the exported document; every other field is DROPPED. An unexpected field is
 * never exported, so it cannot leak operator data or misrepresent the
 * document.
 */
const INSTRUCTION_DOCUMENT_FIELD_ALLOWLIST = [
	"sourceId",
	"scope",
	"contentSha256",
	"name",
] as const;

/**
 * The scopes a document identity may carry.
 *
 * A scope outside this set is not a known identity, so the document is
 * rejected rather than exported with an unrecognized scope.
 */
const INSTRUCTION_DOCUMENT_SCOPES = new Set([
	"workspace",
	"global",
	"package",
	"unknown",
]);

/**
 * Whether a string is a well-formed digest.
 *
 * The composition and content digests are lowercase hex SHA-256 values. A
 * record carrying anything else is malformed and is rejected, so an invalid
 * digest can never be presented as a valid identity.
 */
function isSha256Hex(value: unknown): value is string {
	return (
		typeof value === "string" &&
		value.length === 64 &&
		/^[0-9a-f]{64}$/.test(value)
	);
}

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): validate and
 * project ONE document of an incoming provenance record.
 *
 * Returns `undefined` for a malformed document. A malformed document is
 * REJECTED, not silently downgraded: a document with an invalid digest, an
 * unknown scope or a non-string identity cannot be described truthfully.
 */
function projectInstructionDocument(
	candidate: unknown,
): InstructionDocumentProvenance | undefined {
	if (!candidate || typeof candidate !== "object") {
		return undefined;
	}
	const record = candidate as Record<string, unknown>;
	const sourceId = record.sourceId;
	const scope = record.scope;
	const contentSha256 = record.contentSha256;
	if (typeof sourceId !== "string" || sourceId.length === 0) {
		return undefined;
	}
	if (typeof scope !== "string" || !INSTRUCTION_DOCUMENT_SCOPES.has(scope)) {
		return undefined;
	}
	if (!isSha256Hex(contentSha256)) {
		return undefined;
	}
	const name = record.name;
	if (name !== undefined && typeof name !== "string") {
		return undefined;
	}
	// Project the ALLOWLIST only: unexpected metadata fields are dropped.
	// The projection is driven by the allowlist itself, so a field that is
	// not on the list can never reach the exported record.
	const projected: Record<string, unknown> = {};
	for (const field of INSTRUCTION_DOCUMENT_FIELD_ALLOWLIST) {
		if (field === "name") {
			if (typeof name === "string") {
				projected.name = name;
			}
			continue;
		}
		const value = record[field];
		if (typeof value === "string") {
			projected[field] = value;
		}
	}
	return projected as unknown as InstructionDocumentProvenance;
}

/**
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the
 * instruction-composition provenance of a captured request.
 *
 * The provenance rides the EXISTING request metadata bag — the same channel
 * the wire-reasoning correlation id uses — so it is never serialized into the
 * provider body. Reading it here therefore CANNOT change what the provider
 * receives.
 *
 * It is read DEFENSIVELY: the metadata bag is an untyped channel that other
 * subsystems also write into, so a malformed value yields `undefined` rather
 * than being coerced into a fabricated provenance.
 *
 * AG-04-C1: the record is VALIDATED, not merely read.
 *
 *   - The availability must be one of the known values.
 *   - An `unavailable` record may NOT carry a composition identity: an
 *     unavailable composition has no identity, so one that does is
 *     inconsistent and is REJECTED.
 *   - A `partial` record may NOT carry a composition identity either: an
 *     identity over an incomplete document inventory falsely attributes a
 *     composition.
 *   - A `complete` record MUST carry a well-formed composition identity.
 *   - The composition identity must be CONSISTENT with the document
 *     inventory: it is recomputed from the projected documents and must
 *     match. A mismatch means the identity does not describe the documents
 *     it claims to describe, and the record is REJECTED.
 *   - Every document is validated and projected through the field
 *     allowlist; a malformed document invalidates the whole record.
 */
function captureInstructionProvenance(
	request: GatewayStreamRequest,
): InstructionCompositionProvenance | undefined {
	const metadata =
		request.metadata && typeof request.metadata === "object"
			? request.metadata
			: {};
	const candidate = metadata[INSTRUCTION_PROVENANCE_METADATA_KEY];
	if (!candidate || typeof candidate !== "object") {
		return undefined;
	}
	const record = candidate as Record<string, unknown>;
	const availability = record.availability;
	if (
		availability !== "complete" &&
		availability !== "partial" &&
		availability !== "unavailable"
	) {
		return undefined;
	}
	const rawDocuments = record.documents;
	if (!Array.isArray(rawDocuments)) {
		return undefined;
	}
	const documents: InstructionDocumentProvenance[] = [];
	for (const rawDocument of rawDocuments) {
		const projected = projectInstructionDocument(rawDocument);
		if (!projected) {
			// A malformed document invalidates the record: a composition whose
			// inventory contains an undescribable entry cannot be described
			// truthfully.
			return undefined;
		}
		documents.push(projected);
	}
	const compositionSha256 = record.compositionSha256;
	if (availability === "unavailable" || availability === "partial") {
		// An unavailable or partial composition has NO identity. A record that
		// carries one is inconsistent and is rejected outright.
		if (compositionSha256 !== undefined) {
			return undefined;
		}
		if (availability === "unavailable" && documents.length > 0) {
			return undefined;
		}
		return { availability, documents };
	}
	// `complete`: the identity is REQUIRED and must be well formed.
	if (!isSha256Hex(compositionSha256)) {
		return undefined;
	}
	// The identity must be consistent with the document inventory it claims
	// to describe.
	if (computeCompositionSha256(documents) !== compositionSha256) {
		return undefined;
	}
	return { availability, compositionSha256, documents };
}

/**
 * The instruction provenance block of a capture record.
 *
 * The provenance is reported with the OBSERVATION STAGE it was seen at, so a
 * consumer can tell an SDK-level composition observation from a wire-level
 * one. The composition provenance is observed at the SDK composition seam and
 * travels with the request; it is NEVER promoted to wire-level evidence of
 * what the provider received.
 *
 * ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04-CORRECTION-01 (AG-04-C1): the block
 * reports the validated record as it is. A rejected or absent record is
 * reported as `unavailable` with NO identity and NO documents — an
 * unavailable composition never carries a supposedly valid composition
 * identity.
 */
function instructionProvenanceBlock(
	request: GatewayStreamRequest,
	stage: CaptureStage,
): Record<string, unknown> {
	const provenance = captureInstructionProvenance(request);
	if (!provenance) {
		return {
			instructionProvenance: {
				availability: "unavailable",
				observationStage: stage,
				// The composition was not observed for this request, or the
				// observed record was malformed and was rejected. The
				// absence is reported explicitly and is NEVER reconstructed
				// from the latest filesystem state.
				compositionSha256: undefined,
				documents: [],
			},
		};
	}
	return {
		instructionProvenance: {
			availability: provenance.availability,
			observationStage: stage,
			compositionSha256: provenance.compositionSha256,
			documents: provenance.documents,
		},
	};
}

export function recordProviderRequestCapture(input: {
	stage: CaptureStage;
	request: GatewayStreamRequest;
	payload: unknown;
	/**
	 * ACT-CLINEMM-MINIMAX-REASONING-HARNESS-DISCRIMINATOR01 (R1).
	 *
	 * The reasoning-relevant view of the SERIALIZED request. Recorded
	 * verbatim (it contains only enumerations and numbers), so the wire-level
	 * reasoning policy is observable without retaining the raw body.
	 */
	wireReasoning?: Record<string, unknown>;
}): void {
	try {
		const mode = readCaptureMode();
		if (mode === "off") return;
		const payloadRecord =
			input.payload && typeof input.payload === "object"
				? (input.payload as Record<string, unknown>)
				: { value: input.payload };
		const messages = extractProviderMessages(payloadRecord);
		const serializedPayload = safeStringify(input.payload);
		// ACT-CLINEMM-HAA-05-04-01: the final-request recall observation.
		// `undefined` when the request carries no recall-provenance metadata,
		// so the feature-OFF record is conserved exactly.
		const recallProvenance = observeRecallProvenanceAtFinalRequest({
			request: input.request,
			stage: input.stage,
			payload: input.payload,
		});
		writeCapture({
			timestamp: new Date().toISOString(),
			captureStage: input.stage,
			mode,
			correlation: captureCorrelation(input.request),
			// ACT-CLINEMM-ADAPTIVE-GOVERNANCE-04 (AG-04): the instruction
			// composition this captured request was composed with.
			//
			// It carries identities and digests ONLY — never raw instruction
			// text — and it is recorded alongside the EXISTING correlation
			// (task/session/request/attempt) without modifying the provider
			// payload. The attempt ordinal written by `writeCapture` keeps
			// the retry/attempt behaviour of the incumbent contract intact.
			...instructionProvenanceBlock(input.request, input.stage),
			...(recallProvenance ? { recallProvenance } : {}),
			...(input.wireReasoning && Object.keys(input.wireReasoning).length > 0
				? { wireReasoning: input.wireReasoning }
				: {}),
			summary: {
				payloadBytes: byteLength(serializedPayload),
				estimatedTokens: estimateTokens(byteLength(serializedPayload)),
				sha256: hashString(serializedPayload),
				messages: summarizeMessages(messages),
			},
			...(mode === "full"
				? { payload: previewValue(input.payload, readMaxPreviewBytes()) }
				: {}),
		});
	} catch {
		// Provider-request capture must never affect model execution.
	}
}

async function readRequestBody(
	input: Parameters<typeof fetch>[0],
	init: Parameters<typeof fetch>[1],
): Promise<unknown> {
	const body = init?.body;
	if (body !== undefined && body !== null) {
		if (typeof body === "string") return body;
		if (body instanceof URLSearchParams) return body.toString();
		if (body instanceof ArrayBuffer) return Buffer.from(body).toString("utf8");
		if (ArrayBuffer.isView(body)) {
			return Buffer.from(
				body.buffer,
				body.byteOffset,
				body.byteLength,
			).toString("utf8");
		}
		return { type: body.constructor?.name ?? typeof body };
	}
	if (input instanceof Request) {
		try {
			return await input.clone().text();
		} catch {
			return { type: "Request", bodyReadable: false };
		}
	}
	return undefined;
}

/**
 * ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-01.
 *
 * The ordered messages of a SERIALIZED provider request body.
 *
 * The body is parsed for the MESSAGE INVENTORY only. When the body cannot
 * be parsed — an unsupported content type, a truncated stream, a non-JSON
 * payload — the result is `undefined`, and the consumer records the wire
 * stage as `UNAVAILABLE_FROM_TRACE` rather than inventing a comparison.
 */
function extractWireMessages(body: unknown): unknown {
	const parsedBody = parseJsonString(body);
	if (!parsedBody || typeof parsedBody !== "object") {
		return undefined;
	}
	const bodyRecord = parsedBody as Record<string, unknown>;
	if (Array.isArray(bodyRecord.messages)) {
		return bodyRecord.messages;
	}
	if (Array.isArray(bodyRecord.prompt)) {
		return bodyRecord.prompt;
	}
	if (Array.isArray(bodyRecord.contents)) {
		return bodyRecord.contents;
	}
	return undefined;
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01.
 *
 * The correlation identity carried from the request metadata to the wire
 * observation.
 *
 * Every field is read DEFENSIVELY: the metadata bag is an untyped channel
 * that other subsystems also write into, so a non-string / non-number value
 * yields `undefined` rather than being coerced.
 */
function wireReasoningCorrelation(request: GatewayStreamRequest): {
	requestId?: string;
	sessionId?: string;
	taskId?: string;
	runId?: string;
	iteration?: number;
} {
	const metadata =
		request.metadata && typeof request.metadata === "object"
			? request.metadata
			: {};
	const requestId =
		metadata[MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY];
	const sessionId = metadata.sessionId;
	const taskId = metadata.taskId;
	const runId = metadata.runId;
	const iteration = metadata.iteration;
	return {
		...(typeof requestId === "string" && requestId.trim() !== ""
			? { requestId }
			: {}),
		...(typeof sessionId === "string" && sessionId.trim() !== ""
			? { sessionId }
			: {}),
		...(typeof taskId === "string" && taskId.trim() !== "" ? { taskId } : {}),
		...(typeof runId === "string" && runId.trim() !== "" ? { runId } : {}),
		...(typeof iteration === "number" && Number.isFinite(iteration)
			? { iteration }
			: {}),
	};
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01.
 *
 * The HTTP attempt counters, keyed by the logical request identity.
 *
 * ONE logical model request can produce SEVERAL serialized HTTP attempts:
 * the transport retries an all-empty turn and a mid-stream network
 * interruption (`retry-empty-response.ts`). All of those attempts carry the
 * SAME `requestId`, so the attempt ordinal is what distinguishes them.
 *
 * The counter is keyed by the request id when one is available, and by the
 * request object identity otherwise.
 *
 * BOUNDED: the observer is installed at extension activation, so this map
 * would otherwise grow for the whole process lifetime — one entry per
 * distinct model request. It is therefore capped, and the OLDEST entry is
 * evicted when the cap is reached. `Map` preserves insertion order, so the
 * first key is the oldest. The eviction only affects the ATTEMPT ORDINAL of
 * a request that has been evicted (the ordinal restarts at 1); it never
 * affects the correlation identity, which is the part the trace joins on.
 */
const wireAttemptCounters = new Map<string, number>();

/**
 * The maximum number of tracked logical requests.
 *
 * A long session can make thousands of model requests; 4096 entries is
 * far beyond any realistic single-session count while keeping the map's
 * memory footprint trivially small.
 */
const WIRE_ATTEMPT_COUNTER_MAX_ENTRIES = 4096;

/**
 * The counter key for ONE logical request.
 *
 * The request id is preferred: it is stable across every HTTP attempt of
 * that request. The request object identity is the fallback for requests
 * that carry no id (e.g. a direct gateway caller).
 */
function wireAttemptCounterKey(request: GatewayStreamRequest): string {
	const metadata =
		request.metadata && typeof request.metadata === "object"
			? request.metadata
			: {};
	const requestId =
		metadata[MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY];
	if (typeof requestId === "string" && requestId.trim() !== "") {
		return `id:${requestId}`;
	}
	return `obj:${requestIdOf(request)}`;
}

/**
 * A stable-per-request fallback key.
 *
 * A `WeakMap` cannot be iterated, so the object identity is tracked with a
 * monotonically increasing id held in a `WeakMap`. The `WeakMap` does not
 * keep the request object alive.
 */
const requestObjectIds = new WeakMap<GatewayStreamRequest, number>();
let nextRequestObjectId = 1;

function requestIdOf(request: GatewayStreamRequest): number {
	const existing = requestObjectIds.get(request);
	if (existing !== undefined) {
		return existing;
	}
	const assigned = nextRequestObjectId++;
	requestObjectIds.set(request, assigned);
	return assigned;
}

/**
 * The 1-based HTTP attempt ordinal for ONE logical request.
 */
function nextWireAttempt(request: GatewayStreamRequest): number {
	const key = wireAttemptCounterKey(request);
	const next = (wireAttemptCounters.get(key) ?? 0) + 1;
	// Evict the OLDEST entry once the cap is reached, so the map cannot
	// grow without bound over a long-lived process.
	if (
		wireAttemptCounters.size >= WIRE_ATTEMPT_COUNTER_MAX_ENTRIES &&
		!wireAttemptCounters.has(key)
	) {
		const oldest = wireAttemptCounters.keys().next();
		if (!oldest.done) {
			wireAttemptCounters.delete(oldest.value);
		}
	}
	wireAttemptCounters.set(key, next);
	return next;
}

/**
 * ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01.
 *
 * Report the SERIALIZED wire controls of ONE provider HTTP attempt to the
 * registered wire observers.
 *
 * This is INDEPENDENT of the full provider-request capture: it never writes
 * a capture file and never retains the prompt, the messages, the tool
 * arguments or the credentials. Only the reasoning-relevant control fields
 * of the serialized body are reported.
 */
function notifyWireReasoningObservers(
	request: GatewayStreamRequest,
	body: unknown,
	method: string,
): void {
	try {
		if (!hasModelBehaviorWireReasoningObserver()) {
			return;
		}
		const wire = summarizeWireReasoning(body);
		notifyModelBehaviorWireReasoningObservers({
			...wireReasoningCorrelation(request),
			attempt: nextWireAttempt(request),
			providerId: request.providerId,
			modelId: request.modelId,
			httpMethod: method,
			...(typeof wire.wireThinkingMode === "string"
				? { wireThinkingMode: wire.wireThinkingMode }
				: {}),
			...(typeof wire.wireReasoningEffort === "string"
				? { wireReasoningEffort: wire.wireReasoningEffort }
				: {}),
			...(typeof wire.wireReasoningEnabled === "boolean"
				? { wireReasoningEnabled: wire.wireReasoningEnabled }
				: {}),
			...(typeof wire.wireReasoningExcluded === "boolean"
				? { wireReasoningExcluded: wire.wireReasoningExcluded }
				: {}),
			...(typeof wire.wireOutputConfigEffort === "string"
				? { wireOutputConfigEffort: wire.wireOutputConfigEffort }
				: {}),
			...(typeof wire.wireOutputTokenLimit === "number"
				? { wireOutputTokenLimit: wire.wireOutputTokenLimit }
				: {}),
		});
	} catch {
		// The wire observer must never affect model execution.
	}
}

export function wrapFetchForProviderRequestCapture(
	baseFetch: typeof fetch | undefined,
	request: GatewayStreamRequest,
): typeof fetch | undefined {
	// ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01: the light-weight
	// wire observer is INDEPENDENT of the full provider-request capture.
	//
	// The full capture remains gated by `CLINE_CAPTURE_WIRE` exactly as
	// before; the observer is gated by the presence of a registered
	// observer. When NEITHER is active the fetch is returned UNWRAPPED, so
	// the default path is byte-identical to a build without this feature.
	//
	// The wrap decision is REGISTRATION-based (and env-based for the full
	// capture) so an ALREADY-wrapped gateway keeps working across an ON/OFF
	// toggle of the trace. The per-CALL decision — whether to read the body
	// at all — is made inside the wrapper, against the LIVE observer state.
	//
	// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-CORRECTION01: the
	// FORENSIC capture is a THIRD, INDEPENDENT reason to wrap. Without it,
	// arming only `CLINEMM_PREFIX_FORENSICS=1` left the gateway UNWRAPPED
	// and the wire-stage forensic capture could never observe anything —
	// the ACT's independent opt-in contract was violated.
	const captureEnabledAtWrap = isWireCaptureEnabled();
	const observerRegisteredAtWrap = hasModelBehaviorWireReasoningObserver();
	const forensicsEnabledAtWrap = isPrefixForensicsEnabled();
	if (
		!captureEnabledAtWrap &&
		!observerRegisteredAtWrap &&
		!forensicsEnabledAtWrap
	) {
		return baseFetch;
	}
	const delegate = baseFetch ?? globalThis.fetch;
	if (!delegate) {
		return baseFetch;
	}
	// ACT-CLINEMM-MODEL-BEHAVIOR-WIRE-REASONING-TRACE01 (OFF fast path).
	//
	// The wrapper is DELIBERATELY NOT `async`.
	//
	// An `async` function ASSIMILATES the value it returns: returning the
	// delegate's promise from an `async` function produces a NEW promise
	// that settles one microtask later than the delegate's own. On the
	// default-OFF path that is pure overhead added to EVERY provider
	// request. A plain (non-async) function returns the delegate's promise
	// BY REFERENCE, so the caller's observable behavior is byte-identical to
	// an unwrapped fetch.
	//
	// The OFF decision is made at FETCH-INVOCATION time, not at wrap time.
	// The wrap itself stays REGISTRATION-based so an already-wrapped gateway
	// keeps working across an ON/OFF toggle of the trace: the seam consults
	// the LIVE observer liveness on every call.
	const captureFetch = ((
		input: Parameters<typeof fetch>[0],
		init?: Parameters<typeof fetch>[1],
	) => {
		// The full provider-request capture is INDEPENDENT of the wire
		// observer. It is read at CALL time so that a capture that was
		// enabled when the gateway was wrapped can still be turned OFF
		// without rebuilding the gateway.
		const captureEnabled = isWireCaptureEnabled();
		// The observer's liveness is read at CALL time so an ON/OFF toggle of
		// the model-behavior recorder takes effect for the NEXT request.
		const observerEnabled = isModelBehaviorWireReasoningObserverActive();
		// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-CORRECTION01: the
		// forensic capture's own switch is read at CALL time too. It is an
		// INDEPENDENT reason to read the body: arming ONLY
		// `CLINEMM_PREFIX_FORENSICS=1` must reach the wire boundary.
		const forensicsEnabled = isPrefixForensicsEnabled();
		if (!captureEnabled && !observerEnabled && !forensicsEnabled) {
			// OFF fast path: delegate IMMEDIATELY. No body read, no clone,
			// no parsing, no asynchronous diagnostic work — and the
			// delegate's own promise is returned unchanged.
			return delegate(input, init);
		}
		const method =
			init?.method ??
			(input instanceof Request ? input.method : undefined) ??
			"GET";
		void readRequestBody(input, init)
			.then((body) => {
				// The observer is checked at CALL time, not only at wrap
				// time, so an observer registered between the wrap and the
				// request is still honored.
				if (isModelBehaviorWireReasoningObserverActive()) {
					notifyWireReasoningObservers(request, body, method);
				}
				// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-CORRECTION01:
				// the forensic capture (stage C) is INDEPENDENT of the full
				// provider-request capture. It used to sit BEHIND the
				// `if (!captureEnabled) return;` guard, which meant the
				// forensic capture could never run on its own. It now runs
				// whenever the forensic switch is armed — and the ordinary
				// capture runs only when IT is enabled.
				if (captureEnabled) {
					recordProviderRequestCapture({
						stage: "wire_request",
						request,
						payload: {
							url: input instanceof Request ? input.url : String(input),
							method,
							body,
						},
						// ACT-CLINEMM-MINIMAX-REASONING-HARNESS-DISCRIMINATOR01 (R1):
						// the reasoning-relevant view of the SERIALIZED body. This
						// is the wire-level authority for the reasoning policy; the
						// raw body is never retained.
						wireReasoning: summarizeWireReasoning(body),
					});
				}
				if (!forensicsEnabled) {
					return;
				}
				// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-01: the SERIALIZED
				// provider request (stage C). This is the provider-bound body, at
				// the existing wire seam, immediately around the HTTP
				// invocation. An unparseable body is recorded as
				// UNAVAILABLE_FROM_TRACE rather than guessed at.
				//
				// ACT-CLINEMM-POST-COMPACTION-PREFIX-FORENSICS-CORRECTION02:
				// the PREPARATION identity is carried here too. The wire
				// stage is the only boundary that can observe the attempt
				// identity of a RETRY, so without the preparation identity
				// the stage cannot be grouped with the runtime-projection
				// and AI-SDK stages of the SAME request — and a retry could
				// not be told apart from a turn.
				//
				// The preparation id is the id the runtime minted ONCE per
				// prepared request and carries UNCHANGED across retries; it
				// travels in the request metadata under the established
				// wire-reasoning correlation key.
				recordPrefixForensics({
					stage: "wire_request",
					messages: extractWireMessages(body),
					body: typeof body === "string" ? body : undefined,
					sessionId: request.metadata?.sessionId as string | undefined,
					preparationRequestId: request.metadata?.[
						MODEL_BEHAVIOR_WIRE_REASONING_REQUEST_ID_METADATA_KEY
					] as string | undefined,
					providerAttemptId: request.metadata?.modelRequestId as
						| string
						| undefined,
					iteration: request.metadata?.iteration as number | undefined,
					providerId: request.providerId,
					modelId: request.modelId,
				});
			})
			.catch(() => {
				// Provider-request capture must never affect model execution.
			});
		return delegate(input, init);
	}) as typeof fetch;
	const delegateWithPreconnect = delegate as typeof fetch & {
		preconnect?: (...args: unknown[]) => unknown;
	};
	if (typeof delegateWithPreconnect.preconnect === "function") {
		(
			captureFetch as typeof fetch & {
				preconnect?: (...args: unknown[]) => unknown;
			}
		).preconnect = delegateWithPreconnect.preconnect.bind(delegate);
	}
	return captureFetch;
}
