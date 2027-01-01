/**
 * ACT-CLINEMM-OPD-02-C6 W2 — CONTROL DRIVER over the SINGLE TRUSTED DISPATCHER.
 *
 * Every arm runs the committed dispatcher (`opd02c6.trusted-dispatch.ts`) in a
 * CHILD PROCESS under a controlled environment, so the control drives the REAL
 * qualifying entrypoint rather than a re-implementation. Each arm records: case
 * ID, intent, the controlled environment transform, the actual exit code and the
 * actual dispatcher counts observed in that child's raw output.
 *
 * EXPECTATIONS ARE ASSERTS, NOT RECORDED OUTPUT: an arm that does not produce
 * its intended disposition FAILS the driver.
 *
 * NOTE ON DENOMINATOR HONESTY: this driver covers ONLY the arms it can actually
 * drive today. The 37 inherited C4 controls and the remaining C6 admission /
 * comparator controls are NOT yet covered and are NOT counted as passes.
 */
import { execFileSync } from "node:child_process"

const REPO_ROOT = `${import.meta.dir}/../../..`
const DISPATCHER = `${import.meta.dir}/opd02c6.trusted-dispatch.ts`
const BUN = process.env.OPD02C6_BUN ?? "/Volumes/UserData/Users/chistyakov/.bun/bin/bun"

interface ArmResult {
	readonly exitCode: number
	readonly raw: string
}

function runArm(envTransform: Record<string, string>): ArmResult {
	const env: Record<string, string> = { ...(process.env as Record<string, string>) }
	delete env.OPD02C6_HARNESS_OVERRIDE_ARTIFACT
	Object.assign(env, envTransform)
	try {
		const raw = execFileSync(BUN, [DISPATCHER], {
			cwd: REPO_ROOT,
			env,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		})
		return { exitCode: 0, raw }
	} catch (err) {
		const e = err as { status?: number; stdout?: string; stderr?: string }
		return {
			exitCode: typeof e.status === "number" ? e.status : -1,
			raw: `${e.stdout ?? ""}${e.stderr ?? ""}`,
		}
	}
}

interface Arm {
	readonly id: string
	readonly intent: string
	readonly envTransform: Record<string, string>
	readonly expectExit: number
	readonly expectLines: readonly string[]
}

const ARMS: readonly Arm[] = [
	{
		id: "C6-CTL-01-control-only-oracle-override-refused",
		intent:
			"The control-only oracle override used by W1's wrong-compiled-value discriminator is REFUSED on the qualifying path, with ZERO consumption.",
		envTransform: {
			OPD02C6_HARNESS_OVERRIDE_ARTIFACT: "/tmp/c6-clinemm/w1/mut2/c6harn-mut.js",
		},
		expectExit: 1,
		expectLines: [
			"dispatch=REFUSED",
			"comparator_invocations=0",
			"observed_dispatches=0",
			"compared_rows=0",
			"compared_fields=0",
			"ALL_PASS=false",
		],
	},
	{
		id: "C6-CTL-02-admitted-positive-green",
		intent:
			"On the committed clean closure with the override unset, exactly ONE real dispatch occurs and the whole route is GREEN.",
		envTransform: {},
		expectExit: 0,
		expectLines: [
			"admission_failures=0",
			"comparator_invocations=1",
			"observed_dispatches=1",
			"C6_TOTAL rows_compared=25 bound=25 passed=25 failed=0 pending=0",
			"strict_required=19 observed=19 refused=0 substituted=0",
			"ALL_PASS=true",
		],
	},
]

const lines: string[] = []
let failed = 0
lines.push("# stage=C6-control-driver")
for (const arm of ARMS) {
	const result = runArm(arm.envTransform)
	const missing = arm.expectLines.filter((l) => !result.raw.includes(l))
	const ok = result.exitCode === arm.expectExit && missing.length === 0
	if (!ok) failed += 1
	lines.push(
		`control=${arm.id} exit=${result.exitCode} expect_exit=${arm.expectExit} matched=${arm.expectLines.length - missing.length}/${arm.expectLines.length} verdict=${ok ? "PASS" : "FAIL"}`,
	)
	if (missing.length > 0) lines.push(`control=${arm.id} missing_assertions=${missing.join("|")}`)
	lines.push(`control=${arm.id} intent=${arm.intent}`)
}
for (const l of lines) console.log(l)
console.log(`CONTROLS executed=${ARMS.length} passed=${ARMS.length - failed} failed=${failed}`)
console.log(`ALL_PASS=${failed === 0}`)
if (failed !== 0) process.exit(1)
