/**
 * ACT-CLINEMM-VTK-AA-01-C3-C4-C1-C2-C7-C3-C1 (W2) — SCOPED CANONICAL REPLAY of
 * the ACTUAL fresh 24-row correspondence evidence through the ACTUAL canonical
 * validation entry point (`validateAa01CorrespondenceScope`), with an
 * independently supplied subject identity + invocation run id and an explicit
 * scope, plus rehashed contradiction/contamination controls on OWNED COPIES.
 *
 * Scope note: this is SCOPED_ROW_VALIDATION_NOT_FULL_CORRESPONDENCE. It is NOT a
 * full correspondence PASS and NOT the four-layer AA qualification: the six
 * required SP canonical joins and the formal-verification / proof-mutation /
 * production-mutation layers are NOT validated here and the full canonical
 * target still fails closed without them.
 *
 * Usage (from repo root):
 *   AA01_SCOPE_HEAD=<40hex> AA01_SCOPE_TREE=<40hex> AA01_SCOPE_RUN_ID=<run id> \
 *     bun .factory/evidence/ACT-...-C7-C3-C1/replay-correspondence-scope.ts <runDir>
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { GateFailure, validateAa01CorrespondenceScope } from "../../../tools/formal-verification/gate/vtk-qualify"

const HERE = dirname(fileURLToPath(import.meta.url))
const RUN_DIR = resolve(process.argv[2] ?? join(HERE, "w2-correspondence-run2"))
const SUBJECT = {
	head: (process.env.AA01_SCOPE_HEAD ?? "").trim(),
	tree: (process.env.AA01_SCOPE_TREE ?? "").trim(),
}
const RUN_ID = (process.env.AA01_SCOPE_RUN_ID ?? "").trim()
if (!/^[0-9a-f]{40}$/.test(SUBJECT.head) || !/^[0-9a-f]{40}$/.test(SUBJECT.tree) || RUN_ID.length === 0) {
	process.stderr.write("AA01_SCOPE_HEAD / AA01_SCOPE_TREE / AA01_SCOPE_RUN_ID must be supplied independently\n")
	process.exit(2)
}

const out: string[] = []
const rejections: string[] = []
const sha = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex")

// ---- 1. the actual scoped replay of the fresh evidence ----
const actual = validateAa01CorrespondenceScope(RUN_DIR, { subject: SUBJECT, runId: RUN_ID })
out.push(`SCOPED_REPLAY_SCOPE=${actual.scope}`)
out.push(`SCOPED_REPLAY_RUN=${actual.runId}`)
out.push(`SCOPED_REPLAY_SUBJECT=${actual.subjectHead}/${actual.subjectTree}`)
out.push(`SCOPED_REPLAY_RECEIPT_SHA256=${actual.receiptSha256}`)
out.push(`SCOPED_REPLAY_DETAIL_SHA256=${actual.detailSha256}`)
out.push(`SCOPED_REPLAY_ROWS=${actual.rows}`)
const detailText = readFileSync(join(RUN_DIR, "correspondence-detail.txt"), "utf8")
const rowIds = detailText
	.split("\n")
	.filter((l) => l.startsWith("ROW "))
	.map((l) => l.split(" ")[1] ?? "")
const joinLines = detailText.split("\n").filter((l) => l.startsWith("JOIN "))
out.push(`SCOPED_REPLAY_ROW_IDS=${rowIds.join(",")}`)
out.push(`SCOPED_REPLAY_ROW_COUNT=${rowIds.length}`)
out.push(`SCOPED_REPLAY_JOIN_COUNT=${joinLines.length}`)
out.push(`SCOPED_REPLAY_PAIR_PRESENT=${detailText.split("\n").some((l) => l.startsWith("PAIR "))}`)
// The SCOPED result is explicitly not a full qualification.
out.push("SCOPED_REPLAY_FULL_CORRESPONDENCE_PASS=NO(SCOPED_ROW_VALIDATION_ONLY)")
out.push("SCOPED_REPLAY_FULL_FOUR_LAYER_PASS=NO(SP_JOINS_AND_OTHER_LAYERS_OUTSTANDING)")

// ---- 2. controls on OWNED COPIES (rehashed contradictions, wrong run/subject) ----
const copyDir = (label: string): string => {
	const d = mkdtempSync(join(tmpdir(), `aa01-c7c3c1-control-${label}-`))
	cpSync(RUN_DIR, d, { recursive: true })
	return d
}
const rewriteReceipt = (dir: string, mutate: (text: string) => string): void => {
	const p = join(dir, "correspondence-receipt.txt")
	writeFileSync(p, mutate(readFileSync(p, "utf8")), "utf8")
}
const rewriteDetail = (dir: string, mutate: (lines: string[]) => string[]): void => {
	const p = join(dir, "correspondence-detail.txt")
	const lines = mutate(
		readFileSync(p, "utf8")
			.split("\n")
			.filter((l) => l.length > 0),
	)
	const bytes = Buffer.from(`${lines.join("\n")}\n`, "utf8")
	writeFileSync(p, bytes)
	rewriteReceipt(dir, (t) => t.replace(/AA01C3C4_DETAIL_SHA256=[0-9a-f]{64}/, `AA01C3C4_DETAIL_SHA256=${sha(bytes)}`))
}
const rewriteReport = (dir: string, name: string, mutate: (report: Record<string, unknown>) => void): void => {
	const p = join(dir, name)
	const report = JSON.parse(readFileSync(p, "utf8")) as Record<string, unknown>
	mutate(report)
	const bytes = Buffer.from(`${JSON.stringify(report)}\n`, "utf8")
	writeFileSync(p, bytes)
	const esc = name.replace(/[.]/g, "\\.")
	rewriteDetail(dir, (lines) =>
		lines.map((l) => l.replace(new RegExp(`report=${esc} report_sha256=[0-9a-f]{64}`), `report=${name} report_sha256=${sha(bytes)}`)),
	)
}
const rewriteAsset = (dir: string, name: string, bytes: Buffer, field: string): void => {
	writeFileSync(join(dir, name), bytes)
	rewriteDetail(dir, (lines) => lines.map((l) => (l.startsWith("PAIR ") ? l.replace(new RegExp(`${field}=[0-9a-f]{64}`), `${field}=${sha(bytes)}`) : l)))
}
const control = (
	label: string,
	expected: string,
	mutate: (dir: string) => void,
	subject: { head: string; tree: string } = SUBJECT,
	runId: string = RUN_ID,
): void => {
	const d = copyDir(label)
	try {
		mutate(d)
		try {
			validateAa01CorrespondenceScope(d, { subject, runId })
			out.push(`CONTROL_${label}=ACCEPTED(UNEXPECTED)`)
			rejections.push(`${label}:NONE:UNEXPECTED(${expected})`)
		} catch (e) {
			const g = e as GateFailure
			out.push(`CONTROL_${label}=REJECTED(${g.boundary})`)
			rejections.push(`${label}:${g.boundary}:${g.boundary === expected ? "EXPECTED" : `UNEXPECTED(${expected})`}`)
		}
	} finally {
		rmSync(d, { recursive: true, force: true })
	}
}


// rehashed wrong-run: receipt + detail run changed together, every digest rehashed
control("WRONG_RUN_REHASHED", "AA01_SUBJECT_MISMATCH", (dir) => {
	rewriteReceipt(dir, (t) => t.replace(/^AA01C3C4_RUN_ID=.*$/m, "AA01C3C4_RUN_ID=otherrun42"))
	rewriteDetail(dir, (lines) => lines.map((l) => (l.startsWith("RUN=") ? "RUN=otherrun42" : l)))
})
// wrong independently supplied subject
control("WRONG_SUBJECT_SUPPLIED", "AA01_SUBJECT_MISMATCH", () => {}, { head: "c".repeat(40), tree: SUBJECT.tree })
// designated case contaminated (skipped) with every digest rehashed
control("DESIGNATED_CASE_SKIPPED_REHASHED", "AA01_DETAIL_INTEGRITY", (dir) => {
	rewriteReport(dir, "vitest-default.json", (report) => {
		let done = false
		for (const tr of report.testResults as Array<Record<string, unknown>>) {
			for (const a of tr.assertionResults as Array<Record<string, unknown>>) {
				if (!done && String(a.title).startsWith("E01-A:")) {
					a.status = "skipped"
					done = true
				}
			}
		}
		if (!done) throw new Error("control could not locate the designated E01-A case")
		report.numPendingTests = (report.numPendingTests as number) + 1
		report.numPassedTests = (report.numPassedTests as number) - 1
	})
})
// designated case renamed to a same-prefix DIFFERENT case while its JOIN stays
control("SAME_PREFIX_DIFFERENT_CASE_REHASHED", "AA01_DETAIL_INTEGRITY", (dir) => {
	rewriteReport(dir, "vitest-agents-source.json", (report) => {
		for (const tr of report.testResults as Array<Record<string, unknown>>) {
			for (const a of tr.assertionResults as Array<Record<string, unknown>>) {
				if (String(a.title).startsWith("A09-2 ")) a.title = "A09-2b synthetic case"
			}
		}
	})
})
// paired contamination: host stateJson bytes altered, artifact digest rehashed
control("PAIR_ARTIFACT_TAMPERED_REHASHED", "AA01_DETAIL_INTEGRITY", (dir) => {
	const p = join(dir, "pair-host-state.json")
	const artifact = JSON.parse(readFileSync(p, "utf8")) as { frames: Array<{ label: string; stateJson: string }> }
	const frame = artifact.frames.find((f) => f.label === "Q15-2_A_settled") ?? artifact.frames[0]!
	frame.stateJson = `${frame.stateJson} `
	rewriteAsset(dir, "pair-host-state.json", Buffer.from(`${JSON.stringify(artifact)}\n`, "utf8"), "artifact_sha256")
})
// paired report contamination: designated consumer case failed, report digest rehashed
control("PAIR_REPORT_FAILED_REHASHED", "AA01_DETAIL_INTEGRITY", (dir) => {
	rewriteReport(dir, "pair-consumer-report.json", (report) => {
		for (const tr of report.testResults as Array<Record<string, unknown>>) {
			for (const a of tr.assertionResults as Array<Record<string, unknown>>) {
				if (String(a.title).startsWith("Q15-2:")) a.status = "failed"
			}
		}
		report.numFailedTests = 1
		report.numPassedTests = (report.numPassedTests as number) - 1
		report.success = false
	})
})
// P15 replaced by a bare QUALIFIED line
control("P15_BARE_QUALIFIED_LINE", "AA01_DETAIL_INTEGRITY", (dir) => {
	rewriteDetail(dir, (lines) => lines.map((l) => (l.startsWith("PAIR ") ? "PAIR QUALIFIED" : l)))
})
// missing paired artifact
control("PAIR_ARTIFACT_MISSING", "AA01_DETAIL_INTEGRITY", (dir) => {
	rmSync(join(dir, "pair-host-state.json"))
})
// raw report bytes tampered without rehashing
control("RAW_REPORT_TAMPERED_UNREHASHED", "AA01_DETAIL_INTEGRITY", (dir) => {
	const p = join(dir, "vitest-queue.json")
	writeFileSync(p, Buffer.concat([readFileSync(p), Buffer.from(" ")]))
})

out.push(`CONTROLS=${rejections.length}`)
out.push(`CONTROLS_EXPECTED=${rejections.filter((r) => r.endsWith(":EXPECTED")).length}`)
for (const r of rejections) out.push(`CONTROL_RESULT=${r}`)
process.stdout.write(`${out.join("\n")}\n`)
if (rejections.some((r) => !r.endsWith(":EXPECTED"))) process.exit(1)

