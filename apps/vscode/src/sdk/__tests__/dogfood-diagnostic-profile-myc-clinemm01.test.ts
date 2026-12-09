/**
 * ACT-MYC-CLINEMM-DOGFOOD-DIAGNOSTIC-PROFILE01 — RED tests for the
 * M (myc-prime live diag) and R (provider-request capture) knobs of
 * the central dogfood diagnostic profile.
 *
 * EVIDENCE CLASSIFICATION: SYNTHETIC_REAL.
 *   The suite drives the REAL `resolveEffectiveMycPrimeLiveDiag` /
 *   `applyMycPrimeLiveDiagDiagnosticProfile` /
 *   `resolveEffectiveProviderRequestCapture` /
 *   `applyProviderRequestCaptureDiagnosticProfile` production
 *   resolvers and activation helpers, plus the REAL
 *   `setMycPrimeLiveDiagEnabled` module seam setter and the REAL
 *   `isMycPrimeLiveDiagEnabled` module seam getter.
 *
 *   The bounded env adapter (applyProviderRequestCaptureDiagnosticProfile)
 *   writes `process.env.CLINE_CAPTURE_*` and `process.env.CLINE_DATA_DIR`.
 *   Tests snapshot/restore the env around the call to keep state
 *   isolation honest.
 *
 * Tests covered (per ACT §25-§29):
 *   M1 (MDP-01) public + env absent          -> myc diag OFF
 *   M2 (MDP-02) dogfood + env absent         -> myc diag ON
 *   M3 (MDP-03) dogfood + explicit OFF       -> OFF
 *   M4 (MDP-04) public + explicit ON         -> ON (the legacy
 *                                              operator opt-in is
 *                                              preserved in either
 *                                              profile; matches the
 *                                              legacy ACT-03 contract
 *                                              that `=1` enables)
 *   M5 (MDP-05) garbage value                -> profile default
 *   M6 (MDP-06) activation applies resolved state to module seam
 *   M7 (MDP-07) activation is idempotent
 *   M8 (MDP-08) public default leaves singleton untouched on record attempt
 *
 *   R1 (MDP-09) public + capture env absent  -> provider capture off
 *   R2 (MDP-10) dogfood + capture env absent -> provider capture summary
 *   R3 (MDP-11) dogfood + explicit off       -> off
 *   R4 (MDP-12) public + explicit full       -> full
 *   R5 (MDP-13) explicit summary             -> summary
 *   R6 (MDP-14) dogfood default              -> wire capture false
 *   R7 (MDP-15) explicit CLINE_CAPTURE_WIRE=true -> true
 *   R8 (MDP-16) dogfood capture root resolves outside repository
 *   R9 (MDP-17) cleanup default              -> on
 *   R10(MDP-18) explicit cleanup OFF         -> honored
 *
 *   AC1 (ACT §27) activation order: myc seam armed before provider
 *       capture effective config established before the recorder runs
 *   AC2 (ACT §28) public conservation: zero diagnostic state writes
 *       when public + no env
 *   AC3 (ACT §29) dogfood integration: full set of effective values
 */

import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import {
	__resetMycPrimeLiveDiagDiagnosticProfileForTests,
	applyMycPrimeLiveDiagDiagnosticProfile,
	applyProviderRequestCaptureDiagnosticProfile,
	DOGFOOD_PROVIDER_CAPTURE_CLEANUP_DEFAULT,
	DOGFOOD_PROVIDER_CAPTURE_MODE_DEFAULT,
	DOGFOOD_PROVIDER_WIRE_CAPTURE_DEFAULT,
	PROVIDER_REQUEST_CAPTURE_FEATURE_ID,
	resolveEffectiveMycPrimeLiveDiag,
	resolveEffectiveProviderRequestCapture,
	resolveProviderRequestCaptureProfileMode,
} from "../dogfood-diagnostic-profile"
import { applyDogfoodFeatureActivationProfile, resetDogfoodFeatureActivationProfile } from "../dogfood-feature-activation"
import { getDogfoodFeatureDefinition, resolveDogfoodFeatureStates } from "../dogfood-feature-profile"
import { collectEvidenceInventory, DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID } from "../incident-evidence-inventory"
import {
	getMycPrimeLiveDiag,
	isMycPrimeLiveDiagEnabled,
	recordMycPrimeLiveAcquisition,
	setMycPrimeLiveDiagEnabled,
	startMycPrimeLiveDiag,
} from "../myc-prime-live-diag"

const ENV_KEYS = [
	"CLINEMM_MYC_PRIME_DIAG",
	"CLINE_CAPTURE_PROVIDER_REQUEST",
	"CLINE_CAPTURE_WIRE",
	"CLINE_CAPTURE_CLEANUP",
	"CLINE_CAPTURE_DIR",
	"CLINE_DATA_DIR",
	"CLINE_CAPTURE_MAX_PREVIEW_BYTES",
	"CLINEMM_RUNTIME_PROFILE",
] as const

function snapshotEnv(): Record<string, string | undefined> {
	const snap: Record<string, string | undefined> = {}
	for (const k of ENV_KEYS) {
		snap[k] = process.env[k]
	}
	return snap
}

function restoreEnv(snap: Record<string, string | undefined>): void {
	for (const k of ENV_KEYS) {
		if (snap[k] === undefined) {
			delete process.env[k]
		} else {
			process.env[k] = snap[k]
		}
	}
}

let tmpRoot = ""
const savedEnv = snapshotEnv()

beforeEach(() => {
	__resetMycPrimeLiveDiagDiagnosticProfileForTests()
	for (const k of ENV_KEYS) {
		delete process.env[k]
	}
	tmpRoot = mkdtempSync(join(tmpdir(), "clinemm-dp-myc01-"))
})

afterEach(() => {
	restoreEnv(savedEnv)
	__resetMycPrimeLiveDiagDiagnosticProfileForTests()
	if (tmpRoot) {
		rmSync(tmpRoot, { recursive: true, force: true })
	}
})

// ============================================================================
// M knob — myc prime live diagnostic precedence (MDP-01..MDP-05)
// ============================================================================

describe("MDP-01..MDP-05: resolveEffectiveMycPrimeLiveDiag precedence", () => {
	it("MDP-01: public + env absent -> OFF", () => {
		const r = resolveEffectiveMycPrimeLiveDiag({}, false)
		expect(r).toEqual({ enabled: false, source: "profile" })
	})

	it("MDP-02: dogfood + env absent -> ON (auto-on, the live-qual operator no longer needs the env)", () => {
		const r = resolveEffectiveMycPrimeLiveDiag({}, true)
		expect(r).toEqual({ enabled: true, source: "profile" })
	})

	it("MDP-03: dogfood + explicit OFF -> OFF (env override-down wins)", () => {
		for (const v of ["0", "off", "false"]) {
			const r = resolveEffectiveMycPrimeLiveDiag({ CLINEMM_MYC_PRIME_DIAG: v }, true)
			expect(r).toEqual({ enabled: false, source: "env" })
		}
	})

	it("MDP-04a: public + explicit ON -> ON (legacy ACT-03 opt-in preserved)", () => {
		for (const v of ["1", "true", "yes"]) {
			const r = resolveEffectiveMycPrimeLiveDiag({ CLINEMM_MYC_PRIME_DIAG: v }, false)
			expect(r).toEqual({ enabled: true, source: "env" })
		}
	})

	it("MDP-04b: dogfood + explicit ON -> ON (env override-up wins)", () => {
		const r = resolveEffectiveMycPrimeLiveDiag({ CLINEMM_MYC_PRIME_DIAG: "1" }, true)
		expect(r).toEqual({ enabled: true, source: "env" })
	})

	it("MDP-05: garbage value -> profile default", () => {
		const r = resolveEffectiveMycPrimeLiveDiag({ CLINEMM_MYC_PRIME_DIAG: "banana" }, true)
		expect(r).toEqual({ enabled: true, source: "profile" })
		const r2 = resolveEffectiveMycPrimeLiveDiag({ CLINEMM_MYC_PRIME_DIAG: "BANANA" }, false)
		expect(r2).toEqual({ enabled: false, source: "profile" })
	})
})

// ============================================================================
// M knob — activation applies resolved state to module seam (MDP-06, MDP-07)
// ============================================================================

describe("MDP-06..MDP-07: applyMycPrimeLiveDiagDiagnosticProfile activation", () => {
	it("MDP-06a: dogfood + env absent arms the module seam ON (one-shot)", () => {
		const result = applyMycPrimeLiveDiagDiagnosticProfile(true, {})
		expect(result).toEqual({ enabled: true, flipped: true })
		expect(isMycPrimeLiveDiagEnabled()).toBe(true)
	})

	it("MDP-06b: public + env absent arms the module seam OFF", () => {
		const result = applyMycPrimeLiveDiagDiagnosticProfile(false, {})
		expect(result).toEqual({ enabled: false, flipped: false })
		expect(isMycPrimeLiveDiagEnabled()).toBe(false)
	})

	it("MDP-06c: dogfood + explicit OFF overrides auto-on to OFF", () => {
		const result = applyMycPrimeLiveDiagDiagnosticProfile(true, { CLINEMM_MYC_PRIME_DIAG: "0" })
		expect(result).toEqual({ enabled: false, flipped: false })
		expect(isMycPrimeLiveDiagEnabled()).toBe(false)
	})

	it("MDP-07: activation is idempotent (calling twice with same state -> flipped=false on second call)", () => {
		const r1 = applyMycPrimeLiveDiagDiagnosticProfile(true, {})
		expect(r1.flipped).toBe(true)
		const r2 = applyMycPrimeLiveDiagDiagnosticProfile(true, {})
		expect(r2.flipped).toBe(false)
		expect(r2.enabled).toBe(true)
		expect(isMycPrimeLiveDiagEnabled()).toBe(true)
	})

	it("MDP-07b: flipping from ON to OFF is detected and applied", () => {
		applyMycPrimeLiveDiagDiagnosticProfile(true, {})
		expect(isMycPrimeLiveDiagEnabled()).toBe(true)
		const result = applyMycPrimeLiveDiagDiagnosticProfile(true, { CLINEMM_MYC_PRIME_DIAG: "0" })
		expect(result).toEqual({ enabled: false, flipped: true })
		expect(isMycPrimeLiveDiagEnabled()).toBe(false)
	})
})

// ============================================================================
// M knob — public default leaves singleton untouched (MDP-08)
// ============================================================================

describe("MDP-08: public default leaves the myc diag singleton untouched", () => {
	it("public + no env -> recorders are no-ops, no entries written", () => {
		applyMycPrimeLiveDiagDiagnosticProfile(false, {})
		startMycPrimeLiveDiag("hs-public")
		recordMycPrimeLiveAcquisition("hs-public", {
			attempted: true,
			serverDetected: true,
			status: "ok",
			textPresent: true,
			textBytes: 42,
			phase: "tool_call",
			sessionConnectionStatus: "spawned",
			toolFound: true,
		})
		expect(getMycPrimeLiveDiag("hs-public")).toBeUndefined()
	})
})

// ============================================================================
// R knob — provider-request capture precedence (MDP-09..MDP-13)
// ============================================================================

describe("MDP-09..MDP-13: resolveEffectiveProviderRequestCapture precedence", () => {
	it("MDP-09: public + capture env absent -> capture off (public default OFF)", () => {
		const r = resolveEffectiveProviderRequestCapture({}, false, null)
		expect(r.captureMode).toBe("off")
		expect(r.source.captureMode).toBe("profile")
	})

	it("MDP-10: dogfood + capture env absent -> capture summary", () => {
		const r = resolveEffectiveProviderRequestCapture({}, true, tmpRoot)
		expect(r.captureMode).toBe(DOGFOOD_PROVIDER_CAPTURE_MODE_DEFAULT)
		// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01): the
		// dogfood profile default is "summary" — NEVER "full". "full"
		// retains the RAW provider payload and is an EXPLICIT OPERATOR
		// SELECTION only.
		expect(r.captureMode).toBe("summary")
		expect(r.source.captureMode).toBe("profile")
	})

	it("MDP-11: dogfood + explicit off -> off (env override-down wins)", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "off" }, true, tmpRoot)
		expect(r.captureMode).toBe("off")
		expect(r.source.captureMode).toBe("env")
	})

	it("MDP-12: public + explicit full -> full (operator opt-up honored)", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "full" }, false, null)
		expect(r.captureMode).toBe("full")
		expect(r.source.captureMode).toBe("env")
	})

	it("MDP-13: explicit summary -> summary (both profiles)", () => {
		const r1 = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "summary" }, false, null)
		expect(r1.captureMode).toBe("summary")
		expect(r1.source.captureMode).toBe("env")
		const r2 = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "summary" }, true, tmpRoot)
		expect(r2.captureMode).toBe("summary")
		expect(r2.source.captureMode).toBe("env")
	})

	it("MDP-NEG-1: garbage capture env -> profile default", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "banana" }, true, tmpRoot)
		// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01): the
		// incumbent validation behaviour is CONSERVED — a malformed
		// override falls through to the PROFILE DEFAULT, which is now
		// "summary".
		expect(r.captureMode).toBe("summary")
		expect(r.source.captureMode).toBe("profile")
	})
})

// ============================================================================
// R knob — wire capture default and override (MDP-14, MDP-15)
// ============================================================================

describe("MDP-14..MDP-15: wire capture", () => {
	it("MDP-14: dogfood default -> wire capture false (matches DOGFOOD_PROVIDER_WIRE_CAPTURE_DEFAULT)", () => {
		const r = resolveEffectiveProviderRequestCapture({}, true, tmpRoot)
		expect(r.wireCapture).toBe(DOGFOOD_PROVIDER_WIRE_CAPTURE_DEFAULT)
		expect(r.wireCapture).toBe(false)
		expect(r.source.wireCapture).toBe("profile")
	})

	it("MDP-15a: explicit CLINE_CAPTURE_WIRE=true -> true", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_WIRE: "true" }, true, tmpRoot)
		expect(r.wireCapture).toBe(true)
		expect(r.source.wireCapture).toBe("env")
	})

	it("MDP-15b: explicit CLINE_CAPTURE_WIRE=1 -> true", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_WIRE: "1" }, true, tmpRoot)
		expect(r.wireCapture).toBe(true)
		expect(r.source.wireCapture).toBe("env")
	})

	it("MDP-15c: explicit CLINE_CAPTURE_WIRE=false -> false", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_WIRE: "false" }, true, tmpRoot)
		expect(r.wireCapture).toBe(false)
		expect(r.source.wireCapture).toBe("env")
	})

	it("MDP-15d: garbage CLINE_CAPTURE_WIRE -> profile default", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_WIRE: "banana" }, true, tmpRoot)
		expect(r.wireCapture).toBe(DOGFOOD_PROVIDER_WIRE_CAPTURE_DEFAULT)
		expect(r.source.wireCapture).toBe("profile")
	})
})

// ============================================================================
// R knob — capture root resolution (MDP-16)
// ============================================================================

describe("MDP-16: capture root resolves outside repository", () => {
	it("dogfood + dataDir -> dataDir binding is set", () => {
		const r = resolveEffectiveProviderRequestCapture({}, true, tmpRoot)
		expect(r.dataDir).toBe(tmpRoot)
	})

	it("public + dataDir -> dataDir binding is null (we do NOT inject in public)", () => {
		const r = resolveEffectiveProviderRequestCapture({}, false, tmpRoot)
		expect(r.dataDir).toBeNull()
	})

	it("dogfood + empty dataDir -> dataDir binding is null", () => {
		const r = resolveEffectiveProviderRequestCapture({}, true, "")
		expect(r.dataDir).toBeNull()
	})

	it("tmpRoot does NOT equal the forbidden /tmp/clinemm-live04-capture sentinel", () => {
		const r = resolveEffectiveProviderRequestCapture({}, true, tmpRoot)
		expect(r.dataDir).not.toBe("/tmp/clinemm-live04-capture")
		expect(r.dataDir).toBe(tmpRoot)
	})
})

// ============================================================================
// R knob — cleanup default and override (MDP-17, MDP-18)
// ============================================================================

describe("MDP-17..MDP-18: cleanup", () => {
	it("MDP-17: dogfood default -> cleanup on (DOGFOOD_PROVIDER_CAPTURE_CLEANUP_DEFAULT)", () => {
		const r = resolveEffectiveProviderRequestCapture({}, true, tmpRoot)
		expect(r.cleanup).toBe(DOGFOOD_PROVIDER_CAPTURE_CLEANUP_DEFAULT)
		expect(r.cleanup).toBe("on")
		expect(r.source.cleanup).toBe("profile")
	})

	it("MDP-17b: public default -> cleanup on", () => {
		const r = resolveEffectiveProviderRequestCapture({}, false, null)
		expect(r.cleanup).toBe("on")
	})

	it("MDP-18: explicit CLINE_CAPTURE_CLEANUP=off -> cleanup off (env wins)", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_CLEANUP: "off" }, true, tmpRoot)
		expect(r.cleanup).toBe("off")
		expect(r.source.cleanup).toBe("env")
	})

	it("MDP-18b: explicit CLINE_CAPTURE_CLEANUP=on -> cleanup on (no-op profile default)", () => {
		const r = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_CLEANUP: "on" }, true, tmpRoot)
		expect(r.cleanup).toBe("on")
	})
})

// ============================================================================
// R knob — applyProviderRequestCaptureDiagnosticProfile activation
// ============================================================================

describe("applyProviderRequestCaptureDiagnosticProfile activation", () => {
	it("writes the EFFECTIVE values to process.env ONCE (dogfood default)", () => {
		const result = applyProviderRequestCaptureDiagnosticProfile(true, {}, tmpRoot)
		expect(result.captureMode).toBe("summary")
		expect(result.wireCapture).toBe(false)
		expect(result.cleanup).toBe("on")
		expect(result.dataDir).toBe(tmpRoot)
		expect(result.flipped).toBe(true)
		// Bounded env adapter policy: only the values that differ from
		// upstream defaults are written. CLINE_CAPTURE_WIRE and
		// CLINE_CAPTURE_CLEANUP stay unset because their upstream
		// defaults already match the resolved dogfood values (false
		// and "on" respectively).
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBe("summary")
		expect(process.env.CLINE_CAPTURE_WIRE).toBeUndefined()
		expect(process.env.CLINE_CAPTURE_CLEANUP).toBeUndefined()
		expect(process.env.CLINE_DATA_DIR).toBe(tmpRoot)
	})

	it("public default leaves process.env untouched (no auto-injection)", () => {
		const result = applyProviderRequestCaptureDiagnosticProfile(false, {}, tmpRoot)
		expect(result.captureMode).toBe("off")
		expect(result.dataDir).toBeNull()
		expect(result.flipped).toBe(false)
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBeUndefined()
		expect(process.env.CLINE_CAPTURE_WIRE).toBeUndefined()
		expect(process.env.CLINE_CAPTURE_CLEANUP).toBeUndefined()
		expect(process.env.CLINE_DATA_DIR).toBeUndefined()
	})

	it("operator-explicit values WIN over the profile default (helper does NOT mutate operator-set vars)", () => {
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "summary"
		process.env.CLINE_CAPTURE_WIRE = "true"
		process.env.CLINE_CAPTURE_CLEANUP = "off"
		const result = applyProviderRequestCaptureDiagnosticProfile(
			true,
			{
				CLINE_CAPTURE_PROVIDER_REQUEST: "summary",
				CLINE_CAPTURE_WIRE: "true",
				CLINE_CAPTURE_CLEANUP: "off",
			},
			tmpRoot,
		)
		// Resolver respects operator values; helper does not overwrite them.
		expect(result.captureMode).toBe("summary")
		expect(result.wireCapture).toBe(true)
		expect(result.cleanup).toBe("off")
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBe("summary")
		expect(process.env.CLINE_CAPTURE_WIRE).toBe("true")
		expect(process.env.CLINE_CAPTURE_CLEANUP).toBe("off")
		// CLINE_DATA_DIR IS still set (operator did not set it).
		expect(process.env.CLINE_DATA_DIR).toBe(tmpRoot)
	})

	it("activation is idempotent (flipped=false on second call when state already matches)", () => {
		const r1 = applyProviderRequestCaptureDiagnosticProfile(true, {}, tmpRoot)
		expect(r1.flipped).toBe(true)
		const r2 = applyProviderRequestCaptureDiagnosticProfile(true, {}, tmpRoot)
		expect(r2.flipped).toBe(false)
		expect(r2.captureMode).toBe("summary")
	})
})

// ============================================================================
// Activation ordering (ACT §27)
// ============================================================================

describe("AC1: activation order — myc seam armed BEFORE provider capture effective config BEFORE recorder runs", () => {
	it("drives the real activation helpers in the production-declared order", () => {
		const myc = applyMycPrimeLiveDiagDiagnosticProfile(true, {})
		expect(myc.enabled).toBe(true)
		expect(isMycPrimeLiveDiagEnabled()).toBe(true)

		const cap = applyProviderRequestCaptureDiagnosticProfile(true, {}, tmpRoot)
		expect(cap.captureMode).toBe("summary")
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBe("summary")

		startMycPrimeLiveDiag("hs-order")
		expect(getMycPrimeLiveDiag("hs-order")).toBeDefined()
	})
})

// ============================================================================
// Public conservation (ACT §28)
// ============================================================================

describe("AC2: public conservation — zero diagnostic state when public + no env", () => {
	it("public + env absent leaves the myc module seam OFF and the provider capture mode OFF", () => {
		applyMycPrimeLiveDiagDiagnosticProfile(false, {})
		applyProviderRequestCaptureDiagnosticProfile(false, {}, tmpRoot)
		expect(isMycPrimeLiveDiagEnabled()).toBe(false)
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBeUndefined()
		expect(process.env.CLINE_CAPTURE_WIRE).toBeUndefined()
		expect(process.env.CLINE_CAPTURE_CLEANUP).toBeUndefined()
		expect(process.env.CLINE_DATA_DIR).toBeUndefined()
		startMycPrimeLiveDiag("hs-pub")
		expect(getMycPrimeLiveDiag("hs-pub")).toBeUndefined()
	})
})

// ============================================================================
// Dogfood integration (ACT §29)
// ============================================================================

describe("AC3: dogfood integration — full set of effective values", () => {
	it("dogfood + env absent -> myc ON, capture summary, wire false, cleanup on, dataDir set", () => {
		const myc = applyMycPrimeLiveDiagDiagnosticProfile(true, {})
		const cap = applyProviderRequestCaptureDiagnosticProfile(true, {}, tmpRoot)
		expect(myc.enabled).toBe(true)
		expect(cap.captureMode).toBe("summary")
		expect(cap.wireCapture).toBe(false)
		expect(cap.cleanup).toBe("on")
		expect(cap.dataDir).toBe(tmpRoot)
	})
})

// ============================================================================
// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01)
// The EFFECTIVE PRECEDENCE MATRIX, driven through the REAL production
// resolution and activation paths.
//
// EVIDENCE CLASSIFICATION: SYNTHETIC_REAL. The witnesses drive the REAL
// `resolveEffectiveProviderRequestCapture` (the authoritative configuration
// boundary) and the REAL `applyProviderRequestCaptureDiagnosticProfile`
// (the production activation seam that publishes the resolved value to the
// capture writer's environment).
//
// The matrix:
//   dogfood  + no override        -> summary (profile default)
//   stable   + no override        -> off    (incumbent default, unchanged)
//   dogfood  + explicit "off"     -> off    (operator disable wins)
//   dogfood  + explicit "summary" -> summary (operator selection wins)
//   dogfood  + explicit "full"    -> full   (operator selection wins)
//   dogfood  + malformed          -> summary (incumbent validation: fall
//                                      through to the profile default)
// ============================================================================

describe("DPRC-01: the effective provider-request capture precedence matrix", () => {
	it("resolves the whole matrix through the REAL authoritative resolver", () => {
		// Dogfood selected, no explicit override -> summary capture.
		const dogfoodDefault = resolveEffectiveProviderRequestCapture({}, true, tmpRoot)
		expect(dogfoodDefault.captureMode).toBe("summary")
		expect(dogfoodDefault.source.captureMode).toBe("profile")

		// Normal (stable) profile, no explicit override -> incumbent
		// default unchanged: capture is OFF.
		const stableDefault = resolveEffectiveProviderRequestCapture({}, false, null)
		expect(stableDefault.captureMode).toBe("off")
		expect(stableDefault.source.captureMode).toBe("profile")

		// Explicit operator disable -> capture disabled.
		const disabled = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "off" }, true, tmpRoot)
		expect(disabled.captureMode).toBe("off")
		expect(disabled.source.captureMode).toBe("env")

		// Explicit operator summary selection -> summary capture.
		const summary = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "summary" }, true, tmpRoot)
		expect(summary.captureMode).toBe("summary")
		expect(summary.source.captureMode).toBe("env")

		// Explicit operator full selection -> full capture, in BOTH
		// profiles. Full capture is NEVER a profile default.
		const fullDogfood = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "full" }, true, tmpRoot)
		expect(fullDogfood.captureMode).toBe("full")
		expect(fullDogfood.source.captureMode).toBe("env")
		const fullStable = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "full" }, false, null)
		expect(fullStable.captureMode).toBe("full")
		expect(fullStable.source.captureMode).toBe("env")

		// Invalid override -> the INCUMBENT validation behaviour: fall
		// through to the profile default, never to a fail-open.
		const invalid = resolveEffectiveProviderRequestCapture({ CLINE_CAPTURE_PROVIDER_REQUEST: "banana" }, true, tmpRoot)
		expect(invalid.captureMode).toBe("summary")
		expect(invalid.source.captureMode).toBe("profile")
	})
})

describe("DPRC-01: the provider-request capture activation and disclosure", () => {
	it("publishes the resolved dogfood default to the capture writer's environment", () => {
		// The activation seam is the REAL production seam: it is what
		// apps/vscode/src/extension.ts calls before the first provider
		// request flows. The writer reads the SAME variable.
		const activated = applyProviderRequestCaptureDiagnosticProfile(true, {}, tmpRoot)
		expect(activated.captureMode).toBe("summary")
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBe("summary")
		// The capture root is the extension's own writable data root, and
		// it is NEVER inside the repository.
		expect(activated.dataDir).toBe(tmpRoot)
		expect(process.env.CLINE_DATA_DIR).toBe(tmpRoot)

		// The stable profile publishes NOTHING: the capture stays off.
		delete process.env.CLINE_CAPTURE_PROVIDER_REQUEST
		delete process.env.CLINE_DATA_DIR
		const stable = applyProviderRequestCaptureDiagnosticProfile(false, {}, tmpRoot)
		expect(stable.captureMode).toBe("off")
		expect(stable.dataDir).toBeNull()
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBeUndefined()
		expect(process.env.CLINE_DATA_DIR).toBeUndefined()
	})

	it("an explicit operator disable OVERRIDES the dogfood default", () => {
		// The operator sets the variable in the REAL environment, which is
		// where the incumbent bounded env adapter looks before it writes.
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "off"
		const activated = applyProviderRequestCaptureDiagnosticProfile(true, process.env, tmpRoot)
		expect(activated.captureMode).toBe("off")
		// The bounded env adapter does NOT write over a value the operator
		// set, and the capture is NOT armed.
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBe("off")
	})

	it("an explicit operator full selection REMAINS operator-controlled", () => {
		// The operator's explicit selection is preserved verbatim, and the
		// adapter never overwrites it.
		process.env.CLINE_CAPTURE_PROVIDER_REQUEST = "full"
		const activated = applyProviderRequestCaptureDiagnosticProfile(true, process.env, tmpRoot)
		expect(activated.captureMode).toBe("full")
		expect(process.env.CLINE_CAPTURE_PROVIDER_REQUEST).toBe("full")
	})

	// ACT-CLINEMM-DOGFOOD-PROVIDER-REQUEST-CAPTURE-01 (DPRC-01) — P1
	// CORRECTION: the effective DISCLOSURE must never CONTRADICT the
	// writer's ACTUAL mode.
	//
	// THE BOUNDARY
	// ----------
	// The activation seam publishes the effective capture mode into
	// `process.env.CLINE_CAPTURE_PROVIDER_REQUEST`, and the writer
	// (`sdk/packages/llms/src/providers/provider-request-capture.ts`)
	// reads that SAME variable — but with its OWN reader, which
	// recognises ONLY "summary" and "full". Every other value, an
	// explicit "off" and every MALFORMED token alike, resolves to
	// "off" AT THE WRITER.
	//
	// Before the correction, a MALFORMED operator value was left in
	// place by the env adapter (it refused to write over any value the
	// operator had set), so the writer read it as "off" while the
	// effective disclosure reported the resolved profile default
	// "summary". The disclosure contradicted the writer: the operator
	// was told "summary" while the writer captured nothing.
	//
	// THE REPAIR
	// ---------
	// A MALFORMED operator value is now NORMALISED to the RESOLVED mode
	// — the value the incumbent resolver already resolved it to — so
	// the writer observes exactly what the disclosure reports. A
	// WELL-FORMED operator value is still never overwritten.
	it("the effective disclosure never contradicts the writer's actual mode", () => {
		// The writer's OWN reader, reproduced from the writer's seam
		// (`provider-request-capture.ts#readCaptureMode`): it recognises
		// only "summary" and "full"; everything else is "off".
		const writerMode = (): "off" | "summary" | "full" => {
			const raw = process.env.CLINE_CAPTURE_PROVIDER_REQUEST?.trim().toLowerCase()
			if (raw === "summary" || raw === "full") {
				return raw
			}
			return "off"
		}

		// Each case holds the unrelated conditions fixed (dogfood
		// profile, same activation seam, same data root) and varies ONLY
		// the operator's override value.
		const cases: Array<{ raw: string; disclosed: "off" | "summary" | "full" }> = [
			// A MALFORMED value: the disclosed mode is the resolved
			// profile default, and the writer MUST observe it.
			{ raw: "banana", disclosed: "summary" },
			// A well-formed explicit disable: the operator's choice is
			// preserved and the writer observes it.
			{ raw: "off", disclosed: "off" },
			// A well-formed explicit selection: preserved verbatim.
			{ raw: "full", disclosed: "full" },
			{ raw: "summary", disclosed: "summary" },
		]

		for (const testCase of cases) {
			process.env.CLINE_CAPTURE_PROVIDER_REQUEST = testCase.raw
			const activated = applyProviderRequestCaptureDiagnosticProfile(true, process.env, tmpRoot)
			// The EFFECTIVE DISCLOSURE.
			expect(activated.captureMode, `disclosure for ${testCase.raw}`).toBe(testCase.disclosed)
			// The WRITER'S ACTUAL MODE.
			expect(writerMode(), `writer mode for ${testCase.raw}`).toBe(testCase.disclosed)
		}
	})
})

describe("DPRC-01: the centralized registry is the authority for the dogfood default", () => {
	it("reads the profile default from the registry and resolves the operator override there too", () => {
		// The registry is the single authority for the dogfood default.
		expect(resolveProviderRequestCaptureProfileMode({}, true)).toBe("summary")
		expect(resolveProviderRequestCaptureProfileMode({}, false)).toBe("off")

		// The registry entry itself carries the per-profile modes.
		const definition = getDogfoodFeatureDefinition(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)
		expect(definition).toBeDefined()
		expect(definition?.mode).toEqual({ stable: "off", dogfood: "summary" })
		expect(definition?.overrideEnvVar).toBe("CLINE_CAPTURE_PROVIDER_REQUEST")

		// The registry resolves the same states, with `enabled` DERIVED
		// from the mode.
		const dogfoodStates = resolveDogfoodFeatureStates({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		const dogfoodState = dogfoodStates.get(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)
		expect(dogfoodState?.mode).toBe("summary")
		expect(dogfoodState?.enabled).toBe(true)
		expect(dogfoodState?.source).toBe("PROFILE_DEFAULT")

		const stableStates = resolveDogfoodFeatureStates({ CLINEMM_RUNTIME_PROFILE: "public" } as NodeJS.ProcessEnv)
		const stableState = stableStates.get(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)
		expect(stableState?.mode).toBe("off")
		expect(stableState?.enabled).toBe(false)

		// The operator override wins over the profile default IN THE
		// REGISTRY TOO, with the mode's own vocabulary.
		const overridden = resolveDogfoodFeatureStates({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINE_CAPTURE_PROVIDER_REQUEST: "off",
		} as NodeJS.ProcessEnv)
		expect(overridden.get(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)?.mode).toBe("off")
		expect(overridden.get(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)?.enabled).toBe(false)

		const overriddenFull = resolveDogfoodFeatureStates({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINE_CAPTURE_PROVIDER_REQUEST: "full",
		} as NodeJS.ProcessEnv)
		expect(overriddenFull.get(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)?.mode).toBe("full")

		// A MALFORMED override falls through to the profile default and the
		// reason is REPORTED — it never fails open.
		const malformed = resolveDogfoodFeatureStates({
			CLINEMM_RUNTIME_PROFILE: "dogfood",
			CLINE_CAPTURE_PROVIDER_REQUEST: "banana",
		} as NodeJS.ProcessEnv)
		expect(malformed.get(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)?.mode).toBe("summary")
		expect(malformed.get(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)?.source).toBe("PROFILE_DEFAULT")
		expect(malformed.get(PROVIDER_REQUEST_CAPTURE_FEATURE_ID)?.malformedOverrideReason).toBeTruthy()
	})

	it("the existing capture DISCLOSURE reflects the effective activation state", () => {
		// The consolidated incident export discloses the resolved feature
		// configuration. The capture's effective MODE must appear there.
		applyDogfoodFeatureActivationProfile({ CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv)
		const inventory = collectEvidenceInventory({
			taskId: "task-dprc01",
			sessionId: "session-dprc01",
		})
		const configEntry = inventory.entries.find((e) => e.sourceId === DOGFOOD_FEATURE_CONFIGURATION_SOURCE_ID)
		expect(configEntry).toBeDefined()
		const record = configEntry?.records?.[0] as Record<string, unknown> | undefined
		expect(record?.activeProfile).toBe("dogfood")
		const features = record?.features as Array<Record<string, unknown>> | undefined
		const capture = features?.find((f) => f.id === PROVIDER_REQUEST_CAPTURE_FEATURE_ID)
		expect(capture).toBeDefined()
		expect(capture?.enabled).toBe(true)
		expect(capture?.mode).toBe("summary")
		expect(capture?.source).toBe("PROFILE_DEFAULT")
		// The override variable NAME is disclosed; its VALUE never is.
		expect(capture?.overrideEnvVar).toBe("CLINE_CAPTURE_PROVIDER_REQUEST")
		resetDogfoodFeatureActivationProfile()
	})
})

describe("imports sanity", () => {
	it("setMycPrimeLiveDiagEnabled is exported from myc-prime-live-diag and armable directly", () => {
		setMycPrimeLiveDiagEnabled(true)
		expect(isMycPrimeLiveDiagEnabled()).toBe(true)
		setMycPrimeLiveDiagEnabled(false)
		expect(isMycPrimeLiveDiagEnabled()).toBe(false)
	})
})
