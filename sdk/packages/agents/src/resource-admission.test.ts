/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02) — envelope witnesses.
 * Deterministic, no provider inference.
 */
import { describe, expect, it } from "vitest";
import {
	ResourceAdmissionEnvelope,
	ResourceLimitConfigError,
} from "./resource-admission";

describe("HCE-02 resource envelope — logical admission", () => {
	it("disables the dimension when the limit is absent (DEFAULT OFF)", () => {
		const env = new ResourceAdmissionEnvelope();
		for (let i = 0; i < 100; i += 1) {
			expect(env.admitLogicalRequest().ok).toBe(true);
		}
		expect(env.snapshot().logicalRequests).toBe(100);
	});

	it("denies every logical admission when the limit is 0", () => {
		const env = new ResourceAdmissionEnvelope({ maxLogicalRequests: 0 });
		const decision = env.admitLogicalRequest();
		expect(decision).toEqual({
			ok: false,
			reason: "LOGICAL_REQUEST_LIMIT_EXHAUSTED",
		});
		expect(env.snapshot().logicalRequests).toBe(0);
	});

	it("admits exactly N then denies N+1", () => {
		const env = new ResourceAdmissionEnvelope({ maxLogicalRequests: 2 });
		expect(env.admitLogicalRequest().ok).toBe(true);
		expect(env.admitLogicalRequest().ok).toBe(true);
		expect(env.admitLogicalRequest()).toEqual({
			ok: false,
			reason: "LOGICAL_REQUEST_LIMIT_EXHAUSTED",
		});
		expect(env.snapshot().logicalRequests).toBe(2);
		expect(env.snapshot().denialCount).toBe(1);
	});

	it("does not refund a charged operation", () => {
		const env = new ResourceAdmissionEnvelope({ maxLogicalRequests: 1 });
		expect(env.admitLogicalRequest().ok).toBe(true);
		// Simulate a failed/cancelled admitted operation: the charge stands.
		expect(env.snapshot().logicalRequests).toBe(1);
		expect(env.admitLogicalRequest().ok).toBe(false);
	});
});

describe("HCE-02 resource envelope — physical attempts", () => {
	it("bounds provider dispatch attempts", () => {
		const env = new ResourceAdmissionEnvelope({ maxPhysicalAttempts: 1 });
		expect(env.admitPhysicalAttempt().ok).toBe(true);
		expect(env.admitPhysicalAttempt()).toEqual({
			ok: false,
			reason: "PHYSICAL_ATTEMPT_LIMIT_EXHAUSTED",
		});
	});
});

describe("HCE-02 resource envelope — elapsed deadline", () => {
	it("denies new admission once the monotonic deadline is reached", () => {
		let now = 0;
		const env = new ResourceAdmissionEnvelope({
			maxElapsedMs: 1_000,
			clock: () => now,
		});
		// Not yet reached.
		expect(env.admitLogicalRequest().ok).toBe(true);
		// Deadline reached exactly at the boundary.
		now = 1_000;
		expect(env.admitLogicalRequest()).toEqual({
			ok: false,
			reason: "TASK_DEADLINE_EXHAUSTED",
		});
		expect(env.admitPhysicalAttempt()).toEqual({
			ok: false,
			reason: "TASK_DEADLINE_EXHAUSTED",
		});
	});
});

describe("HCE-02 resource envelope — provider quota exhaustion", () => {
	it("blocks both logical and physical admission until reauthorized", () => {
		const env = new ResourceAdmissionEnvelope({ maxLogicalRequests: 10 });
		env.markProviderQuotaExhausted("insufficient_quota");
		expect(env.admitLogicalRequest()).toEqual({
			ok: false,
			reason: "PROVIDER_QUOTA_EXHAUSTED",
		});
		expect(env.admitPhysicalAttempt()).toEqual({
			ok: false,
			reason: "PROVIDER_QUOTA_EXHAUSTED",
		});
		expect(env.providerQuotaReason).toBe("insufficient_quota");
		expect(env.exhausted).toBe(true);
	});
});

describe("HCE-02 resource envelope — configuration rejection", () => {
	it("rejects negative or non-integer limits explicitly", () => {
		expect(() => new ResourceAdmissionEnvelope({ maxLogicalRequests: -1 })).toThrow(
			ResourceLimitConfigError,
		);
		expect(() => new ResourceAdmissionEnvelope({ maxPhysicalAttempts: 1.5 })).toThrow(
			ResourceLimitConfigError,
		);
		expect(() => new ResourceAdmissionEnvelope({ maxElapsedMs: -2 })).toThrow(
			ResourceLimitConfigError,
		);
	});
});
