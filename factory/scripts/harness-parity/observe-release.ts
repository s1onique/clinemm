#!/usr/bin/env bun
/**
 * ACT-CLINEMM-CHP-04-B-C1 — bounded READ-ONLY stable-release metadata observer.
 *
 * Connects the canonical upstream release metadata to the existing observation
 * interface (`--release-observation <json>`) of maintain-comparison.ts.
 *
 * Contract:
 *   - ONE fixed canonical endpoint (confirmed by factory/inventories/harness-parity/
 *     pins.json: repository anomalyco/opencode):
 *       https://api.github.com/repos/anomalyco/opencode/releases/latest
 *     The endpoint is a constant. It is NEVER supplied by the caller, the
 *     project content or the model, and no other repository is queried.
 *   - NO credentials: no Authorization header and no token read from the
 *     environment. A read-only, unauthenticated public metadata read.
 *   - BOUNDED: a hard timeout and a maximum response size; no retries, no
 *     redirects, no pagination, no source fetch, no install, no execution.
 *   - METADATA ONLY: GitHub release metadata is NOT proof of a commit or tree.
 *     `tag_name` is recorded as `tag`; `commit`/`tree` stay null. `target_commitish`
 *     is usually a branch name and is recorded only inside `metadata`, never as
 *     a commit identity.
 *   - The retrieval time is recorded ONLY here (this observation file), never
 *     in the deterministic drift report.
 *
 * Outcome vocabulary (`observation_status`):
 *   OBSERVED            a single latest-release object with a tag_name and
 *                       boolean draft/prerelease was read
 *   UNAVAILABLE         the read failed (transport error)
 *   TIMEOUT             the bounded timeout elapsed
 *   HTTP_ERROR          non-200 response (not 403/429)
 *   RATE_LIMITED        HTTP 403 or 429 (rate limited / forbidden)
 *   INVALID_RESPONSE    unparseable, unexpected shape, missing fields or body
 *                       larger than the size bound
 *
 * The detector maps every non-OBSERVED status to METADATA_UNAVAILABLE with
 * freshness UNKNOWN, so a failed observation retains the offline local drift
 * report and never claims a fresh upstream.
 *
 * Usage:
 *   bun factory/scripts/harness-parity/observe-release.ts --out <file.json>
 */
import { writeFileSync } from "node:fs";
import { ACT_ID } from "./maintain-comparison";

export const CANONICAL_RELEASE_ENDPOINT = "https://api.github.com/repos/anomalyco/opencode/releases/latest";
/** The canonical upstream repository confirmed by pins/recon. */
export const CANONICAL_REPOSITORY = "anomalyco/opencode";
export const DEFAULT_TIMEOUT_MS = 5000;
export const MAX_TIMEOUT_MS = 30000;
export const DEFAULT_MAX_BYTES = 65536;
export const MAX_RESPONSE_BYTES = 1048576;

export const OBSERVATION_STATUS = {
	OBSERVED: "OBSERVED",
	UNAVAILABLE: "UNAVAILABLE",
	TIMEOUT: "TIMEOUT",
	HTTP_ERROR: "HTTP_ERROR",
	RATE_LIMITED: "RATE_LIMITED",
	INVALID_RESPONSE: "INVALID_RESPONSE",
} as const;

export interface ReleaseObservationFile {
	readonly schema_version: 1;
	readonly act_id: string;
	readonly retrieval_time: string;
	readonly source: string;
	readonly observation_status: string;
	readonly reason: string | null;
	readonly tag: string | null;
	/** Always null: release metadata is not a verified commit identity. */
	readonly commit: null;
	/** Always null: release metadata is not a verified tree identity. */
	readonly tree: null;
	readonly prerelease: boolean;
	readonly draft: boolean;
	readonly metadata_only: true;
	readonly metadata: {
		readonly tag_name: string;
		readonly draft: boolean;
		readonly prerelease: boolean;
		readonly target_commitish: string | null;
		readonly published_at: string | null;
	} | null;
}

export interface ReadLatestReleaseOptions {
	readonly fetchImpl?: (url: string, init: Record<string, unknown>) => Promise<any>;
	readonly timeoutMs?: number;
	readonly maxBytes?: number;
	readonly now?: () => Date;
}

function clamp(value: number | undefined, fallback: number, max: number): number {
	const n = typeof value === "number" && Number.isFinite(value) ? Math.floor(value) : fallback;
	if (n < 100) return 100;
	return n > max ? max : n;
}

export async function readLatestRelease(options: ReadLatestReleaseOptions = {}): Promise<ReleaseObservationFile> {
	const fetchImpl =
		options.fetchImpl ?? ((url: string, init: Record<string, unknown>) => (globalThis.fetch as any)(url, init));
	const timeoutMs = clamp(options.timeoutMs, DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS);
	const maxBytes = clamp(options.maxBytes, DEFAULT_MAX_BYTES, MAX_RESPONSE_BYTES);
	const retrieval_time = (options.now ?? (() => new Date()))().toISOString();

	const base = {
		schema_version: 1 as const,
		act_id: ACT_ID,
		retrieval_time,
		source: CANONICAL_RELEASE_ENDPOINT,
	};
	const unavailable = (status: string, reason: string): ReleaseObservationFile => ({
		...base,
		observation_status: status,
		reason,
		tag: null,
		commit: null,
		tree: null,
		prerelease: false,
		draft: false,
		metadata_only: true,
		metadata: null,
	});

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeoutMs);
	try {
		const res = await fetchImpl(CANONICAL_RELEASE_ENDPOINT, {
			signal: controller.signal,
			redirect: "error",
			headers: {
				accept: "application/vnd.github+json",
				"user-agent": "clinemm-harness-parity-release-observer",
				"x-github-api-version": "2022-11-28",
			},
		});
		const status = Number(res?.status ?? 0);
		if (status === 403 || status === 429) {
			return unavailable(OBSERVATION_STATUS.RATE_LIMITED, `HTTP ${status} (rate limited or forbidden)`);
		}
		if (status !== 200) return unavailable(OBSERVATION_STATUS.HTTP_ERROR, `HTTP ${status}`);

		// Bounded body read: never buffer more than maxBytes.
		let bodyText = "";
		const body = res?.body;
		if (body && typeof body.getReader === "function") {
			const reader = body.getReader();
			const chunks: Uint8Array[] = [];
			let total = 0;
			for (;;) {
				const step = await reader.read();
				if (step.done) break;
				const value = step.value as Uint8Array | undefined;
				if (!value) continue;
				total += value.byteLength;
				if (total > maxBytes) {
					try {
						await reader.cancel();
					} catch {
						/* bounded read: cancel is best effort */
					}
					return unavailable(OBSERVATION_STATUS.INVALID_RESPONSE, `response exceeds ${maxBytes} bytes`);
				}
				chunks.push(value);
			}
			const merged = new Uint8Array(total);
			let offset = 0;
			for (const c of chunks) {
				merged.set(c, offset);
				offset += c.byteLength;
			}
			bodyText = new TextDecoder().decode(merged);
		} else if (typeof res?.text === "function") {
			bodyText = String(await res.text());
			if (Buffer.byteLength(bodyText, "utf8") > maxBytes) {
				return unavailable(OBSERVATION_STATUS.INVALID_RESPONSE, `response exceeds ${maxBytes} bytes`);
			}
		} else {
			return unavailable(OBSERVATION_STATUS.INVALID_RESPONSE, "response has no readable body");
		}
		return evaluateReleaseMetadata(base, bodyText);
	} catch (error) {
		const err = error as { name?: string; message?: string } | undefined;
		const aborted = controller.signal.aborted || err?.name === "AbortError" || err?.name === "TimeoutError";
		if (aborted) {
			return unavailable(OBSERVATION_STATUS.TIMEOUT, `metadata read exceeded ${timeoutMs}ms`);
		}
		return unavailable(OBSERVATION_STATUS.UNAVAILABLE, `metadata read failed: ${err?.message ?? String(error)}`);
	} finally {
		clearTimeout(timer);
	}
}

/** Parse and validate a latest-release metadata body (pure, inert). */
export function evaluateReleaseMetadata(
	base: { schema_version: 1; act_id: string; retrieval_time: string; source: string },
	bodyText: string,
): ReleaseObservationFile {
	const unavailable = (status: string, reason: string): ReleaseObservationFile => ({
		...base,
		observation_status: status,
		reason,
		tag: null,
		commit: null,
		tree: null,
		prerelease: false,
		draft: false,
		metadata_only: true,
		metadata: null,
	});
	let parsed: unknown;
	try {
		parsed = JSON.parse(bodyText);
	} catch {
		return unavailable(OBSERVATION_STATUS.INVALID_RESPONSE, "response is not valid JSON");
	}
	if (Array.isArray(parsed)) {
		return unavailable(OBSERVATION_STATUS.INVALID_RESPONSE, "expected a single latest-release object, received an array");
	}
	if (!parsed || typeof parsed !== "object") {
		return unavailable(OBSERVATION_STATUS.INVALID_RESPONSE, "response is not an object");
	}
	const obj = parsed as Record<string, unknown>;
	const tag = obj.tag_name;
	if (typeof tag !== "string" || tag.trim().length === 0) {
		return unavailable(OBSERVATION_STATUS.INVALID_RESPONSE, "release metadata has no tag_name");
	}
	if (typeof obj.draft !== "boolean" || typeof obj.prerelease !== "boolean") {
		return unavailable(OBSERVATION_STATUS.INVALID_RESPONSE, "release metadata omits boolean draft/prerelease");
	}
	return {
		...base,
		observation_status: OBSERVATION_STATUS.OBSERVED,
		reason: null,
		tag,
		commit: null,
		tree: null,
		prerelease: obj.prerelease,
		draft: obj.draft,
		metadata_only: true,
		metadata: {
			tag_name: tag,
			draft: obj.draft,
			prerelease: obj.prerelease,
			target_commitish: typeof obj.target_commitish === "string" ? obj.target_commitish : null,
			published_at: typeof obj.published_at === "string" ? obj.published_at : null,
		},
	};
}

function usage(): string {
	return "usage: observe-release.ts --out <observation.json>";
}

async function main(): Promise<number> {
	const argv = process.argv.slice(2);
	const i = argv.indexOf("--out");
	const out = i === -1 ? null : (argv[i + 1] ?? null);
	if (!out) {
		process.stderr.write(usage() + "\n");
		return 2;
	}
	const observation = await readLatestRelease();
	writeFileSync(out, JSON.stringify(observation, null, "\t") + "\n", "utf8");
	process.stdout.write(
		JSON.stringify(
			{
				act_id: ACT_ID,
				source: observation.source,
				observation_status: observation.observation_status,
				tag: observation.tag,
				out,
			},
			null,
			"\t",
		) + "\n",
	);
	return 0;
}

if (import.meta.main) {
	main()
		.then((code) => process.exit(code))
		.catch((error) => {
			process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
			process.exit(1);
		});
}
