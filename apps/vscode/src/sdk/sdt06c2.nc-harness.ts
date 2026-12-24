/**
 * ACT-CLINEMM-SDT-06-C2-STORAGE-IDENTITY-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * Shared harness for the ISOLATED SEMANTIC NEGATIVE CONTROLS (NC1 … NC5b).
 * NOT production code and NOT a test: `*.mutation.ts` files are excluded from
 * the default suite and are run explicitly.
 *
 * Each control creates a DISPOSABLE mutant copy of ONE production module in the
 * SDK directory, drives a controlled benign disposable Git fixture through it,
 * and compares the observed row with the frozen oracle row (or the control's
 * own pre-declared predicted row). The installed production source is NEVER
 * modified.
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"

export const ORACLE_FILE = path.join(__dirname, "__tests__", "fixtures", "sdt06c2.oracle-rows.txt")

export function oracleRow(caseId: string): string {
	const lines = fs
		.readFileSync(ORACLE_FILE, "utf8")
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.length > 0)
	for (const line of lines) {
		if (line.split("|")[1] === caseId) return line
	}
	throw new Error(`NC: oracle row not found for case ${caseId}`)
}

const GIT_ENV: Record<string, string> = {
	PATH: process.env.PATH ?? "/usr/bin:/bin",
	LC_ALL: "C",
	LANG: "C",
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_SYSTEM: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
	GIT_OPTIONAL_LOCKS: "0",
	HOME: os.tmpdir(),
}

export function gitRun(cwd: string, args: string[], input?: Buffer): Buffer {
	return execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "core.fsmonitor=false", ...args], {
		cwd,
		input,
		env: GIT_ENV,
		maxBuffer: 8 * 1024 * 1024,
	})
}

const disposables: string[] = []

export function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

export function disposeAll(): void {
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		try {
			fs.rmSync(dir, { recursive: true, force: true })
		} catch {
			/* best-effort disposal */
		}
	}
}

export function initRepo(prefix: string): string {
	const dir = tempDir(prefix)
	gitRun(dir, ["init", "-q", "-b", "main", "."])
	gitRun(dir, ["config", "user.email", "inert@example.invalid"])
	gitRun(dir, ["config", "user.name", "inert"])
	return dir
}

export function commitAll(dir: string, message: string): string {
	gitRun(dir, ["add", "-A"])
	gitRun(dir, ["commit", "-q", "-m", message])
	return gitRun(dir, ["rev-parse", "HEAD"]).toString("utf8").trim()
}

export function buildLinear(prefix: string, count: number): { root: string; head: string; first: string } {
	const root = initRepo(prefix)
	let first = ""
	for (let index = 0; index < count; index += 1) {
		fs.writeFileSync(path.join(root, `f${index}.txt`), `${index}\n`, "utf8")
		const head = commitAll(root, `c${index}`)
		if (index === 0) first = head
	}
	const head = gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()
	return { root, head, first }
}

export function authorityFor(root: string): Record<string, unknown> {
	return {
		authorizedRoot: root,
		taskId: "sdt06c2-nc",
		ownerId: "sdt06c2-nc",
		grantEpoch: 1,
		decisionEpoch: 1,
		valid: true,
		resolvePathAuthority: () => true,
		revalidateAuthority: () => true,
	}
}

/** Build the observed row from an ACTUAL production/mutant result. */
export function observedRow(family: string, caseId: string, result: unknown): string {
	const r = result as {
		status: string
		reason?: string
		rowCount: number
		capturedHead?: string
		scopeComplete: boolean
		invocationCount: number
	}
	const head = r.capturedHead === undefined ? "no" : "yes"
	const complete = r.scopeComplete ? "yes" : "no"
	const dispatch = r.invocationCount > 0 ? "yes" : "no"
	return `${family}|${caseId}|status=${r.status}|reason=${r.reason ?? "none"}|rows=${r.rowCount}|head=${head}|complete=${complete}|dispatch=${dispatch}`
}

export function substituteDirectory(target: string, replacement: string): void {
	fs.rmSync(target, { recursive: true, force: true })
	fs.cpSync(replacement, target, { recursive: true })
}

/**
 * Import a DISPOSABLE mutant copy of ONE production module. The mutant is
 * written next to the original so its relative imports resolve, and is removed
 * again in `finally`. The installed source is never touched.
 */
export async function withMutableModule<T>(
	sourceFile: "git-history-inspection.ts" | "repository-inspection-tool.ts",
	mutationId: string,
	replacements: ReadonlyArray<readonly [string, string]>,
	use: (mod: Record<string, unknown>) => Promise<T>,
): Promise<T> {
	const srcPath = path.join(__dirname, sourceFile)
	const source = fs.readFileSync(srcPath, "utf8")
	let mutated = source
	for (const [needle, replacement] of replacements) {
		const count = mutated.split(needle).length - 1
		if (count !== 1) {
			throw new Error(`NC ${mutationId}: mutation anchor matched ${count} times (expected 1)`)
		}
		mutated = mutated.replace(needle, replacement)
	}
	if (mutated === source) throw new Error(`NC ${mutationId}: mutation was a no-op`)
	const stem = sourceFile.replace(/\.ts$/, "")
	const tmpPath = path.join(__dirname, `__sdt06c2_nc_disposable_${mutationId}_${stem}.ts`)
	fs.writeFileSync(tmpPath, mutated, "utf8")
	try {
		return await use((await import(tmpPath)) as unknown as Record<string, unknown>)
	} finally {
		try {
			fs.rmSync(tmpPath, { force: true })
		} catch {
			/* best-effort disposal */
		}
	}
}

/**
 * Finish a control with the mandated CLI contract: a DISCRIMINATING control
 * (mutant row != contract/oracle row) exits 1; a non-discriminating one exits 0.
 */
export function finishControl(controlId: string, expected: string, mutantObserved: string): never {
	const discriminated = mutantObserved !== expected
	if (discriminated) {
		process.stdout.write(`NC ${controlId} DISCRIMINATES` + "\n")
		process.stdout.write(`  expected (oracle/contract) : ${expected}` + "\n")
		process.stdout.write(`  mutant observed            : ${mutantObserved}` + "\n")
		process.stdout.write("CORRESPONDENCE_MISMATCH_DETECTED" + "\n")
		disposeAll()
		process.exit(1)
	}
	process.stdout.write(`NC ${controlId} NOT_DISCRIMINATING` + "\n")
	process.stdout.write(`  row: ${mutantObserved}` + "\n")
	disposeAll()
	process.exit(0)
}
