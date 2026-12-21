#!/usr/bin/env bun
/**
 * ACT-CLINEMM-OPD-01-C3-C4 — W1 selected-route receipt control (positive +
 * negative) for the ACT-owned compiled-@cline/core route.
 *
 * It does NOT modify any artifact. It re-verifies the captured freshness
 * receipt against the live checkout (positive), and it proves the SAME
 * re-verification REFUSES a receipt whose recorded @cline/core artifact
 * identity no longer matches (negative). It also proves the DEFAULT
 * gate-owned route profile refuses the widened 4-specifier coverage (so the
 * ACT route is an explicit, separate, CLI-supported route and the default
 * profile's 24-test contract is unchanged).
 *
 * Run: bun tools/formal-verification/verification/opd01c3c4.route-control.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	SUPPORTED_ROUTE_PROFILE,
	prepareFreshSdkArtifacts,
	reverifyReceipt,
	type FreshnessReceipt,
} from "../../../factory/scripts/sdk-artifact-freshness";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../..");
const RECEIPT_PATH =
	process.env.OPD01C3C4_RECEIPT ??
	join(
		REPO,
		"docs/acts/ACT-CLINEMM-OPD-01-C3-C4-TERMINAL-INGRESS-AND-OWNER-AUTHORITY-QUALIFICATION-01/evidence/w1-freshness-receipt.json",
	);

interface Check {
	readonly name: string;
	readonly pass: boolean;
	readonly observed: string;
}
const checks: Check[] = [];

if (!existsSync(RECEIPT_PATH)) {
	console.error(`receipt not found: ${RECEIPT_PATH}`);
	process.exit(2);
}
const raw = JSON.parse(readFileSync(RECEIPT_PATH, "utf8")) as { outcome: string; ok: boolean; receipt: FreshnessReceipt };
const receipt = raw.receipt;

// POSITIVE: the fresh receipt still holds against the live state.
const positive = await reverifyReceipt(receipt, REPO);
checks.push({
	name: "positive: fresh receipt re-verifies against live state",
	pass: positive === null,
	observed: String(positive),
});
checks.push({
	name: "receipt outcome is FRESH_AFTER_REBUILD ok=true and includes compiled @cline/core",
	pass:
		raw.ok === true &&
		raw.outcome === "FRESH_AFTER_REBUILD" &&
		receipt.artifacts.some((a) => a.specifier === "@cline/core" && a.kind === "compiled-dist"),
	observed: `${raw.outcome} ok=${raw.ok} specs=${receipt.artifacts.map((a) => a.specifier).join(",")}`,
});

// NEGATIVE 1: modified @cline/core artifact content identity is refused.
const mutatedSha: FreshnessReceipt = {
	...receipt,
	artifacts: receipt.artifacts.map((a) =>
		a.specifier === "@cline/core" ? { ...a, fileSha256: "0".repeat(64) } : a,
	),
};
const negSha = await reverifyReceipt(mutatedSha, REPO);
checks.push({
	name: "negative: modified @cline/core artifact content identity is refused",
	pass: negSha !== null && /artifact content changed for @cline\/core/.test(negSha),
	observed: String(negSha),
});

// NEGATIVE 2: a divergent @cline/core realpath is refused.
const mutatedPath: FreshnessReceipt = {
	...receipt,
	artifacts: receipt.artifacts.map((a) =>
		a.specifier === "@cline/core"
			? { ...a, realPath: join(REPO, "apps/vscode/src/test/cline-core-vitest-stub.ts") }
			: a,
	),
};
const negPath = await reverifyReceipt(mutatedPath, REPO);
checks.push({
	name: "negative: divergent @cline/core realpath (source stub) is refused",
	pass: negPath !== null && /artifact realpath changed for @cline\/core/.test(negPath),
	observed: String(negPath),
});

// NEGATIVE 3: the DEFAULT gate-owned profile refuses the widened coverage.
const profileRefusal = await prepareFreshSdkArtifacts({
	repoRoot: REPO,
	configPath: join(REPO, "apps/vscode/vitest.config.opd01c3c4.ts"),
	baseDir: join(REPO, "apps/vscode"),
	specifiers: [...SUPPORTED_ROUTE_PROFILE.requiredSpecifiers, "@cline/core"],
	routeProfile: SUPPORTED_ROUTE_PROFILE,
	rebuild: false,
});
checks.push({
	name: "default gate-owned profile refuses the widened ACT route (separate explicit route)",
	pass: profileRefusal.outcome === "UNSUPPORTED_ROUTE" && profileRefusal.ok === false,
	observed: `${profileRefusal.outcome} ok=${profileRefusal.ok}`,
});

for (const c of checks) {
	console.log(`${c.pass ? "PASS" : "FAIL"} ${c.name} — ${c.observed}`);
}
const allPass = checks.every((c) => c.pass);
console.log(`W1_ROUTE_CONTROL: ${allPass ? "PASS" : "FAIL"} (${checks.filter((c) => c.pass).length}/${checks.length})`);
process.exit(allPass ? 0 : 1);
