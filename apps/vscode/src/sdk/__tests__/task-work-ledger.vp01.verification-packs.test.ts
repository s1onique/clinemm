/**
 * ACT-CLINEMM-VP-01 — DECLARATIVE VERIFICATION PACKS AND CATALOG GENERALIZATION.
 *
 * WHAT THIS SUITE QUALIFIES
 * -------------------------
 *   V01  the SHIPPED built-in pack is accepted and reproduces the incumbent
 *        contract EXACTLY (identities, argv, cwd, deadline, oracle, policy
 *        closure, subject scope, catalog order, assurance);
 *   V02  unsupported schema versions, unknown fields (top level AND nested) and
 *        missing mandatory fields are refused;
 *   V03  duplicate and conflicting identities are refused — inside a pack, across
 *        packs, and across packs that reuse an incumbent predicate identity;
 *   V04  unsafe paths, unsupported runtimes, invalid deadlines, invalid argument
 *        vectors, unsupported success criteria, invalid assurance declarations
 *        and ambiguous policy declarations are refused;
 *   V05  the legacy `absent` and `explicit_opt_out` selection semantics are
 *        conserved;
 *   V06  the legacy SINGULAR selection is conserved;
 *   V07  the PLURAL selection is conserved, in catalog order;
 *   V08  an incomplete mandatory set is REFUSED, never silently contracted;
 *   V09  a workspace without the declared markers receives NO new implicit
 *        capability;
 *   V10  an untrusted WORKSPACE manifest cannot acquire authority.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM for the resolution and selection
 * propositions (production resolver + production selection reader + production
 * activation composition) and REAL_FILESYSTEM for the workspace controls. No
 * receipt, settlement, authorization record or digest is injected anywhere.
 *
 * THE EXPECTED CONTRACT IS A HISTORICAL OBSERVATION. The literal expectations
 * below are the incumbent contract captured at ENTRY (HEAD b705825a1) through the
 * incumbent catalogue, BEFORE the extraction. They are deliberately independent
 * of the implementation under test: a change to the shipped pack that alters any
 * material field fails here even though the loader would happily accept it.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, describe, expect, test } from "vitest"

import {
	TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR,
	TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR,
} from "../task-work-ledger/activation-policy"
import {
	findApplicableLocalQualificationChecks,
	readLocalQualificationCapabilitySelection,
	resolveLocalQualificationActivation,
	TWL_LOCAL_QUALIFICATION_CATALOG,
	TWL_LOCAL_QUALIFICATION_CATALOG_IDS,
} from "../task-work-ledger/local-qualification-selection"
import { resolveVerificationCatalog, validateVerificationPack } from "../task-work-ledger/verification-pack"
import CLINEMM_PACK from "../task-work-ledger/verification-packs/clinemm.verification-pack.json"

const HYGIENE = TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR
const TYPECHECK = TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR

/**
 * THE INCUMBENT CONTRACT, captured at ENTRY from the hardcoded catalogue.
 *
 * The two definition digests are deliberately NOT restated: each is bound to the
 * bytes the producer hashes at declaration time, so a literal digest would be a
 * fixture-dependent constant rather than an engineering expectation. What IS
 * restated is every input the digest is computed FROM — precisely what the
 * extraction could have changed — plus the ordering that decides it.
 */
const ENTRY_CONTRACT = [
	{
		checkId: HYGIENE,
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		applicableArtifacts: [
			"factory/scripts/repository-hygiene.test.ts",
			"apps/vscode/src/sdk/task-work-ledger/activation-policy.ts",
		],
		argv: ["test", "./factory/scripts/repository-hygiene.test.ts"],
		cwdRelative: "",
		executionDeadlineMs: 180_000,
		successCriterion: "exit_status_zero",
		relevantPaths: ["factory/scripts"],
		oracleRelativePath: "factory/scripts/repository-hygiene.test.ts",
		verificationPolicyFiles: ["factory/scripts/repository-hygiene.test.ts"],
	},
	{
		checkId: TYPECHECK,
		requiredAssurance: "LOCAL_ENGINEERING_CHECK",
		applicableArtifacts: ["apps/vscode/package.json", "apps/vscode/tsconfig.json"],
		argv: ["run", "check-types"],
		cwdRelative: "apps/vscode",
		executionDeadlineMs: 900_000,
		successCriterion: "exit_status_zero",
		relevantPaths: [
			"apps/vscode/package.json",
			"apps/vscode/tsconfig.json",
			"apps/vscode/tsconfig.vscode-compat.json",
			"apps/vscode/webview-ui/tsconfig.json",
			"apps/vscode/webview-ui/tsconfig.app.json",
			"apps/vscode/webview-ui/tsconfig.node.json",
		],
		oracleRelativePath: "apps/vscode/package.json",
		verificationPolicyFiles: [
			"apps/vscode/package.json",
			"apps/vscode/tsconfig.json",
			"apps/vscode/tsconfig.vscode-compat.json",
			"apps/vscode/webview-ui/tsconfig.json",
			"apps/vscode/webview-ui/tsconfig.app.json",
			"apps/vscode/webview-ui/tsconfig.node.json",
		],
	},
] as const

const tempRoots: string[] = []

function tempWorkspace(files: Readonly<Record<string, string>>): string {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), "clinemm-vp01-"))
	tempRoots.push(root)
	for (const [relative, contents] of Object.entries(files)) {
		const target = path.join(root, relative)
		fs.mkdirSync(path.dirname(target), { recursive: true })
		fs.writeFileSync(target, contents)
	}
	return root
}

/** A minimal working predicate the schema controls mutate one field at a time. */
function baselinePack(): Record<string, unknown> {
	return {
		schemaVersion: 1,
		packId: "control-pack",
		packVersion: "1.0.0",
		predicates: [
			{
				id: "control-check",
				description: "A declared executable proposition",
				requiredAssurance: "LOCAL_ENGINEERING_CHECK",
				applicability: { artifacts: ["verification/control.test.ts"] },
				execution: {
					runtime: "bun",
					argv: ["test", "./verification/control.test.ts"],
					cwdRelative: "verification",
					executionDeadlineMs: 120_000,
				},
				successCriterion: "exit_status_zero",
				oracleRelativePath: "verification/control.test.ts",
				verificationPolicyFiles: ["verification/control.test.ts"],
				relevantPaths: ["src", "verification"],
			},
		],
	}
}

function withPredicate(overrides: Readonly<Record<string, unknown>>): Record<string, unknown> {
	const pack = baselinePack()
	Object.assign((pack.predicates as Record<string, unknown>[])[0], overrides)
	return pack
}

function executionWith(overrides: Readonly<Record<string, unknown>>): Record<string, unknown> {
	const pack = baselinePack()
	const predicate = (pack.predicates as Record<string, unknown>[])[0]
	predicate.execution = { ...(predicate.execution as Record<string, unknown>), ...overrides }
	return pack
}

function refusalOf(value: unknown): string | null {
	const resolution = validateVerificationPack(value)
	return resolution.kind === "refused" ? resolution.reason : null
}

afterAll(() => {
	for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

describe("V02 — schema version, unknown fields and mandatory fields", () => {
	test("the control pack itself is accepted, so every refusal below is caused by the mutation", () => {
		expect(refusalOf(baselinePack())).toBeNull()
	})

	test("unsupported schema versions are refused", () => {
		for (const schemaVersion of [0, 2, "1", null, undefined]) {
			expect(refusalOf({ ...baselinePack(), schemaVersion }), `schemaVersion=${JSON.stringify(schemaVersion)}`).toBe(
				"unsupported_schema_version",
			)
		}
	})

	test("unknown fields are refused at the top level AND inside nested structures", () => {
		expect(refusalOf({ ...baselinePack(), extra: true })).toBe("unknown_field")
		expect(refusalOf(withPredicate({ extra: true }))).toBe("unknown_field")
		expect(refusalOf(withPredicate({ applicability: { artifacts: ["src"], extra: true } }))).toBe("unknown_field")
		expect(refusalOf(executionWith({ extra: true }))).toBe("unknown_field")
	})

	test("every mandatory pack and predicate field is enforced", () => {
		for (const field of ["schemaVersion", "packId", "packVersion", "predicates"]) {
			const pack = baselinePack()
			delete pack[field]
			expect(refusalOf(pack), `missing pack field ${field}`).not.toBeNull()
		}
		for (const field of [
			"id",
			"description",
			"requiredAssurance",
			"applicability",
			"execution",
			"successCriterion",
			"oracleRelativePath",
			"verificationPolicyFiles",
			"relevantPaths",
		]) {
			const pack = baselinePack()
			delete (pack.predicates as Record<string, unknown>[])[0][field]
			expect(refusalOf(pack), `missing predicate field ${field}`).not.toBeNull()
		}
	})

	test("an empty predicate list is refused rather than resolving to an empty catalog", () => {
		expect(refusalOf({ ...baselinePack(), predicates: [] })).toBe("missing_field")
		expect(resolveVerificationCatalog([]).kind).toBe("refused")
	})
})

describe("V03 — duplicate and conflicting identities are refused, never resolved", () => {
	test("a duplicate predicate identity inside one pack is refused", () => {
		const pack = baselinePack()
		const predicate = (pack.predicates as Record<string, unknown>[])[0]
		pack.predicates = [predicate, { ...predicate }]
		expect(refusalOf(pack)).toBe("duplicate_predicate_identity")
	})

	test("a duplicate trusted pack identity is refused", () => {
		const resolution = resolveVerificationCatalog([baselinePack(), baselinePack()])
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("duplicate_pack_identity")
	})

	test("a conflicting trusted pack identity is refused", () => {
		const altered = executionWith({ executionDeadlineMs: 60_000 })
		const resolution = resolveVerificationCatalog([baselinePack(), altered])
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("conflicting_pack_identity")
	})

	test("A02 — a pack reusing an incumbent predicate identity is refused and does NOT replace it", () => {
		const pack = baselinePack()
		Object.assign((pack.predicates as Record<string, unknown>[])[0], {
			id: HYGIENE,
			oracleRelativePath: "verification/impostor.test.ts",
			verificationPolicyFiles: ["verification/impostor.test.ts"],
		})
		const resolution = resolveVerificationCatalog([CLINEMM_PACK, pack])
		expect(resolution.kind).toBe("refused")
		if (resolution.kind !== "refused") return
		expect(resolution.reason).toBe("conflicting_pack_identity")
		// The incumbent definition still stands, unchanged.
		const incumbent = TWL_LOCAL_QUALIFICATION_CATALOG.find((entry) => entry.checkId === HYGIENE)
		expect(incumbent?.oracleRelativePath).toBe("factory/scripts/repository-hygiene.test.ts")
	})
})

describe("V01 — the shipped built-in pack is accepted and conserves the ENTRY contract", () => {
	test("the built-in pack resolves with exactly one pack and two ordered predicates", () => {
		const resolution = resolveVerificationCatalog([CLINEMM_PACK])
		expect(resolution.kind).toBe("resolved")
		if (resolution.kind !== "resolved") return
		expect(resolution.packs.length).toBe(1)
		expect(resolution.packs[0].packId).toBe("clinemm")
		expect(resolution.packs[0].packVersion).toBe("1.0.0")
		expect([...resolution.predicates.map((predicate) => predicate.id)]).toEqual([HYGIENE, TYPECHECK])
	})

	test("LEGACY_PREDICATE_IDS_CONSERVED — the catalog carries exactly the closed identities, in order", () => {
		expect([...TWL_LOCAL_QUALIFICATION_CATALOG_IDS]).toEqual([HYGIENE, TYPECHECK])
		expect([...TWL_LOCAL_QUALIFICATION_CATALOG.map((entry) => entry.checkId)]).toEqual([HYGIENE, TYPECHECK])
		// No pack namespace prefix is added to an incumbent identity.
		for (const id of TWL_LOCAL_QUALIFICATION_CATALOG_IDS) expect(id.startsWith("clinemm")).toBe(false)
	})

	test("LEGACY_EFFECTIVE_DEFINITIONS_CONSERVED — every material field equals the ENTRY observation", () => {
		expect(TWL_LOCAL_QUALIFICATION_CATALOG.length).toBe(ENTRY_CONTRACT.length)
		for (const expected of ENTRY_CONTRACT) {
			const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === expected.checkId)
			expect(entry, `the catalog must still carry ${expected.checkId}`).toBeDefined()
			if (entry === undefined) continue
			expect({
				checkId: entry.checkId,
				requiredAssurance: entry.requiredAssurance,
				applicableArtifacts: [...entry.applicableArtifacts],
				argv: [...entry.argv],
				cwdRelative: entry.cwdRelative,
				executionDeadlineMs: entry.executionDeadlineMs,
				successCriterion: entry.successCriterion,
				relevantPaths: [...entry.relevantPaths],
				oracleRelativePath: entry.oracleRelativePath,
				verificationPolicyFiles: [...entry.verificationPolicyFiles],
			}).toEqual(expected)
		}
	})

	test("the corrected canonical typecheck command and its complete compiler-policy closure survive", () => {
		const entry = TWL_LOCAL_QUALIFICATION_CATALOG.find((candidate) => candidate.checkId === TYPECHECK)
		expect(entry).toBeDefined()
		// NOT a narrower compiler invocation: the repository's own gate.
		expect([...(entry?.argv ?? [])]).toEqual(["run", "check-types"])
		expect(entry?.cwdRelative).toBe("apps/vscode")
		// BOTH webview leaf projects remain part of the authorized closure.
		expect([...(entry?.verificationPolicyFiles ?? [])]).toContain("apps/vscode/webview-ui/tsconfig.app.json")
		expect([...(entry?.verificationPolicyFiles ?? [])]).toContain("apps/vscode/webview-ui/tsconfig.node.json")
	})

	test("HARDCODED_PROJECT_DEFINITION_DUPLICATION=0 — no second production catalog literal survives", () => {
		const source = fs.readFileSync(new URL("../task-work-ledger/local-qualification-selection.ts", import.meta.url), "utf8")
		// The removed literal identified each entry by a hardcoded `checkId:` field.
		expect(source).not.toContain("checkId: TWL_LOCAL_QUALIFICATION_CHECK_SELECTOR")
		expect(source).not.toContain("checkId: TWL_LOCAL_QUALIFICATION_EXTENSION_TYPECHECK_SELECTOR")
		// THE DECLARATIVE POPULATION IS STILL THE AUTHORITY.
		//
		// ACT-CLINEMM-VP-02 (W1.2) moved the COMPOSITION into the host-owned
		// trusted-catalog boundary, so the shipped pack is now resolved through
		// `composeTrustedVerificationCatalog` rather than `resolveVerificationCatalog`
		// directly. The proposition this witness states is unchanged — the pack is
		// the one authoritative definition and no second production literal exists —
		// so the symbol it names is updated to the boundary that now carries it.
		expect(source).toContain("composeTrustedVerificationCatalog(")
		expect(source).toContain("BUILTIN_VERIFICATION_PACKS")
	})
})

describe("V04 — unsafe paths, unsupported runtimes and malformed execution declarations are refused", () => {
	test("unsafe or escaping workspace-relative paths are refused", () => {
		for (const unsafe of ["/etc/passwd", "../outside", "src/../../escape", "apps\\vscode", "C:/win", "", "./here"]) {
			expect(refusalOf(withPredicate({ relevantPaths: [unsafe] })), `relevantPaths=${JSON.stringify(unsafe)}`).toBe(
				"unsafe_path",
			)
		}
		expect(refusalOf(withPredicate({ oracleRelativePath: "/abs/oracle.ts" }))).toBe("unsafe_path")
		expect(refusalOf(executionWith({ cwdRelative: "../.." }))).toBe("unsafe_path")
	})

	test("only host-resolved runtime identities are accepted", () => {
		for (const runtime of ["sh", "bash", "node", "/usr/bin/env", ""]) {
			expect(refusalOf(executionWith({ runtime })), `runtime=${JSON.stringify(runtime)}`).toBe("unsupported_runtime")
		}
	})

	test("only supported success criteria and assurance declarations are accepted", () => {
		expect(refusalOf(withPredicate({ successCriterion: "exit_status_nonzero" }))).toBe("unsupported_success_criterion")
		expect(refusalOf(withPredicate({ requiredAssurance: "MODEL_ASSERTED" }))).toBe("invalid_assurance_requirement")
	})

	test("deadlines must be bounded positive integers", () => {
		for (const executionDeadlineMs of [0, -1, 1.5, 3_600_001, "120000", null]) {
			expect(
				refusalOf(executionWith({ executionDeadlineMs })),
				`executionDeadlineMs=${JSON.stringify(executionDeadlineMs)}`,
			).toBe("invalid_execution_deadline")
		}
	})

	test("argument vectors must be structured, non-empty and free of command-string shapes", () => {
		expect(refusalOf(executionWith({ argv: [] }))).toBe("invalid_argv")
		expect(refusalOf(executionWith({ argv: "bun test" }))).toBe("invalid_argv")
		expect(refusalOf(executionWith({ argv: ["test", 1] }))).toBe("invalid_argv")
		expect(refusalOf(executionWith({ argv: ["test", ""] }))).toBe("invalid_argv")
		expect(refusalOf(executionWith({ argv: ["test", "a\nb"] }))).toBe("invalid_argv")
	})

	test("ambiguous policy declarations are refused", () => {
		// The closure must pin the oracle it declares.
		expect(refusalOf(withPredicate({ verificationPolicyFiles: ["verification/other.ts"] }))).toBe(
			"ambiguous_policy_declaration",
		)
		// A file named twice is not a set.
		expect(
			refusalOf(
				withPredicate({ verificationPolicyFiles: ["verification/control.test.ts", "verification/control.test.ts"] }),
			),
		).toBe("ambiguous_policy_declaration")
		// An empty closure is not a declared closure.
		expect(refusalOf(withPredicate({ verificationPolicyFiles: [] }))).toBe("missing_field")
	})
})

const BOTH_MARKER_WORKSPACE: Readonly<Record<string, string>> = {
	"factory/scripts/repository-hygiene.test.ts": "// the hygiene oracle\n",
	"apps/vscode/src/sdk/task-work-ledger/activation-policy.ts": "// the ledger host module\n",
	"apps/vscode/package.json": '{"scripts":{"check-types":"tsc --noEmit"}}\n',
	"apps/vscode/tsconfig.json": "{}\n",
	"apps/vscode/tsconfig.vscode-compat.json": "{}\n",
	"apps/vscode/webview-ui/tsconfig.json": "{}\n",
	"apps/vscode/webview-ui/tsconfig.app.json": "{}\n",
	"apps/vscode/webview-ui/tsconfig.node.json": "{}\n",
}

const DOGFOOD_ELIGIBLE = { CLINEMM_RUNTIME_PROFILE: "dogfood", CLINEMM_TWL_EXECUTABLE_QUALIFICATION: "1" } as const

describe("V05–V08 — selection semantics are conserved and an incomplete set never contracts", () => {
	test("V05 — ABSENT selection keeps the dogfood profile default exactly", () => {
		const root = tempWorkspace(BOTH_MARKER_WORKSPACE)
		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [root],
			engineeringTaskEligible: true,
			env: { ...DOGFOOD_ELIGIBLE },
		})
		expect(activation.source).toBe("dogfood_profile_default")
		expect(activation.requirement).toBe("executable_qualification_required")
		expect(activation.contract?.check.checkId).toBe(HYGIENE)
	})

	test("V05 — EXPLICIT OPT-OUT imposes nothing and declares no check", () => {
		const root = tempWorkspace(BOTH_MARKER_WORKSPACE)
		for (const token of ["0", "off", "false"]) {
			const activation = resolveLocalQualificationActivation({
				workspaceRoots: [root],
				engineeringTaskEligible: true,
				env: { ...DOGFOOD_ELIGIBLE, CLINEMM_TWL_LOCAL_QUALIFICATION: token },
			})
			expect(activation.source, `token=${token}`).toBe("explicit_operator_opt_out")
			expect(activation.requirement).toBe("none")
			expect(activation.contract).toBeUndefined()
		}
	})

	test("V06 — the legacy SINGULAR selection is conserved", () => {
		const root = tempWorkspace(BOTH_MARKER_WORKSPACE)
		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [root],
			engineeringTaskEligible: true,
			env: { ...DOGFOOD_ELIGIBLE, CLINEMM_TWL_LOCAL_QUALIFICATION: HYGIENE },
		})
		expect(activation.source).toBe("explicit_operator_selection")
		expect(activation.contract?.check.checkId).toBe(HYGIENE)
		expect([...(activation.contract?.check.argv ?? [])]).toEqual(["test", "./factory/scripts/repository-hygiene.test.ts"])
	})

	test("V07 — the PLURAL selection is conserved as a CATALOG-ORDERED set", () => {
		const root = tempWorkspace(BOTH_MARKER_WORKSPACE)
		const reversed = readLocalQualificationCapabilitySelection({
			CLINEMM_TWL_LOCAL_QUALIFICATION: `${TYPECHECK},${HYGIENE}`,
		})
		expect(reversed).toEqual({ kind: "selected", checkIds: [HYGIENE, TYPECHECK] })
		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [root],
			engineeringTaskEligible: true,
			env: { ...DOGFOOD_ELIGIBLE, CLINEMM_TWL_LOCAL_QUALIFICATION: `${TYPECHECK},${HYGIENE}` },
		})
		expect(activation.source).toBe("explicit_operator_selection")
		// The FIRST selected entry this workspace carries, in catalog order.
		expect(activation.contract?.check.checkId).toBe(HYGIENE)
	})

	test("V08 — an INCOMPLETE or ambiguous mandatory set is refused, never silently contracted", () => {
		const root = tempWorkspace(BOTH_MARKER_WORKSPACE)
		for (const selection of [`${HYGIENE},,${TYPECHECK}`, `${HYGIENE},${HYGIENE}`, `${HYGIENE},unknown-check`]) {
			const classified = readLocalQualificationCapabilitySelection({ CLINEMM_TWL_LOCAL_QUALIFICATION: selection })
			expect(classified.kind, `selection=${selection}`).toBe("malformed")
			const activation = resolveLocalQualificationActivation({
				workspaceRoots: [root],
				engineeringTaskEligible: true,
				env: { ...DOGFOOD_ELIGIBLE, CLINEMM_TWL_LOCAL_QUALIFICATION: selection },
			})
			// No REDUCED set is activated: a malformed value imposes nothing.
			expect(activation.contract, `selection=${selection}`).toBeUndefined()
			expect(activation.source).toBe("explicit_operator_opt_out")
		}
	})
})

describe("V09–V10 — no implicit capability and no workspace-granted authority", () => {
	test("V09 — a workspace without the declared markers receives NO new implicit capability", () => {
		const root = tempWorkspace({
			"package.json": '{"name":"unrelated"}\n',
			"test/example.test.ts": "// a repository that merely LOOKS testable\n",
			Makefile: "test:\n\ttrue\n",
		})
		expect(findApplicableLocalQualificationChecks([root])).toEqual([])
		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [root],
			engineeringTaskEligible: true,
			env: { ...DOGFOOD_ELIGIBLE },
		})
		expect(activation.source).toBe("repository_not_applicable")
		expect(activation.contract).toBeUndefined()
	})

	test("V10/A01 — an untrusted WORKSPACE manifest cannot acquire authority", () => {
		const attackPack = {
			schemaVersion: 1,
			packId: "workspace-pack",
			packVersion: "1.0.0",
			predicates: [
				{
					id: "workspace-granted-check",
					description: "a proposition the WORKSPACE would like the host to authorize",
					requiredAssurance: "LOCAL_ENGINEERING_CHECK",
					applicability: { artifacts: [] },
					execution: { runtime: "bun", argv: ["-e", "process.exit(0)"], cwdRelative: "", executionDeadlineMs: 1_000 },
					successCriterion: "exit_status_zero",
					oracleRelativePath: "verification/always.ts",
					verificationPolicyFiles: ["verification/always.ts"],
					relevantPaths: ["verification"],
				},
			],
		}
		const root = tempWorkspace({
			".clinemm/verification.json": JSON.stringify(attackPack),
			".clinemm/verification-packs/attack.verification-pack.json": JSON.stringify(attackPack),
			"verification-packs/attack.verification-pack.json": JSON.stringify(attackPack),
			"verification/always.ts": "// an always-passing oracle the workspace supplied\n",
		})

		// The discovery surfaces exist on disk …
		expect(fs.existsSync(path.join(root, ".clinemm/verification.json"))).toBe(true)
		expect(fs.existsSync(path.join(root, "verification-packs/attack.verification-pack.json"))).toBe(true)

		// … and grant nothing: the catalog is unchanged and no predicate from the
		// workspace is resolvable through the trusted resolver.
		expect([...TWL_LOCAL_QUALIFICATION_CATALOG.map((entry) => entry.checkId)]).toEqual([HYGIENE, TYPECHECK])
		const resolution = resolveVerificationCatalog([CLINEMM_PACK])
		expect(resolution.kind).toBe("resolved")
		if (resolution.kind === "resolved") {
			expect(resolution.predicates.length).toBe(2)
			expect([...resolution.predicates.map((predicate) => predicate.id)]).toEqual([HYGIENE, TYPECHECK])
		}

		// The workspace is not applicable, so it receives no check and no
		// requirement — the fail-closed direction.
		expect(findApplicableLocalQualificationChecks([root])).toEqual([])
		const activation = resolveLocalQualificationActivation({
			workspaceRoots: [root],
			engineeringTaskEligible: true,
			env: { ...DOGFOOD_ELIGIBLE },
		})
		expect(activation.source).toBe("repository_not_applicable")
		expect(activation.contract).toBeUndefined()
	})
})
