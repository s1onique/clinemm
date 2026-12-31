/**
 * ACT-CLINEMM-IEBC-01-C6 — W1/Q04 PROCESS-B RESTART WITNESS RUNNER.
 *
 * This file is launched by the C6 Q witness as a SEPARATELY EXECUTED OS
 * PROCESS through the INCUMBENT vitest configuration, so process B resolves
 * production modules exactly as the canonical suite does (no new runtime
 * target, no dedicated testbed, no duplicated module alias table).
 *
 * It is INERT unless the C6 harness supplies the durable store directory, so an
 * ordinary full-suite run merely skips it.
 */

import { writeFile } from "node:fs/promises"
import { describe, expect, it } from "vitest"
import { observeFromProcessB } from "./iebc01-c6-process-b.fixture"

const storeDir = process.env.C6_STORE_DIR
const arrivingSpec = process.env.C6_ARRIVING_SPEC
const resultPath = process.env.C6_RESULT_PATH
const policyMib = process.env.C6_PROCESS_B_POLICY_MIB ?? "8"

describe.skipIf(!storeDir || !arrivingSpec || !resultPath)(
	"IEBC-01-C6 process B — durable store witness in a separately launched process",
	() => {
		it("persists, independently measures and restores in ITS OWN process", async () => {
			const observation = await observeFromProcessB(storeDir as string, arrivingSpec as string, policyMib)
			await writeFile(resultPath as string, JSON.stringify(observation), "utf8")
			expect(observation.persistSucceeded).toBe(true)
		})
	},
)
