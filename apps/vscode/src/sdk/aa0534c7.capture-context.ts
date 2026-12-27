/**
 * ACT-CLINEMM-AA-05-34-C7-OBSERVER-REUSE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01.
 *
 * W1b — narrowly additive C7 test-owned qualification CAPTURE CONTEXT for the
 * fresh independent 47-key D/N/E runtime readiness capture.
 *
 * Mirrors the incumbent C5 capture-context helper EXACTLY in validation and
 * exclusive-create semantics; the ONLY difference is that it writes under the
 * C7 evidence directory (never the historical C5 evidence). Capture is OFF by
 * default; nothing is written unless `AA0534C7_CAPTURE_CONTEXT` names a
 * predeclared run manifest. Exclusive creation (`wx`) refuses to overwrite a
 * sealed historical artifact.
 *
 * QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE: no production module imports this.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

export interface CaptureContext {
	readonly runId: string
	readonly family: string
	readonly invocationId: string
	readonly captureRoot: string
	readonly outputFile: string
	readonly subject: Readonly<Record<string, string>>
}

const LABEL = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/
const PLACEHOLDERS = new Set([
	"unbound-invocation",
	"unbound-run",
	"unbound",
	"unknown",
	"placeholder",
	"PLACEHOLDER",
	"none",
	"null",
])
const SHA = /^[0-9a-f]{64}$/
const ACT7 = "ACT-CLINEMM-AA-05-34-C7-OBSERVER-REUSE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01"

interface ManifestFamily {
	readonly file: string
	readonly invocationId: string
}
interface Manifest {
	readonly runId: string
	readonly families: Readonly<Record<string, ManifestFamily>>
	readonly subject: Readonly<Record<string, string>>
}

function validLabel(value: unknown): value is string {
	return typeof value === "string" && !PLACEHOLDERS.has(value) && LABEL.test(value)
}

function findRepoRoot(): string {
	let dir = process.cwd()
	for (let i = 0; i < 6; i += 1) {
		if (existsSync(join(dir, "apps/vscode/package.json"))) return dir
		const parent = dirname(dir)
		if (parent === dir) break
		dir = parent
	}
	return resolve(process.cwd(), "../..")
}

export function resolveCaptureContext(family: "DNE_RUNTIME"): CaptureContext | null {
	const manifestPath = process.env.AA0534C7_CAPTURE_CONTEXT
	if (manifestPath === undefined || manifestPath.length === 0) return null
	const repoRoot = findRepoRoot()
	const captureRoot = join(repoRoot, ".factory/evidence", ACT7, "w1-observer/envelopes")
	const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest
	if (!validLabel(manifest.runId)) {
		throw new Error(`capture context refused: unbound runId ${String(manifest.runId)}`)
	}
	const spec = manifest.families?.[family]
	if (spec === undefined) {
		throw new Error(`capture context refused: family ${family} is not declared`)
	}
	if (!validLabel(spec.invocationId)) {
		throw new Error(`capture context refused: unbound invocationId for ${family}`)
	}
	if (typeof spec.file !== "string" || !spec.file.startsWith(`${family}/`)) {
		throw new Error(`capture context refused: family ${family} output is not in its own family directory`)
	}
	const outputFile = resolve(captureRoot, spec.file)
	if (!outputFile.startsWith(`${captureRoot}/`)) {
		throw new Error("capture context refused: output escapes the run-owned capture root")
	}
	for (const [rel, digest] of Object.entries(manifest.subject ?? {})) {
		if (typeof digest !== "string" || !SHA.test(digest)) {
			throw new Error(`capture context refused: invalid subject digest for ${rel}`)
		}
	}
	return {
		runId: manifest.runId,
		family,
		invocationId: spec.invocationId,
		captureRoot,
		outputFile,
		subject: manifest.subject,
	}
}

export function writeCaptureEnvelope(
	context: CaptureContext | null,
	panel: "DNE_RUNTIME",
	rows: ReadonlyArray<Record<string, unknown>>,
): void {
	if (context === null) return
	if (context.family !== panel) {
		throw new Error(`capture envelope refused: context family ${context.family} != panel ${panel}`)
	}
	if (rows.length === 0) {
		throw new Error("capture envelope refused: no observed rows")
	}
	mkdirSync(dirname(context.outputFile), { recursive: true })
	writeFileSync(
		context.outputFile,
		`${JSON.stringify(
			{
				panel,
				runId: context.runId,
				invocationId: context.invocationId,
				subject: context.subject,
				rowCount: rows.length,
				rows,
			},
			null,
			2,
		)}\n`,
		{ encoding: "utf8", flag: "wx" },
	)
}
