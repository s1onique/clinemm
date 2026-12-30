/**
 * ACT-CLINEMM-ALM-02-C4 (W2/W4) — typed trace admission for the observed relation.
 *
 * Decodes the independently captured C4 observed rows, performs EXPLICIT type
 * validation, projects each row onto the typed `TraceOccurrence` inputs of the
 * verified relation model (alm02c4.observed-relation.dfy) using ONLY measured
 * row fields, and emits a transient ACT-owned Dafny trace file that imports the
 * verified contract and computes the relation results through
 * alm02c4.relation-harness.dfy.
 *
 * No new Python application code: the compiled target is `dafny run --target:py`.
 * Usage: bun tools/formal-verification/verification/alm02c4.trace-admission.ts <rows.jsonl> <outFile> [receipt.json]
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";

export interface AdmittedTraceInput {
	readonly key: string;
	readonly cardPublished: boolean;
	readonly matchedYes: number;
	readonly matchedNo: number;
	readonly foreignAttempts: number;
	readonly explicitApprovals: number;
	readonly prepareAttempts: number;
	readonly prepareFailures: number;
	readonly observedStarts: number;
	readonly shadowAllow: boolean;
	readonly learnEligible: boolean;
	readonly learnOn: boolean;
	readonly consentBound: boolean;
	readonly reservationAttempted: boolean;
	readonly reservationSucceeded: boolean;
	readonly prepareSeqPresent: boolean;
	readonly spawnSeqPresent: boolean;
	readonly prepareBeforeSpawn: boolean;
}

function fail(message: string): never {
	throw new Error(`alm02c4 trace admission: ${message}`);
}

function num(v: unknown, field: string, key: string): number {
	if (typeof v !== "number" || !Number.isInteger(v) || v < 0)
		fail(`row ${key}: ${field} is not a non-negative integer`);
	return v;
}

function bool(v: unknown, field: string, key: string): boolean {
	if (typeof v !== "boolean") fail(`row ${key}: ${field} is not a boolean`);
	return v;
}

function str(v: unknown, field: string, key: string): string {
	if (typeof v !== "string" || v.length === 0)
		fail(`row ${key}: ${field} is not a non-empty string`);
	return v;
}

export function projectRow(raw: unknown): AdmittedTraceInput {
	if (raw === null || typeof raw !== "object" || Array.isArray(raw))
		fail("row is not an object");
	const r = raw as Record<string, unknown>;
	const key = str(r.key, "key", "?");
	const cards = num(r.cards, "cards", key);
	const explicitApprovals = num(r.explicitApprovals, "explicitApprovals", key);
	const prepareAttempts = num(r.prepareAttempts, "prepareAttempts", key);
	const prepareFailures = num(r.prepareFailures, "prepareFailures", key);
	const starts = num(r.starts, "starts", key);
	if (!Array.isArray(r.resolutions))
		fail(`row ${key}: resolutions is not an array`);
	if (!Array.isArray(r.reservations))
		fail(`row ${key}: reservations is not an array`);
	if (r.order === null || typeof r.order !== "object")
		fail(`row ${key}: order is not an object`);
	const order = r.order as Record<string, unknown>;
	const decisionKind =
		r.decisionKind === null ? null : str(r.decisionKind, "decisionKind", key);
	// Strict enum: an unknown verdict must be rejected, never coerced to "not allow".
	if (
		decisionKind !== null &&
		decisionKind !== "allow" &&
		decisionKind !== "ask"
	)
		fail(`row ${key}: decisionKind is not an allowed verdict`);
	// Strict type: the declared delivery marker must be a boolean (no coercion).
	bool(r.deliveredMarker, "deliveredMarker", key);
	const learnDisposition =
		r.learnDisposition === undefined || r.learnDisposition === null
			? null
			: str(r.learnDisposition, "learnDisposition", key);
	const globalLearnPreference = bool(
		r.globalLearnPreference,
		"globalLearnPreference",
		key,
	);
	const consentTokenGeneration =
		r.consentTokenGeneration === null || r.consentTokenGeneration === undefined
			? null
			: num(r.consentTokenGeneration, "consentTokenGeneration", key);
	const learnEnvelopeBound = bool(
		r.learnEnvelopeBound,
		"learnEnvelopeBound",
		key,
	);

	let matchedYes = 0;
	let matchedNo = 0;
	let foreignAttempts = 0;
	for (const res of r.resolutions as unknown[]) {
		if (res === null || typeof res !== "object")
			fail(`row ${key}: resolution is not an object`);
		const rr = res as Record<string, unknown>;
		const tag = str(rr.tag, "resolution.tag", key);
		const matched = bool(
			rr.matchedPublishedCard,
			"resolution.matchedPublishedCard",
			key,
		);
		if (!matched) {
			foreignAttempts += 1;
			continue;
		}
		if (tag === "handled_yes") matchedYes += 1;
		else if (tag === "handled_no") matchedNo += 1;
		else if (tag !== "not_handled")
			fail(`row ${key}: unknown resolution tag ${tag}`);
	}

	let reservationAttempted = false;
	let reservationSucceeded = false;
	for (const res of r.reservations as unknown[]) {
		if (res === null || typeof res !== "object")
			fail(`row ${key}: reservation is not an object`);
		const rr = res as Record<string, unknown>;
		reservationAttempted = true;
		if (bool(rr.returned, "reservation.returned", key))
			reservationSucceeded = true;
	}

	const prepareSeq = order.prepareSeq;
	const spawnSeq = order.spawnSeq;
	if (prepareSeq !== null && prepareSeq !== undefined)
		num(prepareSeq, "order.prepareSeq", key);
	if (spawnSeq !== null && spawnSeq !== undefined)
		num(spawnSeq, "order.spawnSeq", key);
	const prepareSeqPresent = prepareSeq !== null && prepareSeq !== undefined;
	const spawnSeqPresent = spawnSeq !== null && spawnSeq !== undefined;
	const prepareBeforeSpawn =
		prepareSeqPresent &&
		spawnSeqPresent &&
		(prepareSeq as number) < (spawnSeq as number);

	return {
		key,
		cardPublished: cards >= 1,
		matchedYes,
		matchedNo,
		foreignAttempts,
		explicitApprovals,
		prepareAttempts,
		prepareFailures,
		observedStarts: starts,
		shadowAllow: decisionKind === "allow",
		learnEligible:
			reservationAttempted || learnDisposition === "learn_admitted",
		learnOn: globalLearnPreference,
		consentBound: consentTokenGeneration !== null && learnEnvelopeBound,
		reservationAttempted,
		reservationSucceeded,
		prepareSeqPresent,
		spawnSeqPresent,
		prepareBeforeSpawn,
	};
}

function b(v: boolean): string {
	return v ? "true" : "false";
}

function occurrenceLiteral(t: AdmittedTraceInput): string {
	return (
		"TraceOccurrence(" +
		[
			b(t.cardPublished),
			String(t.matchedYes),
			String(t.matchedNo),
			String(t.foreignAttempts),
			String(t.explicitApprovals),
			String(t.prepareAttempts),
			String(t.prepareFailures),
			String(t.observedStarts),
			b(t.shadowAllow),
			b(t.learnEligible),
			b(t.learnOn),
			b(t.consentBound),
			b(t.reservationAttempted),
			b(t.reservationSucceeded),
			b(t.prepareSeqPresent),
			b(t.spawnSeqPresent),
			b(t.prepareBeforeSpawn),
		].join(", ") +
		")"
	);
}

export function generateTraceDafny(
	inputs: readonly AdmittedTraceInput[],
	harnessPath: string,
	inputSha: string,
): string {
	const lines: string[] = [];
	lines.push(
		"// GENERATED — transient ACT-CLINEMM-ALM-02-C4 typed trace evaluator.",
	);
	lines.push(`// inputSha256=${inputSha}`);
	lines.push(`include "${harnessPath}"`);
	lines.push("");
	lines.push("function AdmittedRows(): seq<(string, TraceOccurrence)> {");
	lines.push("\t[");
	inputs.forEach((t, i) => {
		const sep = i + 1 < inputs.length ? "," : "";
		lines.push(`\t\t("${t.key}", ${occurrenceLiteral(t)})${sep}`);
	});
	lines.push("\t]");
	lines.push("}");
	lines.push("");
	lines.push("method Main() {");
	lines.push("\tPrintTrace(AdmittedRows());");
	lines.push("}");
	lines.push("");
	return lines.join("\n");
}

if (import.meta.main) {
	const argv = process.argv.slice(2);
	if (argv.length < 2)
		fail(
			"usage: alm02c4.trace-admission.ts <rows.jsonl> <outFile> [receipt.json]",
		);
	const rowsPath = path.resolve(argv[0]);
	const outPath = path.resolve(argv[1]);
	const receiptPath = argv[2] === undefined ? undefined : path.resolve(argv[2]);
	const rowsText = readFileSync(rowsPath, "utf-8");
	const inputSha = createHash("sha256").update(rowsText).digest("hex");
	const inputs: AdmittedTraceInput[] = [];
	for (const line of rowsText.split("\n")) {
		if (line.trim().length === 0) continue;
		inputs.push(projectRow(JSON.parse(line)));
	}
	const keys = inputs.map((t) => t.key);
	if (new Set(keys).size !== keys.length)
		fail("duplicate row keys after decoding");
	const harnessPath = path.join(
		process.cwd(),
		"tools/formal-verification/verification/alm02c4.relation-harness.dfy",
	);
	const dafnyText = generateTraceDafny(inputs, harnessPath, inputSha);
	const outSha = createHash("sha256").update(dafnyText).digest("hex");
	mkdirSync(path.dirname(outPath), { recursive: true });
	writeFileSync(outPath, dafnyText, "utf8");
	const receipt = {
		act: "ACT-CLINEMM-ALM-02-C4-OBSERVED-TRACE-CORRESPONDENCE-AND-CANONICAL-HOST-QUALIFICATION-01",
		rowsPath,
		rowsSha256: inputSha,
		generatedPath: outPath,
		generatedSha256: outSha,
		harnessPath,
		rowCount: inputs.length,
		typedInputs: inputs,
	};
	if (receiptPath !== undefined) {
		mkdirSync(path.dirname(receiptPath), { recursive: true });
		writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`, "utf8");
	}
	console.log(
		JSON.stringify({
			rowsSha256: inputSha,
			generatedSha256: outSha,
			rowCount: inputs.length,
		}),
	);
}
