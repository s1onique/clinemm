/**
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01
 *
 * The AUTHORITATIVE filesystem-permission observation seam.
 *
 * WHY THIS LAYER
 * --------------
 * The incumbent sandbox denies legitimate toolchain writes. Agents then
 * work around the denial silently (creating duplicate caches under
 * `/tmp`), and the operator never learns that a restriction was hit. The
 * repair in `runtime/sandbox/toolchain-cache-roots.ts` removes the
 * DENIAL for approved caches — but restrictions remain (host permissions,
 * read-only volumes, unrelated protected paths), and they must be
 * VISIBLE rather than silently worked around.
 *
 * This module is the SINGLE capture + retention mechanism. It does NOT
 * introduce a second command lifecycle, a second telemetry store or a
 * second diagnostics subsystem: it plugs into the existing command
 * execution observation seam and the existing consolidated Flight
 * Recorder.
 *
 * HARD RULES
 * ----------
 *   1. SANDBOX CAUSALITY IS NEVER INFERRED FROM AN ERROR STRING. A text
 *      match produces `evidence: "output_inferred"` and an attribution
 *      of `"unknown"` unless the caller supplies STRUCTURED evidence.
 *   2. A PATH OR OPERATION IS NEVER FABRICATED. If the text does not
 *      carry one, the field is absent.
 *   3. APPLICATION OUTPUT IS NEVER PROMOTED TO TRUSTED STRUCTURED
 *      EVIDENCE. Structured evidence comes from a real error OBJECT
 *      (a Node `errno` code, or the sandbox backend's own denial
 *      report), never from parsed stdout.
 *   4. ONLY BOUNDED EXCERPTS ARE RETAINED. The complete command output
 *      is never stored.
 *   5. OBSERVATIONS ARE TASK-SCOPED. A new task never inherits another
 *      task's observations.
 *   6. THE SAME COMMAND RECEIPT NEVER DOUBLE-COUNTS.
 *   7. RETENTION IS BOUNDED, AND OMISSION IS REPORTED EXPLICITLY.
 *
 * COVERAGE HONESTY
 * ----------------
 * The textual detector cannot observe a failure that a subprocess
 * suppresses completely. The coverage of a task is therefore reported as
 * `available`, `partial` or `unavailable` — "unknown" is never
 * presented as "zero".
 */

/**
 * The attribution of a permission failure.
 *
 * - `sandbox_confirmed`: the host supplied STRUCTURED evidence that the
 *   ClineMM sandbox denied the operation.
 * - `host_permission_confirmed`: a STRUCTURED host filesystem error
 *   (a real `EACCES`/`EPERM` from the host process itself).
 * - `read_only_filesystem`: a read-only filesystem (`EROFS`).
 * - `external_policy_confirmed`: a structured denial from an external
 *   policy (e.g. an OS-level security agent).
 * - `unknown`: the failure was recognised, but its source could not be
 *   established. This is the DEFAULT for text-inferred evidence.
 */
export type FilesystemPermissionAttribution =
	| "sandbox_confirmed"
	| "host_permission_confirmed"
	| "read_only_filesystem"
	| "external_policy_confirmed"
	| "unknown";

/**
 * How the observation was obtained.
 *
 * - `structured`: a real error object / backend report.
 * - `output_inferred`: recognised in command output text.
 */
export type FilesystemPermissionEvidence = "structured" | "output_inferred";

/**
 * ONE observed filesystem permission failure.
 */
export interface FilesystemPermissionObservation {
	/** The authoritative task identity. */
	readonly taskId: string;
	/** The authoritative command identity (the receipt id). */
	readonly commandId: string;
	/** When the observation was made. */
	readonly observedAt: number;
	/** The errno, when known. Never inferred from prose alone. */
	readonly errno?: string;
	/** The operation, when known. */
	readonly operation?: string;
	/** The path, when known. */
	readonly path?: string;
	/** The established source attribution. */
	readonly attribution: FilesystemPermissionAttribution;
	/** The evidence quality. */
	readonly evidence: FilesystemPermissionEvidence;
	/** A bounded excerpt of the recognised text. */
	readonly excerpt: string;
}

/**
 * The capture coverage of a task's observation set.
 */
export type FilesystemPermissionCoverage = "available" | "partial" | "unavailable";

/**
 * The bounded excerpt length. Only a short window around the recognised
 * token is retained — never the whole output.
 */
export const FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS = 240;

/**
 * The maximum number of DISTINCT observations retained per task.
 * Overflow is counted, not silently dropped.
 */
export const FILESYSTEM_PERMISSION_MAX_OBSERVATIONS = 200;

/**
 * The maximum number of DISTINCT command RECEIPTS retained per task.
 *
 * The receipt set is the de-duplication authority, so it must be bounded
 * exactly like the observation set: an unbounded receipt set is an
 * unbounded per-task memory growth for a long-running task.
 */
export const FILESYSTEM_PERMISSION_MAX_RECEIPTS = 512;

/**
 * The maximum number of RETAINED OBSERVATION IDENTITIES kept per task.
 *
 * WHY THIS BOUND EXISTS (CORRECTION-01 continuation, F2)
 * -----------------------------------------------------
 * The retained-identity set is the DEDUPLICATION authority (it is what makes
 * exactly-once forwarding survive receipt eviction), but it was itself
 * UNBOUNDED: a task that produced a long stream of distinct denials grew it
 * for the lifetime of the task, and identities were added even for
 * observations the retention bound then OMITTED — so the memory bound and the
 * deduplication memory had different growth curves.
 *
 * The capacity is generous relative to
 * {@link FILESYSTEM_PERMISSION_MAX_OBSERVATIONS} plus
 * {@link FILESYSTEM_PERMISSION_MAX_RECEIPTS}: it exists to make the structure
 * BOUNDED, not to tune retention.
 *
 * EVICTION IS A LOSS OF EXACTNESS, NOT A LOSS OF OBSERVATIONS. When an
 * identity is evicted a REPLAYED delivery of that exact observation can no
 * longer be recognised, so the task's coverage is downgraded to `partial`
 * (see {@link FilesystemPermissionObservationStore.coverageFor}). Claiming
 * `available` would assert an exactly-once property the store can no longer
 * guarantee.
 */
export const FILESYSTEM_PERMISSION_MAX_RETAINED_IDENTITIES = 1024;

/**
 * The recognised errno tokens.
 */
const RECOGNISED_ERRNOS = ["EACCES", "EPERM", "EROFS"] as const;

/**
 * The recognised textual markers.
 */
const RECOGNISED_TEXT_MARKERS = [
	"Permission denied",
	"Operation not permitted",
	"Read-only file system",
	"Access is denied",
] as const;

/**
 * The maximum number of lines scanned for a marker. A pathological
 * output must not turn detection into a quadratic cost.
 *
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01: the bound is
 * EXPORTED so the host can tell whether the detector actually saw the
 * whole output. Output beyond the bound was NOT observed, and the task's
 * coverage must say so instead of claiming "available".
 */
export const FILESYSTEM_PERMISSION_MAX_SCANNED_LINES = 500;

/**
 * A bounded excerpt of the text around a recognised marker.
 *
 * Only the recognised LINE (plus its immediate neighbours) is kept, and
 * it is capped. The complete command output is never retained.
 */
function buildExcerpt(lines: readonly string[], index: number): string {
	const window = lines.slice(Math.max(0, index - 1), index + 2).join(" | ");
	return window.length > FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS
		? `${window.slice(0, FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS)}…`
		: window;
}

/**
 * Extract the path a permission error refers to, when the line carries
 * one. NEVER fabricated: absent a path-shaped token, the caller omits
 * the field.
 */
function extractPath(line: string): string | undefined {
	const quoted = line.match(/'([^']{2,4096})'/);
	if (quoted?.[1]) return quoted[1];
	const trailing = line.match(
		/([/~][^\s:]*)\s*:\s*(?:Permission denied|Operation not permitted|Read-only file system|Access is denied)/,
	);
	if (trailing?.[1]) return trailing[1];
	return undefined;
}

/**
 * Extract the operation a permission error refers to, when the line
 * carries one (e.g. `open`, `mkdir`, `rename`, `unlink`, `chmod`).
 */
function extractOperation(line: string): string | undefined {
	const match = line.match(
		/\b(open|openat|mkdir|mkdirat|rename|unlink|rmdir|chmod|chown|stat|link|symlink|write|read|scandir|access)\b/,
	);
	return match?.[1];
}

/**
 * Detect filesystem permission failures in command OUTPUT.
 *
 * Every match yields an observation with `evidence: "output_inferred"`
 * unless the caller supplies REAL structured evidence for the same
 * command. A textual match alone NEVER establishes sandbox causality.
 */
export function detectFilesystemPermissionErrors(
	text: string,
	options: {
		readonly taskId: string;
		readonly commandId: string;
		readonly observedAt?: number;
		/** REAL structured evidence for this command, when available. */
		readonly structuredAttribution?: FilesystemPermissionAttribution;
		/** REAL structured errno, when available. */
		readonly structuredErrno?: string;
	},
): FilesystemPermissionObservation[] {
	return [...scanFilesystemPermissionErrors(text, options).observations]
}

/**
 * The result of a scan: the observations AND whether the whole output was
 * actually seen.
 *
 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (W2 D3):
 * output that was DROPPED before detection is not "no failures found" —
 * it is "unknown". `truncated` is the truthful signal the host needs to
 * mark the task's capture coverage `partial` instead of `available`.
 */
export interface FilesystemPermissionScanResult {
	readonly observations: readonly FilesystemPermissionObservation[];
	/** True when the output exceeded the scanned-line bound. */
	readonly truncated: boolean;
}

/**
 * Scan command output for filesystem permission failures AND report
 * whether the whole output was seen.
 */
export function scanFilesystemPermissionErrors(
	text: string,
	options: {
		readonly taskId: string;
		readonly commandId: string;
		readonly observedAt?: number;
		readonly structuredAttribution?: FilesystemPermissionAttribution;
		readonly structuredErrno?: string;
	},
): FilesystemPermissionScanResult {
	if (typeof text !== "string" || text.length === 0) {
		return { observations: [], truncated: false }
	}
	const lines = text.split("\n");
	const limit = Math.min(lines.length, FILESYSTEM_PERMISSION_MAX_SCANNED_LINES);
	const truncated = lines.length > FILESYSTEM_PERMISSION_MAX_SCANNED_LINES;
	const observations: FilesystemPermissionObservation[] = [];
	const seen = new Set<string>();

	for (let i = 0; i < limit; i++) {
		const line = lines[i] ?? "";
		let errno: string | undefined;
		let matched = false;
		for (const candidate of RECOGNISED_ERRNOS) {
			if (line.includes(candidate)) {
				errno = candidate;
				matched = true;
				break;
			}
		}
		if (!matched) {
			for (const marker of RECOGNISED_TEXT_MARKERS) {
				if (line.includes(marker)) {
					matched = true;
					break;
				}
			}
		}
		if (!matched) continue;

		const isStructured = options.structuredAttribution !== undefined;
		const effectiveErrno = isStructured
			? (options.structuredErrno ?? errno)
			: errno;
		// A textual match alone NEVER establishes sandbox causality.
		const attribution: FilesystemPermissionAttribution = isStructured
			? (options.structuredAttribution as FilesystemPermissionAttribution)
			: effectiveErrno === "EROFS"
				? "read_only_filesystem"
				: "unknown";

		const path = extractPath(line);
		const operation = extractOperation(line);
		const key = `${effectiveErrno ?? ""}|${operation ?? ""}|${path ?? ""}|${attribution}`;
		if (seen.has(key)) continue;
		seen.add(key);

		observations.push({
			taskId: options.taskId,
			commandId: options.commandId,
			observedAt: options.observedAt ?? Date.now(),
			...(effectiveErrno ? { errno: effectiveErrno } : {}),
			...(operation ? { operation } : {}),
			...(path ? { path } : {}),
			attribution,
			evidence: isStructured ? "structured" : "output_inferred",
			excerpt: buildExcerpt(lines, i),
		});
	}
	return { observations, truncated }
}

/**
 * Build a STRUCTURED observation from a real error object.
 *
 * The error's OWN `errno`/`code` is the only source of the errno. A
 * generic `Error` with no errno yields an observation with NO errno
 * field — the value is never fabricated.
 *
 * Returns `undefined` when the error is not a filesystem permission
 * failure at all.
 */
export function observationFromError(
	error: unknown,
	context: {
		readonly taskId: string;
		readonly commandId: string;
		readonly observedAt?: number;
		readonly attribution: FilesystemPermissionAttribution;
	},
): FilesystemPermissionObservation | undefined {
	const candidate = error as
		| {
				code?: unknown;
				errno?: unknown;
				syscall?: unknown;
				path?: unknown;
				message?: unknown;
		  }
		| undefined;
	const code =
		typeof candidate?.code === "string"
			? candidate.code
			: typeof candidate?.errno === "string"
				? candidate.errno
				: undefined;
	const errno =
		code && (RECOGNISED_ERRNOS as readonly string[]).includes(code)
			? code
			: undefined;
	const message =
		typeof candidate?.message === "string" ? candidate.message : undefined;
	const isPermission =
		errno !== undefined ||
		(message !== undefined &&
			RECOGNISED_TEXT_MARKERS.some((marker) => message.includes(marker)));
	if (!isPermission) return undefined;
	const path =
		typeof candidate?.path === "string" && candidate.path.length > 0
			? candidate.path
			: message
				? extractPath(message)
				: undefined;
	const operation =
		typeof candidate?.syscall === "string" ? candidate.syscall : undefined;
	return {
		taskId: context.taskId,
		commandId: context.commandId,
		observedAt: context.observedAt ?? Date.now(),
		...(errno ? { errno } : {}),
		...(operation ? { operation } : {}),
		...(path ? { path } : {}),
		attribution: context.attribution,
		evidence: "structured",
		excerpt:
			message && message.length > FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS
				? `${message.slice(0, FILESYSTEM_PERMISSION_EXCERPT_MAX_CHARS)}…`
				: (message ?? ""),
	};
}

/**
 * The TASK-SCOPED observation store.
 *
 * This is the retention authority for a task's permission observations.
 * It is deliberately a plain, in-process, task-keyed structure — NOT a
 * second telemetry store — and it is the SAME object the completion
 * report and the Flight Recorder read from, so the two can never
 * disagree.
 *
 * Conservation properties:
 *
 *   - TASK-SCOPED: observations are filed under `taskId`. A different
 *     task never sees them.
 *   - IDEMPOTENT: filing the SAME command receipt twice does not
 *     double-count (the command id is the receipt identity).
 *   - BOUNDED: at most {@link FILESYSTEM_PERMISSION_MAX_OBSERVATIONS}
 *     DISTINCT observations per task; further distinct observations
 *     increment an omission counter that the report surfaces.
 *   - AN ERROR FOLLOWED BY A SUCCESS REMAINS: a later successful command
 *     never removes an earlier observation.
 */
export class FilesystemPermissionObservationStore {
	private readonly byTask = new Map<
		string,
		{
			readonly observations: FilesystemPermissionObservation[];
			/**
			 * The retained receipts, keyed by `<task>::<command>`. The value
			 * is the set of DISTINCT observation identities already retained
			 * for that receipt.
			 *
			 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01
			 * (W2 D1/D2): the predecessor keyed the receipt set by receipt
			 * ALONE, so the SECOND distinct observation of the SAME command
			 * receipt was silently dropped — one command could never
			 * contribute more than one observation. The receipt identity
			 * AND the observation identity are both required now.
			 */
			readonly receipts: Map<string, Set<string>>;
			/**
			 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01 (F2):
			 * the DEDUPLICATION authority, independent of the receipt
			 * bookkeeping.
			 *
			 * The predecessor used the per-receipt identity set as the
			 * deduplication authority, so evicting a receipt from the
			 * BOUNDED receipt set destroyed the deduplication memory for
			 * that receipt and a replayed delivery duplicated its
			 * observation. The retained identities are therefore tracked
			 * separately: EVICTION AFFECTS ACCOUNTING, NEVER EXACTLY-ONCE
			 * FORWARDING.
			 */
			readonly retainedIdentities: Set<string>;
			/**
			 * Observations OMITTED by the retention bound. Exposed
			 * separately from receipts, because the two are different
			 * facts.
			 */
			omittedCount: number;
			/**
			 * Receipts EVICTED from the bounded receipt set.
			 *
			 * ACT-CLINEMM-SANDBOX-TOOLCHAIN-ERGONOMICS-01-CORRECTION-01
			 * (F2): receipt eviction is NOT an observation omission. The
			 * predecessor incremented `omittedCount` on eviction, so the
			 * report conflated "we forgot a receipt" with "we dropped an
			 * observation", and each eviction also destroyed the
			 * deduplication memory of that receipt.
			 */
			evictedReceiptCount: number;
			/**
			 * RETAINED IDENTITIES EVICTED by the deduplication bound.
			 *
			 * ACT-...-CORRECTION-01 continuation (F2): the third distinct
			 * fact. Once an identity is evicted, a REPLAYED delivery of that
			 * observation can no longer be recognised as a duplicate, so the
			 * store can no longer promise exactly-once forwarding for the
			 * task — `coverageFor` therefore reports `partial` instead of
			 * `available`. No RETAINED observation is discarded by this
			 * eviction; only the deduplication memory is.
			 */
			evictedIdentityCount: number;
			/**
			 * Whether EXACT REPLAY ACCOUNTING is known to be unavailable for
			 * this task (a bounded identity/retired-task memory overflowed).
			 * Exposed through `coverageFor` as `partial`.
			 */
			replayAccountingInexact: boolean;
		}
	>();

	/**
	 * The task bucket, created on demand.
	 *
	 * Every task-scoped structure lives inside the bucket, so retiring a task
	 * (`clearTask`) releases ALL of it — including the replay-accounting
	 * flag — and no per-task memory can outlive the task.
	 */
	private ensureBucket(taskId: string) {
		let bucket = this.byTask.get(taskId);
		if (!bucket) {
			bucket = {
				observations: [],
				receipts: new Map<string, Set<string>>(),
				retainedIdentities: new Set<string>(),
				omittedCount: 0,
				evictedReceiptCount: 0,
				evictedIdentityCount: 0,
				replayAccountingInexact: false,
			};
			this.byTask.set(taskId, bucket);
		}
		return bucket;
	}

	/**
	 * The identity of ONE observation within a receipt. Two observations of
	 * the same command that differ in errno / operation / path /
	 * attribution are DISTINCT observations and are both retained.
	 */
	private static observationIdentity(
		observation: FilesystemPermissionObservation,
	): string {
		return [
			observation.commandId,
			observation.errno ?? "",
			observation.operation ?? "",
			observation.path ?? "",
			observation.attribution,
			observation.evidence,
		].join("|");
	}

	/**
	 * File observations for a task. Returns the observations actually
	 * retained (deduplicated against the receipt + observation identity),
	 * so the caller can forward exactly those to the Flight Recorder — the
	 * recorder and the completion report then carry the SAME set.
	 */
	record(
		observations: readonly FilesystemPermissionObservation[],
	): readonly FilesystemPermissionObservation[] {
		if (observations.length === 0) return [];
		const taskId = observations[0]!.taskId;
		const bucket = this.ensureBucket(taskId);
		const added: FilesystemPermissionObservation[] = [];
		for (const observation of observations) {
			// A receipt is identified by (task, command); an observation
			// within it by its own identity. Re-processing the SAME
			// observation must not double-count, but a SECOND DISTINCT
			// observation of the SAME command must be retained.
			//
			// ACT-...-CORRECTION-01 (F2): deduplication is decided by the
			// task-scoped RETAINED IDENTITIES, not by the receipt's own set.
			// A receipt evicted from the bounded receipt set must never be
			// able to duplicate an observation it already contributed.
			const receiptKey = `${observation.taskId}::${observation.commandId}`;
			const observationIdentity =
				FilesystemPermissionObservationStore.observationIdentity(observation);
			if (bucket.retainedIdentities.has(observationIdentity)) continue;
			// SECONDARY guard (F2 continuation): while the receipt itself is
			// still retained, its own identity set is an additional exact
			// memory. It is NOT the deduplication authority (a evicted receipt
			// must not be able to resurrect a duplicate), but it lets the store
			// keep exactness even after the identity bound below evicts an
			// older identity of a receipt that is still live.
			const retainedForReceipt = bucket.receipts.get(receiptKey);
			if (retainedForReceipt?.has(observationIdentity)) continue;
			bucket.retainedIdentities.add(observationIdentity);
			// The deduplication memory is BOUNDED (F2 continuation). Evicting
			// the oldest identity is a loss of EXACTNESS — a replayed delivery
			// of that observation can no longer be recognised — so it is
			// counted separately and downgrades coverage to `partial`. It never
			// discards a retained observation.
			while (
				bucket.retainedIdentities.size >
				FILESYSTEM_PERMISSION_MAX_RETAINED_IDENTITIES
			) {
				const oldestIdentity = bucket.retainedIdentities.values().next();
				if (oldestIdentity.done) break;
				bucket.retainedIdentities.delete(oldestIdentity.value);
				bucket.evictedIdentityCount += 1;
			}
			if (!bucket.receipts.has(receiptKey)) {
				bucket.receipts.set(receiptKey, new Set<string>());
				// The receipt set is bounded: an unbounded receipt set is an
				// unbounded per-task memory growth. The eviction is accounted
				// as an EVICTION — never as an omitted observation.
				while (
					bucket.receipts.size > FILESYSTEM_PERMISSION_MAX_RECEIPTS
				) {
					const oldest = bucket.receipts.keys().next();
					if (oldest.done) break;
					bucket.receipts.delete(oldest.value);
					bucket.evictedReceiptCount += 1;
				}
			}
			bucket.receipts.get(receiptKey)!.add(observationIdentity);
			if (
				bucket.observations.length >= FILESYSTEM_PERMISSION_MAX_OBSERVATIONS
			) {
				bucket.omittedCount += 1;
				continue;
			}
			bucket.observations.push(observation);
			added.push(observation);
		}
		return added;
	}

	/**
	 * How many DISTINCT command receipts are retained for a task.
	 *
	 * Bounded by {@link FILESYSTEM_PERMISSION_MAX_RECEIPTS}.
	 */
	retainedReceiptCountFor(taskId: string): number {
		return this.byTask.get(taskId)?.receipts.size ?? 0;
	}

	/** The retained observations for a task (empty when none). */
	observationsFor(taskId: string): readonly FilesystemPermissionObservation[] {
		return this.byTask.get(taskId)?.observations ?? [];
	}

	/** How many distinct observations were omitted by the retention bound. */
	omittedCountFor(taskId: string): number {
		return this.byTask.get(taskId)?.omittedCount ?? 0;
	}

	/**
	 * How many command RECEIPTS were evicted from the bounded receipt set.
	 *
	 * ACT-...-CORRECTION-01 (F2): this is a DIFFERENT fact from
	 * {@link omittedCountFor} — receipt eviction loses de-duplication
	 * bookkeeping, not observations (the observations themselves stay
	 * retained, and their identities stay deduplicated).
	 */
	evictedReceiptCountFor(taskId: string): number {
		return this.byTask.get(taskId)?.evictedReceiptCount ?? 0;
	}

	/**
	 * How many RETAINED OBSERVATION IDENTITIES were evicted by the
	 * deduplication bound.
	 *
	 * ACT-...-CORRECTION-01 continuation (F2): the third distinct fact. A
	 * non-zero count means a REPLAYED delivery can no longer be recognised,
	 * i.e. the store can no longer promise exactly-once forwarding for this
	 * task — which is exactly what `coverageFor` reports as `partial`.
	 */
	evictedIdentityCountFor(taskId: string): number {
		return this.byTask.get(taskId)?.evictedIdentityCount ?? 0;
	}

	/**
	 * Mark that EXACT REPLAY ACCOUNTING cannot be guaranteed for a task.
	 *
	 * The deduplication memory is bounded, and the retired-task identity
	 * memory is bounded too. When either bound is exceeded the store (or the
	 * host runtime) loses the ability to PROVE that a re-delivered command is
	 * a duplicate — or, for the retired set, that a task id was never retired
	 * and evicted. The honest response is to expose that limitation once, on
	 * the task, so `coverageFor` reports `partial` instead of `available`.
	 *
	 * The flag lives in the task bucket, so its lifetime is the task's
	 * lifetime — this adds no second unbounded structure.
	 */
	markReplayAccountingInexact(taskId: string): void {
		const bucket = this.ensureBucket(taskId);
		bucket.replayAccountingInexact = true;
	}

	/** Whether exact replay accounting is known to be unavailable. */
	hasInexactReplayAccounting(taskId: string): boolean {
		return this.byTask.get(taskId)?.replayAccountingInexact ?? false;
	}

	/**
	 * The capture coverage of a task.
	 *
	 * `unavailable` — the task has no observation channel at all (the
	 * host never ran a command through the observed seam).
	 * `available` — at least one command was observed and no output was
	 * lost before observation.
	 * `partial` — observations exist but output may have been lost,
	 * evicted or truncated before observation, or the retention bound
	 * omitted detail.
	 */
	coverageFor(
		taskId: string,
		context: { readonly observedCommands: number; readonly lostOutput: boolean },
	): FilesystemPermissionCoverage {
		if (this.hasInexactReplayAccounting(taskId)) return "partial";
		if (context.observedCommands === 0) return "unavailable";
		if (context.lostOutput) return "partial";
		if (this.omittedCountFor(taskId) > 0) return "partial";
		// ACT-...-CORRECTION-01 (F2): an EVICTED receipt is its own loss of
		// fidelity, accounted separately from omitted observations, and it
		// must surface as `partial` rather than being folded into the
		// omission count.
		if (this.evictedReceiptCountFor(taskId) > 0) return "partial";
		// ACT-...-CORRECTION-01 continuation (F2): the DEDUPLICATION MEMORY is
		// bounded too. Once an identity is evicted, a replayed delivery of that
		// observation cannot be recognised, so exact replay accounting is no
		// longer available for this task — the limitation is EXPOSED as
		// `partial` rather than hidden behind an `available` claim.
		if (this.evictedIdentityCountFor(taskId) > 0) return "partial";
		// ACT-...-CORRECTION-01 continuation (F2): when the BOUNDED retired-task
		// identity memory overflowed, or the deduplication bound evicted an
		// identity, the host cannot PROVE a re-delivery is a duplicate. The
		// limitation is EXPOSED as `partial` rather than hidden behind an
		// `available` claim.
		if (this.hasInexactReplayAccounting(taskId)) return "partial";
		return "available";
	}

	/** Whether the store holds state for a task. */
	hasTask(taskId: string): boolean {
		return this.byTask.has(taskId);
	}

	/**
	 * Re-open a task through the AUTHORIZED lifecycle.
	 *
	 * The cleared state is GONE (it is not restored), but the fresh bucket
	 * ESTABLISHES the identity: its presence is the marker that this task was
	 * admitted, so a later delivery for it is a KNOWN task rather than an
	 * unknown id the bounded retired-task memory may have forgotten.
	 */
	beginTask(taskId: string): void {
		this.byTask.delete(taskId);
		this.ensureBucket(taskId);
	}

	/** Drop a task's observations (task end / task switch). */
	clearTask(taskId: string): void {
		this.byTask.delete(taskId);
	}
}
