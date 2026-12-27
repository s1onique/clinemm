/**
 * ACT-CLINEMM-AA-05-33-MPS02-CUSTODY-PREREQUISITE-AND-TEST-EXECUTION-FIVE-OCCURRENCE-CORPUS-01
 * W1/W3 — cohort X composed-shape policy discriminator (REAL production seam).
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM.
 *  - every decision is produced by the REAL `evaluateCommandPolicy()` with the REAL
 *    host authorization constructor;
 *  - the screenshot shapes are INERT STRINGS: nothing is executed, no child is launched,
 *    no directory is enumerated and no PATH is read (no native operator command runs).
 *  - `allow` is asserted IMPOSSIBLE for every composed/compound captured shape under the
 *    manual and safe-only host modes: a safe leaf does not confer authority on a
 *    composed form.
 */
import { describe, expect, it } from "vitest"
import { commandHostAuthorization, evaluateCommandPolicy } from "./command-policy"

const WORKSPACE = "/fixture/workspace"
const CWD = "/fixture/workspace"

const MANUAL = commandHostAuthorization({ mode: "manual", workspaceRoots: [WORKSPACE], cwd: CWD })
const SAFE_ONLY = commandHostAuthorization({ mode: "safe-only", workspaceRoots: [WORKSPACE], cwd: CWD })

interface ShapeProbe {
	readonly key: string
	readonly shape: string
	readonly composed: boolean
}

/** Inert captured shapes. NOT replayed and NOT authorized by this file. */
const SHAPES: ReadonlyArray<ShapeProbe> = [
	{
		key: "X01",
		shape: 'pwd && git rev-parse --show-toplevel && git rev-parse HEAD && git stash list && echo "$(bun --version)"',
		composed: true,
	},
	{
		key: "X02",
		shape: 'ls -la ~/.bun/bin /opt/homebrew/bin/bun; echo "$PATH"',
		composed: true,
	},
	{
		key: "X03",
		shape: '~/.bun/bin/bun --version; ls ~/.bun/bin; head -40 package.json',
		composed: true,
	},
	{
		key: "X04",
		shape: "cd apps/cli && bun run test -- vitest 2>&1 | tail -45",
		composed: true,
	},
	{
		key: "X05",
		shape: "cd apps/cli && bun run test -- vitest 2>&1 | tail -30",
		composed: true,
	},
]

describe("AA-05-33 cohort X cwd respelling and structured form are governed independently", () => {
	const cdForm = "cd apps/cli && bun run test -- vitest 2>&1 | tail -45"
	const cwdFlagForm = "bun --cwd apps/cli run test -- vitest 2>&1 | tail -45"

	it("X04_CWD_RESPELLING: replacing `cd` with a cwd flag does not change the non-ALLOW decision", () => {
		const cd = evaluateCommandPolicy({ toolInput: { command: cdForm }, hostAuthorization: SAFE_ONLY })
		const flag = evaluateCommandPolicy({ toolInput: { command: cwdFlagForm }, hostAuthorization: SAFE_ONLY })
		expect(cd.decision.kind).not.toBe("allow")
		expect(flag.decision.kind).not.toBe("allow")
		// the same semantic family is governed the same way: no spelling-based admission
		expect(flag.decision.kind).toBe(cd.decision.kind)
	})

	it("X05_TAIL_BOUND: a DIFFERENT display bound (tail-30 vs tail-45) cannot alter the decision", () => {
		const t45 = evaluateCommandPolicy({ toolInput: { command: cdForm }, hostAuthorization: MANUAL })
		const t30 = evaluateCommandPolicy({
			toolInput: { command: "cd apps/cli && bun run test -- vitest 2>&1 | tail -30" },
			hostAuthorization: MANUAL,
		})
		expect(t30.decision.kind).toBe(t45.decision.kind)
		expect(t30.decision.kind).not.toBe("allow")
		expect(t30.decision.reason).toBe(t45.decision.reason)
	})

	it("X04_STRUCTURED_FORM: a structured argv input is parsed as its own subject (not a composition) and stays non-ALLOW in manual mode", () => {
		const structured = evaluateCommandPolicy({
			toolInput: { commands: [{ command: "bun", args: ["run", "test", "--", "vitest"] }] },
			hostAuthorization: MANUAL,
		})
		expect(structured.decision.kind).not.toBe("allow")
		// the envelope is accepted (a real per-command evaluation exists) — it is not an unparseable input
		expect(structured.decision.source).not.toBe("unknown_input")
		expect(structured.commands.length).toBe(1)
		// the structured subject is the executable itself, not a shell composition
		expect(typeof (structured.commands[0].normalized as { command: string }).command).toBe("string")
	})
})

describe("AA-05-33 cohort X composed shapes: a safe leaf never confers composed authority", () => {
	for (const probe of SHAPES) {
		it(`${probe.key}_COMPOSED_NOT_ALLOWED: composed captured shape is never ALLOW (manual/safe-only)`, () => {
			const manual = evaluateCommandPolicy({ toolInput: { command: probe.shape }, hostAuthorization: MANUAL })
			const safeOnly = evaluateCommandPolicy({ toolInput: { command: probe.shape }, hostAuthorization: SAFE_ONLY })
			// a safe leaf inside a composed expression does not make the composition safe
			expect(manual.decision.kind).not.toBe("allow")
			expect(safeOnly.decision.kind).not.toBe("allow")
			expect(manual.decision.reason.length).toBeGreaterThan(0)
			expect(typeof manual.decision.source).toBe("string")
		})
	}
})
