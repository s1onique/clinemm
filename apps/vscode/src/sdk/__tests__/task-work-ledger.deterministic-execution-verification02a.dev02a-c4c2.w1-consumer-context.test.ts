/**
 * ACT-CLINEMM-DEV-02A-C4-C2 (F68) — TRUSTED CONSUMER CONTEXT.
 *
 * The kernel admission gate asks a DEVELOPMENT consumer to prove the CURRENT
 * material inputs still fingerprint to the recorded digest, while an INSTALLED
 * distribution (which legitimately has no Elm source and no compiler) validates
 * only the integrity and compatibility of what release preparation staged.
 *
 * The predecessor inferred that context from a `runtime-assets` PATHNAME
 * COMPONENT. A pathname is a property of wherever a file happens to sit, so a
 * development artifact relocated under such a directory was granted the
 * source-free ride and skipped the freshness validation a development consumer
 * must supply. These witnesses pin the derived contract: the context is provided
 * by the caller (or derived from the pinned production path), NEVER from the
 * artifact's path.
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { loadTaskWorkLedgerKernel } from "../task-work-ledger/elm-bridge"
import {
	resolveTaskWorkLedgerConsumerContext,
	setTaskWorkLedgerProductionKernelPath,
} from "../task-work-ledger/kernel-path"

const PROJECT = fileURLToPath(new URL("../../../elm/task-work-ledger/", import.meta.url))
const VENDOR = path.join(PROJECT, "vendor")
const MEMBERS = {
	js: "task-work-ledger.js",
	sha: "task-work-ledger.js.sha256",
	meta: "task-work-ledger.js.build.json",
}

let scratch: string

beforeEach(() => {
	scratch = fs.mkdtempSync(path.join(os.tmpdir(), "c4c2-f68-"))
})

afterEach(() => {
	fs.rmSync(scratch, { recursive: true, force: true })
})

/** A release-layout copy: only the released artifact set, no Elm source. */
function sourceFreeArtifact(label: string): string {
	const dir = path.join(scratch, label, "runtime-assets")
	fs.mkdirSync(dir, { recursive: true })
	for (const name of Object.values(MEMBERS)) {
		fs.copyFileSync(path.join(VENDOR, name), path.join(dir, name))
	}
	return path.join(dir, MEMBERS.js)
}

/** A full development project copy: artifact set AND Elm source, resolvable. */
function developmentProject(label: string, opts: { withSource: boolean }): string {
	const root = path.join(scratch, label)
	fs.mkdirSync(path.join(root, "vendor"), { recursive: true })
	for (const name of Object.values(MEMBERS)) {
		fs.copyFileSync(path.join(VENDOR, name), path.join(root, "vendor", name))
	}
	if (opts.withSource) {
		fs.copyFileSync(path.join(PROJECT, "elm.json"), path.join(root, "elm.json"))
		fs.mkdirSync(path.join(root, "src"), { recursive: true })
		for (const name of fs.readdirSync(path.join(PROJECT, "src"))) {
			fs.copyFileSync(path.join(PROJECT, "src", name), path.join(root, "src", name))
		}
		fs.mkdirSync(path.join(root, "scripts"), { recursive: true })
		for (const name of fs.readdirSync(path.join(PROJECT, "scripts"))) {
			fs.copyFileSync(path.join(PROJECT, "scripts", name), path.join(root, "scripts", name))
		}
	}
	return path.join(root, "vendor", MEMBERS.js)
}

function refusalOf(run: () => unknown): string {
	try {
		run()
		return "admitted"
	} catch (error) {
		const message = (error as Error).message ?? String(error)
		return /refused \(([a-z_]+)\)/.exec(message)?.[1] ?? message.slice(0, 80)
	}
}

describe("F68 — explicit trusted consumer context", () => {
	it("EXPLICIT_DEVELOPMENT_CONSUMER refuses a source-free artifact", () => {
		// A development consumer MUST prove current material inputs; with no Elm
		// source resolvable it fails closed rather than silently downgrading.
		expect(refusalOf(() => loadTaskWorkLedgerKernel(sourceFreeArtifact("dev-free"), { consumer: "development" }))).toBe(
			"freshness_context_unresolved",
		)
	})

	it("EXPLICIT_INSTALLED_CONSUMER admits the same source-free artifact", () => {
		// The installed distribution legitimately has no Elm source and no
		// compiler: it validates integrity/compatibility of what staging produced.
		// The discriminator against the development case above is the ADMISSION
		// DECISION — this load returns without throwing.
		const kernel = loadTaskWorkLedgerKernel(sourceFreeArtifact("inst-free"), { consumer: "installed" })
		expect(Array.isArray(kernel.authoritySemantics())).toBe(true)
	})

	it("DEVELOPMENT_SOURCE_MISSING refuses rather than becoming installed", () => {
		const artifact = developmentProject("dev-missing", { withSource: false })
		expect(refusalOf(() => loadTaskWorkLedgerKernel(artifact, { consumer: "development" }))).toBe(
			"freshness_context_unresolved",
		)
	})

	it("RELOCATED_DEVELOPMENT_ARTIFACT defaults to development and refuses", () => {
		// No explicit consumer: the default is FAIL-CLOSED development, so the
		// freshness validation cannot be omitted by omitting the source.
		const artifact = developmentProject("dev-relocated", { withSource: false })
		expect(refusalOf(() => loadTaskWorkLedgerKernel(artifact))).toBe("freshness_context_unresolved")
	})

	it("DEVELOPMENT_ARTIFACT_UNDER_RUNTIME_ASSETS_PATH is not granted the ride", () => {
		// The kernel sits at <root>/runtime-assets/… but has NO resolvable source
		// beside it. Before the C4-C2 correction the `runtime-assets` pathname
		// component alone inferred `installed` and admitted it. A pathname must not
		// grant a development consumer permission to skip freshness.
		const artifact = sourceFreeArtifact("dev-under-runtime-assets")
		expect(artifact).toContain(`${path.sep}runtime-assets${path.sep}`)
		expect(refusalOf(() => loadTaskWorkLedgerKernel(artifact))).toBe("freshness_context_unresolved")
	})

	it("GENUINE_SOURCE_FREE_STAGED_ARTIFACT admits and preserves executable assurance", async () => {
		// The real staging shape: exactly the released artifact set, no Elm source,
		// no compiler. Declared `installed`, it must validate AND grant authority.
		const kernel = loadTaskWorkLedgerKernel(sourceFreeArtifact("genuine-staged"), { consumer: "installed" })
		const result = await kernel.apply(
			{
				tag: "initialize",
				sessionId: "s-c4c2-f68",
				taskId: "t-c4c2-f68",
				objective: "consumer context",
				completionCondition: null,
				completionPolicy: "host_verification_only",
				rootAssurance: "host_verification",
				qualificationRequirement: "executable_qualification_required",
				items: [{ itemId: "exec", title: "obligation", assuranceRequirement: "executable_verification" }],
			},
			null,
		)
		expect(result.model.items.find((item) => item.itemId === "exec")?.assuranceRequirement).toBe(
			"executable_verification",
		)
	}, 60_000)
})

describe("F67 — host freshness refuses an unenumerable source directory", () => {
	it("refuses rather than treating the failure as an empty input population", () => {
		// `elm.json` declares `lib` as a supported source directory, but `lib` is a
		// regular FILE: `readdirSync` throws ENOTDIR. The mirrored TS enumeration
		// must REFUSE — not return an empty population that silently recomputes a
		// fingerprint over zero inputs.
		const artifact = developmentProject("enum-fail", { withSource: true })
		const root = path.dirname(path.dirname(artifact))
		const elmJson = JSON.parse(fs.readFileSync(path.join(root, "elm.json"), "utf8")) as {
			"source-directories": string[]
		}
		elmJson["source-directories"] = [...elmJson["source-directories"], "lib"]
		fs.writeFileSync(path.join(root, "elm.json"), JSON.stringify(elmJson), "utf8")
		fs.writeFileSync(path.join(root, "lib"), "not a directory", "utf8")
		expect(refusalOf(() => loadTaskWorkLedgerKernel(artifact, { consumer: "development" }))).toBe(
			"build_input_unreadable",
		)
	})
})

describe("F68 — trusted context derivation from the pinned production fact", () => {
	afterEach(() => setTaskWorkLedgerProductionKernelPath(null))

	it("derives development while nothing is pinned and installed once pinned", () => {
		setTaskWorkLedgerProductionKernelPath(null)
		expect(resolveTaskWorkLedgerConsumerContext()).toBe("development")
		setTaskWorkLedgerProductionKernelPath(
			path.join(scratch, "runtime-assets", "task-work-ledger.js"),
		)
		expect(resolveTaskWorkLedgerConsumerContext()).toBe("installed")
	})
})

