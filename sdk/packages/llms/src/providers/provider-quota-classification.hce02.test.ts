/**
 * ACT-CLINEMM-HARNESS-CONVERGENCE-EFFICIENCY-02 (HCE-02) — quota classification.
 *
 * The classifier must distinguish a provider-DECLARED allowance exhaustion
 * (account/credit/plan/quota) from a temporary rate limit, from STRUCTURED
 * facts, never treating a bare HTTP 429 or generic "rate limit" as exhaustion.
 */
import { describe, expect, it } from "vitest";
import { isProviderQuotaExhaustion } from "./error-classification";

describe("HCE-02 isProviderQuotaExhaustion", () => {
	it("treats HTTP 402 (payment required) as provider-declared exhaustion", () => {
		expect(isProviderQuotaExhaustion({ status: 402 })).toBe(true);
	});

	it("recognises structured exhaustion codes", () => {
		expect(isProviderQuotaExhaustion({ code: "insufficient_quota" })).toBe(true);
		expect(
			isProviderQuotaExhaustion({ code: "billing_hard_limit_reached" }),
		).toBe(true);
	});

	it("recognises explicit exhaustion phrasing, even in a flattened string", () => {
		expect(
			isProviderQuotaExhaustion(
				"You exceeded your current quota, please check your plan and billing",
			),
		).toBe(true);
		expect(isProviderQuotaExhaustion("insufficient_quota")).toBe(true);
	});

	it("does NOT classify a bare 429 rate limit as exhaustion", () => {
		expect(isProviderQuotaExhaustion({ status: 429 })).toBe(false);
		expect(
			isProviderQuotaExhaustion("429 rate limit exceeded, please retry later"),
		).toBe(false);
	});

	it("does NOT classify a TEMPORARY request quota as account exhaustion", () => {
		// A per-request / per-minute quota is temporary and retryable, even when
		// the provider words it with "quota exceeded".
		expect(
			isProviderQuotaExhaustion({
				status: 429,
				code: "rate_limit_exceeded",
				message: "temporary request quota exceeded for this minute",
			}),
		).toBe(false);
		expect(
			isProviderQuotaExhaustion(
				"request quota exceeded for this minute; please retry later",
			),
		).toBe(false);
	});

	it("structured exhaustion still wins when it is explicit", () => {
		// A structured code (or HTTP 402) is authoritative over any HTTP status.
		expect(
			isProviderQuotaExhaustion({ status: 429, code: "insufficient_quota" }),
		).toBe(true);
	});

	it("does NOT classify a generic transient error as exhaustion", () => {
		expect(isProviderQuotaExhaustion("Provider returned error")).toBe(false);
		expect(isProviderQuotaExhaustion({ status: 503 })).toBe(false);
	});
});
