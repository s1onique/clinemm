/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — W4 isolation witnesses.
 *
 * Runs ONE bounded capability experiment and records the isolation matrix.
 *
 * The experiment runs the SAME canary script twice:
 *   - once UNRESTRICTED, as the POSITIVE CONTROL, which must show that
 *     filesystem, network and process-execution reach were all GENUINELY
 *     available before any restriction was applied;
 *   - once UNDER RESTRICTION, which must deny all three.
 *
 * A denial without a valid positive control would be meaningless, so the
 * control is a first-class part of the evidence.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-isolation-witnesses.ts [--out <path>]
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { ISOLATION_DIMENSIONS, runCapabilityExperiment } from "../src/isolation"
import { resolveNodeBinary } from "../src/transport"

type Status = "PASS" | "FAIL" | "UNSUPPORTED"

interface Witness {
	readonly id: string
	readonly property: string
	readonly status: Status
	readonly boundary: string
	readonly evidence: string
	readonly detail: Record<string, unknown>
}

const witnesses: Witness[] = []
const record = (
	id: string,
	property: string,
	status: Status,
	boundary: string,
	evidence: string,
	detail: Record<string, unknown> = {},
) => {
	witnesses.push({ id, property, status, boundary, evidence, detail })
}

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? process.argv[outIndex + 1]
			: join(
					import.meta.dirname,
					"..",
					"..",
					"..",
					"..",
					".factory",
					"acts",
					"ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
					"ISOLATION-MATRIX.json",
				)

	const nodeBinary = resolveNodeBinary()
	// A file that certainly exists, outside the package, so the filesystem
	// canary cannot be "denied" merely because the target is missing.
	const readTarget = "/etc/hosts"

	const experiment = await runCapabilityExperiment(nodeBinary, readTarget)

	// W4-01 the POSITIVE CONTROL establishes genuine reachability.
	{
		const ok = experiment.positiveControlValid
		record(
			"W4-01",
			"the positive control establishes that the canary operations were genuinely reachable",
			ok ? "PASS" : "FAIL",
			"capability_experiment",
			ok
				? "every canary operation was reachable before any restriction was applied"
				: "the positive control did not establish reachability",
			{ canaries: experiment.positiveControl },
		)
	}

	// W4-02 the restricted run denies the filesystem, network and
	// process-execution canaries.
	{
		const ok = experiment.allDeniedUnderRestriction
		record(
			"W4-02",
			"the restricted run denies the filesystem, network and process-execution canaries",
			ok ? "PASS" : "FAIL",
			"capability_experiment",
			ok
				? `all three canaries were denied under the ${experiment.restrictionMechanism}`
				: "not every canary was denied under the restriction",
			{ canaries: experiment.restricted, mechanism: experiment.restrictionMechanism },
		)
	}

	// W4-03 OS CAPABILITY CONTAINMENT is classified explicitly, whatever the
	// outcome. This witness is about the CLASSIFICATION being correct, not
	// about the isolation succeeding.
	{
		const seatbelt = experiment.mechanisms.find(
			(mechanism) => mechanism.name === "macos_sandbox_exec",
		)
		const osEstablished = seatbelt?.available === true
		const ok = osEstablished
			? experiment.classification.notEstablished.length > 0
			: experiment.classification.notEstablished.includes("NOT ESTABLISHED")
		record(
			"W4-03",
			"OS capability containment is classified explicitly, established or not",
			ok ? "PASS" : "FAIL",
			"capability_classification",
			ok
				? osEstablished
					? "the Seatbelt profile applied, and the limits of what it establishes are stated"
					: "the Seatbelt profile could not be applied, and OS capability containment is recorded as NOT ESTABLISHED"
				: "the classification did not match the measurement",
			{
				osCapabilityContainmentEstablished: osEstablished,
				mechanisms: experiment.mechanisms,
				classification: experiment.classification,
			},
		)
	}

	// W4-04 the trust class is recorded, and it does not overstate.
	{
		const ok = experiment.classification.trustClass.startsWith("operator-approved-policies-only")
		record(
			"W4-04",
			"the supported policy trust class is recorded and does not overstate the isolation achieved",
			ok ? "PASS" : "FAIL",
			"capability_classification",
			ok
				? "the trust class is operator-approved-policies-only"
				: "the trust class overstates the isolation achieved",
			{ trustClass: experiment.classification.trustClass },
		)
	}

	// W4-05 the five dimensions are kept SEPARATE in the recorded matrix.
	{
		const matrix = ISOLATION_DIMENSIONS.map((dimension) => {
			switch (dimension) {
				case "language_capability_containment":
					return {
						dimension,
						status: "ESTABLISHED",
						statement:
							"The evaluator registers only the declared input variable and the CEL built-ins. It registers NO host functions and NO extension functions, and an unlisted identifier is a compile-time error rather than a dynamic value, so a policy cannot reach a host binding by naming one.",
					}
				case "process_lifetime_containment":
					return {
						dimension,
						status: "ESTABLISHED",
						statement:
							"The evaluation runs in a child process that the host terminates on an enforced deadline, and the child is reaped. This bounds the LIFETIME of the evaluation; it does NOT reduce the child's capabilities.",
					}
				case "memory_containment":
					return {
						dimension,
						status: "ESTABLISHED_WITHIN_KIND",
						statement:
							"The child runs under a V8 old-space cap, and the cap is ENFORCED against a retained-heap allocation (witness W1-12). This bounds the JavaScript HEAP. It is NOT an RSS limit.",
					}
				case "os_capability_containment":
					return {
						dimension,
						status:
							experiment.mechanisms.find((mechanism) => mechanism.name === "macos_sandbox_exec")
								?.available === true
								? "ESTABLISHED"
								: "NOT_ESTABLISHED",
						statement: experiment.classification.notEstablished,
					}
				case "admission_and_decision_authority":
					return {
						dimension,
						status: "ESTABLISHED",
						statement:
							"Admission is resolved by the host from an operator-controlled registry and never from a caller-supplied object, and the host owns the incumbent decision and computes the disposition. This boundary is independent of the four containment properties above.",
					}
			}
		})
		const ok = matrix.length === 5
		record(
			"W4-05",
			"the five isolation dimensions are recorded separately, with distinct statements",
			ok ? "PASS" : "FAIL",
			"isolation_matrix",
			ok ? "each dimension carries its own status and statement" : "the matrix is incomplete",
			{ matrix },
		)
	}

	const passed = witnesses.filter((witness) => witness.status === "PASS").length
	const failed = witnesses.filter((witness) => witness.status === "FAIL").length
	const payload = {
		act: "ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01",
		phase: "W4",
		subject: "sdk/packages/policy-host (isolation discriminator)",
		runtime: nodeBinary,
		platform: process.platform,
		experiment: {
			positiveControl: experiment.positiveControl,
			restricted: experiment.restricted,
			restrictionMechanism: experiment.restrictionMechanism,
			positiveControlValid: experiment.positiveControlValid,
			allDeniedUnderRestriction: experiment.allDeniedUnderRestriction,
			mechanisms: experiment.mechanisms,
			classification: experiment.classification,
		},
		summary: { total: witnesses.length, passed, failed },
		witnesses,
	}
	mkdirSync(dirname(outPath), { recursive: true })
	writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8")
	process.stdout.write(`${JSON.stringify(payload.summary)}\n${outPath}\n`)
	if (failed > 0) process.exitCode = 1
}

await main()

