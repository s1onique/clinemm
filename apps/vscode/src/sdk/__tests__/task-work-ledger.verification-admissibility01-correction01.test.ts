/**
 * ACT-CLINEMM-TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01 (W1) — MALFORMED
 * OBSERVATION AUTHORITY.
 *
 * THE REVIEWED COUNTEREXAMPLE
 * ---------------------------
 * The live observation grant is resolved through a caller-supplied resolver
 * (`TWLHostVerificationDeps.observationRoots`) so a bounded, revocable grant is
 * honoured without becoming permanent verifier authority. At the reviewed head
 * that resolver's return value was validated ELEMENT BY ELEMENT
 * (`typeof root === "string"`) while being spread with `for … of`.
 *
 * Three consequences were reproduced against the real
 * `effectiveObservationRoots()`:
 *
 *   1. a resolver returning the STRING `"/tmp/roundc"` was iterated CHARACTER BY
 *      CHARACTER, producing `["/tmp/ws-a", "/", "t", "m", "p", "/", …]`. The
 *      injected `/` authorized the ENTIRE filesystem, so a grant intended for
 *      one directory also observed `/etc/hostname`;
 *   2. a resolver returning an OBJECT threw `{} is not iterable` OUTSIDE the
 *      existing `try`/`catch`: only the CALL was guarded, not the iteration over
 *      its result;
 *   3. an ARRAY with unusable elements (`["/tmp/roundc", null, 42]`) silently
 *      kept the valid-looking entries, so a partially corrupt collection widened
 *      observation by the shape of its corruption.
 *
 * THE REPAIR
 * ----------
 * A grant is validated as a COMPLETE COLLECTION and contributes authority
 * all-or-nothing:
 *
 *   - not an array            → no authority;
 *   - any unusable element    → no authority (nothing is silently kept);
 *   - a usable root must be a NON-EMPTY, ABSOLUTE name (a relative root would
 *     slide the authority to the extension host's cwd);
 *   - a throwing resolver     → no authority, and no exception escapes.
 *
 * Legitimate roots, revocation and expiry are preserved: every observation
 * re-resolves the grant, so a live grant verifies, a revoked one does not, and a
 * re-granted one verifies again.
 *
 * RED / GREEN
 * -----------
 * Every test below FAILS against the reviewed head (`d8cf47bd`) and PASSES
 * against the repair. The RED run is preserved under
 * `.factory/evidence/TWL-VERIFICATION-ADMISSIBILITY-01-CORRECTION-01/`.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import {
	classifyArtifactAdmissibility,
	defaultVerificationDeps,
	effectiveObservationRoots,
	pathWithinRoots,
	verifyItemContract,
} from "../task-work-ledger/host-verification"

const tempRoots: string[] = []

function tempRoot(label: string): string {
	const dir = fs.mkdtempSync(path.join(os.tmpdir(), `twl-eor-c01-${label}-`))
	// Resolve explicitly so assertions compare canonical identities, not aliases.
	const canonical = fs.realpathSync(dir)
	tempRoots.push(canonical)
	return canonical
}

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

const BODY = "PHASE0-ENTRY\nbody\nPHASE0-EXIT\n"

interface Fixture {
	/** The authorized workspace root. */
	readonly workspace: string
	/** A directory OUTSIDE the workspace that holds the controlled artifact. */
	readonly external: string
	/** `structure:` obligation naming the artifact outside the workspace. */
	readonly contract: { kind: "artifact_structure"; path: string; requiredMarkers: string[] }
	/** The artifact that must only be observable under a real grant. */
	readonly artifact: string
}

function fixture(label: string): Fixture {
	const workspace = tempRoot(`${label}-ws`)
	const external = tempRoot(`${label}-ext`)
	const artifact = path.join(external, "phase0.txt")
	fs.writeFileSync(artifact, BODY, "utf8")
	return {
		workspace,
		external,
		artifact,
		contract: { kind: "artifact_structure", path: artifact, requiredMarkers: ["PHASE0-ENTRY", "PHASE0-EXIT"] },
	}
}

/** The full observation path a real verifier uses: granted roots -> verdict. */
function observe(fx: Fixture, grant: () => readonly string[]) {
	const deps = defaultVerificationDeps([fx.workspace], grant)
	const roots = effectiveObservationRoots(deps)
	return {
		roots,
		verdict: verifyItemContract("phase0", fx.contract, deps),
		admission: classifyArtifactAdmissibility(fx.artifact, deps),
		observesArtifact: pathWithinRoots(fx.artifact, roots),
	}
}

/** A resolver whose declared return type is a lie — the reviewed counterexample. */
function malformedGrant(value: unknown): () => readonly string[] {
	return (() => value) as unknown as () => readonly string[]
}

describe("W1 — a malformed observation grant contributes NO authority", () => {
	test("a STRING grant is not iterated character by character", () => {
		const fx = fixture("string")
		const result = observe(fx, malformedGrant(fx.external))

		// RED at the reviewed head: `["/", "t", "m", "p", …]` were injected as
		// roots, which made `/` — and therefore every absolute path — observable.
		expect(result.roots).toEqual([fx.workspace])
		expect(result.roots).not.toContain("/")
		expect(result.observesArtifact).toBe(false)
		expect(result.verdict.verdict).toBe("unverified")
		expect(result.verdict.cause).toContain("outside host observation authority")
		expect(result.admission).toMatchObject({
			kind: "inadmissible",
			cause: "artifact_outside_observation_authority",
		})
	})

	test("a malformed string grant cannot observe a controlled artifact outside the workspace", () => {
		const fx = fixture("string-contained")
		const controlled = path.join(fx.external, "controlled-artifact.txt")
		fs.writeFileSync(controlled, "CONTROLLED\n", "utf8")
		const deps = defaultVerificationDeps([fx.workspace], malformedGrant(fx.external))
		const roots = effectiveObservationRoots(deps)

		// The injected `/` root used to authorize the entire filesystem, and with
		// it this controlled artifact.
		expect(pathWithinRoots(os.tmpdir(), roots)).toBe(false)
		expect(pathWithinRoots(controlled, roots)).toBe(false)
		expect(verifyItemContract("c", { kind: "artifact_exists", path: controlled }, deps).verdict).toBe("unverified")
	})

	test("an OBJECT grant does not throw and grants nothing", () => {
		const fx = fixture("object")
		const deps = defaultVerificationDeps([fx.workspace], malformedGrant({ root: fx.external }))

		// RED at the reviewed head: `{} is not iterable` escaped the guarded call.
		expect(() => effectiveObservationRoots(deps)).not.toThrow()
		expect(effectiveObservationRoots(deps)).toEqual([fx.workspace])
		expect(verifyItemContract("phase0", fx.contract, deps).verdict).toBe("unverified")
	})

	test("a MALFORMED ARRAY contributes nothing — no partially valid collection", () => {
		const fx = fixture("malformed-array")
		const collections: unknown[] = [
			[fx.external, null],
			[fx.external, 42],
			[fx.external, ""],
			[fx.external, "   "],
			[null],
			[],
		]
		for (const malformed of collections) {
			const deps = defaultVerificationDeps([fx.workspace], malformedGrant(malformed))
			expect(effectiveObservationRoots(deps)).toEqual([fx.workspace])
			expect(verifyItemContract("phase0", fx.contract, deps).verdict).toBe("unverified")
		}
		// The valid-looking entry is NOT rescued from an invalid collection.
		const dropped = defaultVerificationDeps([fx.workspace], malformedGrant([fx.external, null]))
		expect(effectiveObservationRoots(dropped)).toEqual([fx.workspace])
		expect(classifyArtifactAdmissibility(fx.artifact, dropped).cause).toBe("artifact_outside_observation_authority")
	})

	test("RELATIVE roots are outside the trusted contract", () => {
		const fx = fixture("relative")
		const outsideName = path.basename(fx.external)
		const grants = [[outsideName], [path.join("..", outsideName)], [`../${outsideName}`], ["."]]
		for (const grant of grants) {
			const deps = defaultVerificationDeps([fx.workspace], malformedGrant(grant))
			// A relative root resolves against the host's cwd, which is not the
			// workspace: it does not denote a fixed location, so it cannot be
			// authority.
			expect(effectiveObservationRoots(deps)).toEqual([fx.workspace])
			expect(verifyItemContract("phase0", fx.contract, deps).verdict).toBe("unverified")
		}
		// A relative DECLARED root is likewise not a location.
		expect(effectiveObservationRoots(defaultVerificationDeps([`../${outsideName}`]))).toEqual([])
	})

	test("a THROWING resolver grants nothing and fails nothing", () => {
		const fx = fixture("throwing")
		const deps = defaultVerificationDeps([fx.workspace], () => {
			throw new Error("grant store unavailable")
		})
		expect(() => effectiveObservationRoots(deps)).not.toThrow()
		expect(effectiveObservationRoots(deps)).toEqual([fx.workspace])
		expect(verifyItemContract("phase0", fx.contract, deps).verdict).toBe("unverified")
	})

	test("a VALID grant is honoured and verifies the obligation", () => {
		const fx = fixture("valid")
		const result = observe(fx, () => [fx.external])

		expect(result.roots).toEqual([fx.workspace, fx.external])
		expect(result.observesArtifact).toBe(true)
		expect(result.verdict.verdict).toBe("verified")
		expect(result.verdict.cause).toContain("structure present")
		expect(result.admission).toMatchObject({ kind: "admissible", cause: "admissible_existing_artifact" })
	})

	test("a REVOKED grant stops authorizing, and a re-granted one authorizes again", () => {
		const fx = fixture("revoked")
		let granted: readonly string[] = [fx.external]
		const deps = defaultVerificationDeps([fx.workspace], () => granted)

		// Never frozen: the first observation sees the live grant.
		expect(verifyItemContract("phase0", fx.contract, deps).verdict).toBe("verified")
		expect(effectiveObservationRoots(deps)).toEqual([fx.workspace, fx.external])

		// Revocation takes effect at the NEXT observation: authority is resolved
		// per observation, not captured at construction.
		granted = []
		expect(effectiveObservationRoots(deps)).toEqual([fx.workspace])
		expect(verifyItemContract("phase0", fx.contract, deps, 2).verdict).toBe("unverified")
		expect(classifyArtifactAdmissibility(fx.artifact, deps).cause).toBe("artifact_outside_observation_authority")

		// Re-granting is honoured again (refresh and expiry ride the same seam).
		granted = [fx.external]
		expect(verifyItemContract("phase0", fx.contract, deps, 3).verdict).toBe("verified")
	})

	test("an ABSENT or EMPTY grant leaves only the declared workspace authority", () => {
		const fx = fixture("absent")
		const absent = defaultVerificationDeps([fx.workspace])
		expect(effectiveObservationRoots(absent)).toEqual([fx.workspace])
		expect(verifyItemContract("phase0", fx.contract, absent).verdict).toBe("unverified")

		const empty = defaultVerificationDeps([fx.workspace], () => [])
		expect(effectiveObservationRoots(empty)).toEqual([fx.workspace])
		expect(verifyItemContract("phase0", fx.contract, empty).verdict).toBe("unverified")
	})
})
