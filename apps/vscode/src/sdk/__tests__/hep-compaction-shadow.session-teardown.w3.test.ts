/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01-CORRECTION-01 (W3) — the SESSION
 * TEARDOWN OWNERSHIP verification.
 *
 * The compaction shadow is installed per session, inside the session-start
 * closure. The predecessor kept the installation in a local variable, so
 * NOTHING released it: the evaluator children it owns outlived the session
 * that created them.
 *
 * This test drives the REAL `VscodeSessionHost.prototype.dispose` — the
 * actual teardown path — and proves that it releases the shadow it owns and
 * AWAITS the release, so the teardown does not report itself complete while
 * the evaluator children are still running.
 *
 * The host instance is assembled through its prototype rather than through
 * its private constructor: the teardown path under test is the real
 * production method, not a re-implementation of it.
 */
import { describe, expect, it } from "vitest"
import { VscodeSessionHost } from "../vscode-session-host"

type ShadowInstallation = { dispose: () => Promise<void> }

/** Assemble a host that exposes ONLY what the teardown path touches. */
const makeHost = (shadowInstallation: { current?: ShadowInstallation }) => {
	const host = Object.create(VscodeSessionHost.prototype) as Record<string, unknown>
	host.commandJobManager = { dispose: async () => {} }
	host.gitTelemetry = { dispose: () => {} }
	host.inner = { dispose: async () => {} }
	host.shadowInstallation = shadowInstallation
	return host as unknown as VscodeSessionHost
}

describe("HEP compaction shadow — session teardown ownership (W3)", () => {
	it("the teardown path RELEASES the owned shadow and AWAITS the release", async () => {
		let releaseFinished = false
		let finishRelease: () => void = () => {}
		const releaseGate = new Promise<void>((resolve) => {
			finishRelease = resolve
		})
		const installation: ShadowInstallation = {
			dispose: async () => {
				await releaseGate
				releaseFinished = true
			},
		}
		const holder: { current?: ShadowInstallation } = { current: installation }
		const host = makeHost(holder)

		const disposing = host.dispose("session_teardown_ownership_witness")

		// The teardown must NOT report completion while the release is still
		// outstanding: the evaluator children are still running.
		let settled = false
		void disposing.then(() => {
			settled = true
		})
		await new Promise((resolve) => setTimeout(resolve, 10))
		expect(releaseFinished).toBe(false)
		expect(settled).toBe(false)

		// Once the release completes, the teardown completes with it.
		finishRelease()
		await disposing
		expect(releaseFinished).toBe(true)
		expect(settled).toBe(true)

		// The host no longer claims ownership of the released installation.
		expect(holder.current).toBeUndefined()
	})

	it("a teardown with NO shadow installed is unaffected", async () => {
		const holder: { current?: ShadowInstallation } = {}
		const host = makeHost(holder)
		await expect(host.dispose("session_teardown_ownership_witness")).resolves.toBeUndefined()
		expect(holder.current).toBeUndefined()
	})
})
