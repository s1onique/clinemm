/**
 * ACT-CLINEMM-OPD-03-C6 — EXECUTABLE-LAYER SEMANTIC MUTANT RUNNER.
 *
 * Mutates PRODUCTION source in place, runs the bound witness, and expects the
 * witness to FAIL semantically. A mutation the witness does not fail SURVIVES
 * (reported honestly). The base file is restored after every mutant and its
 * SHA-256 is asserted identical.
 *
 * Exactly one occurrence of the find string is required; absent/non-unique
 * sites are reported NOT_APPLIED, never silently skipped.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

const REPO = process.cwd()
const COORD = "apps/vscode/src/sdk/sdk-session-event-coordinator.ts"
const RESTORE = "apps/vscode/src/sdk/terminal-disposition-restore.ts"
const TESTS = join(REPO, "apps/vscode")
const BUN = join(process.env.HOME ?? "", ".bun/bin/bun")
const RACES = "src/sdk/__tests__/opd03-c4-e03-e15.fail-closed-and-races.test.ts"
const E13 = "src/sdk/__tests__/opd03-c3-e13e14.terminal-disposition-restore.test.ts"
const E01 = "src/sdk/__tests__/opd03-c4-e01.trace-off-on-terminal.test.ts"

interface ExecMutant {
	readonly id: string
	readonly property: string
	readonly file: string
	readonly find?: string
	readonly replace: string
	readonly witness: string
	/** Optional relative path to a build script that must run after the edit (Elm recompile). */
	readonly rebuild?: string
	/** Default 'bun'; 'vitest' runs from apps/vscode/webview-ui. */
	readonly runner?: "bun" | "vitest"
	/** Optional LINE-INDEXED mutation, used when the text anchor is not unique. */
	readonly line?: number
	readonly expectLine?: string
}

const MUTANTS: readonly ExecMutant[] = [
	{
		id: "M24",
		property: "I11: a PublicationIdentityMismatch diagnosis fault must NOT be reported as an operator-interruption cause",
		file: "apps/vscode/elm/pause-authority/src/Policy.elm",
		find: "",
		replace: '            "operator_interruption"',
		line: 415,
		expectLine: '            "publication_identity_mismatch"',
		witness: "src/sdk/__tests__/opd03-c3-e20.integrity-fault-admission.test.ts",
		rebuild: "apps/vscode/elm/pause-authority/scripts/build-elm.sh",
	},
	{
		id: "M22",
		property: "C6 ELIMINATION LANE: reintroducing a false actionable Resume write on the no-evidence path must be rejected (no resumable, no fabricated cause)",
		file: COORD,
		find: "",
		replace: '\tasync handleSessionEvent(event: CoreSessionEvent): Promise<void> {\n\t\t;this.options.setTurnPhase?.("resumable" as never)',
		line: 6886,
		expectLine: '\tasync handleSessionEvent(event: CoreSessionEvent): Promise<void> {',
		witness: "src/sdk/__tests__/opd03-c4-e21.transient-availability.test.ts",
	},
	{
		id: "M23",
		property: "C6 ELIMINATION LANE: reintroducing the REMOVED unacknowledged durable recovery budget (setGlobalStateBatch on the ingress path) must be rejected (zero durable writes)",
		file: COORD,
		find: "",
		replace: '\tasync handleSessionEvent(event: CoreSessionEvent): Promise<void> {\n\t\t;(this.options as never as { stateManager?: { setGlobalStateBatch?: (u: Record<string, unknown>) => void } }).stateManager?.setGlobalStateBatch?.({ "cline.opd03c6.reconciliationAttempts": ["reintroduced"] })',
		line: 6886,
		expectLine: '\tasync handleSessionEvent(event: CoreSessionEvent): Promise<void> {',
		witness: "src/sdk/__tests__/opd03-c4-e21.transient-availability.test.ts",
	},
	{
		id: "M21",
		property: "C6 ELIMINATION LANE: reintroducing a read of the REMOVED applied-stop supplier must be rejected at the receiving boundary (zero reads)",
		file: COORD,
		find: "",
		replace: '\tasync handleSessionEvent(event: CoreSessionEvent): Promise<void> {\n\t\t;(this.options as never as { readOwnedOperationalAppliedStop?: (o: string) => unknown }).readOwnedOperationalAppliedStop?.("reintroduced")',
		line: 6886,
		expectLine: '\tasync handleSessionEvent(event: CoreSessionEvent): Promise<void> {',
		witness: "src/sdk/__tests__/opd03-c4-e21.transient-availability.test.ts",
	},
	{
		id: "M13",
		property: "I07: a terminal NON-SUCCESS action panel must NOT offer Resume Task",
		file: "apps/vscode/webview-ui/src/components/chat/chat-view/shared/buttonConfig.ts",
		find: "",
		replace: '\t\tprimaryAction: "resume_task",',
		line: 200,
		expectLine: '\t\tprimaryAction: "new_task",',
		witness: "src/components/chat/chat-view/__tests__/opd03-c6-e11.rendered-report.test.tsx",
		runner: "vitest",
	},
	{
		id: "M15",
		property: "I02/I04: a terminal NON-SUCCESS must never be published through the success route",
		file: COORD,
		find: "",
		replace: '\t\t\t\t\t\t\t"completed",',
		line: 1740,
		expectLine: '\t\t\t\t\t\t\t"terminal_non_success",',
		witness: "src/sdk/__tests__/opd03-c4-e18-e22.effects-and-fencing.test.ts",
	},
	{
		id: "M14",
		property: "I07/I12: the host must REJECT a same-occurrence Resume on a restored terminal non-success before any launch",
		file: "apps/vscode/src/sdk/sdk-task-start-coordinator.ts",
		find: "\t\tif (restoredTerminal !== undefined) {",
		replace: "\t\tif (restoredTerminal !== undefined && false) {",
		witness: "src/sdk/__tests__/opd03-c3-w2c.host-resume-guard.test.ts",
	},
	{
		id: "M11",
		property: "I04/I05: an Elm-decided TERMINAL non-success must not be published as legacy interrupted-resumable",
		file: COORD,
		find: "",
		replace: "",
		line: 1740,
		expectLine: '\t\t\t\t\t\t\t"terminal_non_success",',
		witness: E01,
	},
	{
		id: "M12",
		property: "I08 persisted authoritative terminal disposition must survive history restore (never silently resumable)",
		file: RESTORE,
		find: 'export function restoreTerminalDisposition(raw: unknown): RestoredTerminalDisposition | undefined {\n\tif (raw === undefined || raw === null) {\n\t\treturn undefined\n\t}',
		replace: 'export function restoreTerminalDisposition(raw: unknown): RestoredTerminalDisposition | undefined {\n\tif (raw === undefined || raw === null || true) {\n\t\treturn undefined\n\t}',
		witness: E13,
	},
	{
		id: "M16",
		property: "I08 authoritativeTerminal gate: an already-committed authoritative terminal must not be clobbered",
		file: COORD,
		find: '\t\tconst authoritativeTerminal =\n\t\t\tcommittedPhase === "resumable" ||\n\t\t\tcommittedPhase === "terminal_non_success" ||\n\t\t\tcommittedPhase === "error" ||\n\t\t\tcommittedPhase === "completed"',
		replace: '\t\tconst authoritativeTerminal = false',
		witness: RACES,
	},
]

const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex")

for (const m of MUTANTS) {
	const path = join(REPO, m.file)
	const base = readFileSync(path, "utf8")
	const baseHash = sha(base)
	let mutated: string
	if (m.line !== undefined) {
		const lines = base.split("\n")
		if (lines[m.line - 1] !== m.expectLine) {
			console.log(`${m.id}  NOT_APPLIED  line ${m.line} content mismatch  base=${baseHash.slice(0, 12)}`)
			continue
		}
		lines[m.line - 1] = m.replace
		mutated = lines.join("\n")
	} else {
		const occurrences = base.split(m.find ?? "\u0000").length - 1
		if (occurrences !== 1) {
			console.log(`${m.id}  NOT_APPLIED  site occurred ${occurrences} times  base=${baseHash.slice(0, 12)}`)
			continue
		}
		mutated = base.replace(m.find ?? "\u0000", m.replace)
	}
	const rebuild = () => {
		if (!m.rebuild) return
		execFileSync("bash", [join(REPO, m.rebuild)], {
			cwd: REPO,
			env: { ...process.env, PATH: `/opt/homebrew/bin:${process.env.HOME}/.bun/bin:${process.env.PATH}` },
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		})
	}
	const artifact = m.rebuild ? join(REPO, "apps/vscode/elm/pause-authority/vendor/pause-authority.js") : undefined
	const artifactBase = artifact ? sha(readFileSync(artifact, "utf8")) : undefined
	writeFileSync(path, mutated, "utf8")
	rebuild()
	let verdict = "SURVIVED"
	let detail = ""
	try {
		const isVitest = m.runner === "vitest"
		const cwd = isVitest ? join(REPO, "apps/vscode/webview-ui") : TESTS
		const bin = isVitest ? join(cwd, "node_modules/.bin/vitest") : BUN
		const args = isVitest ? ["run", m.witness] : ["test", m.witness]
		execFileSync(bin, args, {
			cwd,
			env: { ...process.env, PATH: `/opt/homebrew/bin:${process.env.HOME}/.bun/bin:${process.env.PATH}` },
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		})
	} catch (e) {
		const err = e as { status?: number; stdout?: string; stderr?: string }
		if ((err.status ?? 1) !== 0) verdict = "REJECTED"
		detail = `${err.stdout ?? ""}${err.stderr ?? ""}`
			.replace(/\u001b\[[0-9;]*m/g, "")
			.split("\n")
			.filter((l) => /^\s*[0-9]+ (pass|fail)/.test(l))
			.join(" / ")
	}
	writeFileSync(path, base, "utf8")
	const restored = sha(readFileSync(path, "utf8")) === baseHash
	if (artifact) {
		rebuild()
		const artifactBack = sha(readFileSync(artifact, "utf8")) === artifactBase
		console.log(`${m.id}  artifact restored=${artifactBack}`)
	}
	console.log(`${m.id}  ${verdict}  restored=${restored}  base=${baseHash.slice(0, 12)}  ${detail}`)
	if (!restored) {
		console.log("ABORT: base not restored")
		break
	}
}
