/**
 * ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01
 * Test-local qualification CAPTURE CONTEXT.
 *
 * Capture is OFF by default. No file is written unless an explicit, validated
 * capture context is supplied for THIS run (`AA0533C3_CAPTURE_CONTEXT` naming a
 * predeclared run manifest). The writer uses exclusive creation (`wx`), so a
 * rerun with the same identity is refused rather than silently overwriting a
 * sealed historical artifact.
 *
 * QUALIFICATION-ONLY. PRODUCTION_DELTA=NONE: no production module imports this.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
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
const ACT3 = "ACT-CLINEMM-AA-05-33-C3-STRICT-COMPARATOR-AND-INVOCATION-BINDING-CLOSURE-01"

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

/**
 * Resolve the capture context for one family, or `null` when capture is off.
 * The context is taken from the PREDECLARED manifest named by the environment;
 * every field is validated before any observation is written.
 */
export function resolveCaptureContext(family: "F1" | "F2" | "F3" | "F4"): CaptureContext | null {
	const manifestPath = process.env.AA0533C3_CAPTURE_CONTEXT
	if (manifestPath === undefined || manifestPath.length === 0) return null
	const repoRoot = resolve(process.cwd(), "../..")
	const captureRoot = join(repoRoot, ".factory/evidence", ACT3, "w2-capture/capture")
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
		throw new Error(`capture context refused: output escapes the run-owned capture root`)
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

/**
 * Emit the family capture envelope ONCE, exclusively. `null` context is a
 * no-op: an ordinary regression run writes nothing.
 */
export function writeCaptureEnvelope(
	context: CaptureContext | null,
	panel: "F1" | "F2" | "F3" | "F4",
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
