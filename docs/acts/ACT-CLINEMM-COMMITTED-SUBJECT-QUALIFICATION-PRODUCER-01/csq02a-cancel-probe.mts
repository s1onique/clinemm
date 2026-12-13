/**
 * CSQ-02A probe: how does the incumbent manager classify a cancel of a
 * `bun test` invocation that is sleeping inside a test?
 *
 * Run with: bun docs/acts/ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-PRODUCER-01/csq02a-cancel-probe.mts
 */
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { CommandJobManager } from "../../../apps/vscode/src/sdk/command-job-manager"

process.env.CLINEMM_EXPERIMENTAL_SANDBOX = "off"

const root = fs.mkdtempSync(path.join(os.tmpdir(), "csq02a-probe-"))
fs.mkdirSync(path.join(root, "test"), { recursive: true })
fs.writeFileSync(
	path.join(root, "test", "slow.test.ts"),
	'import { expect, test } from "bun:test"\n\ntest("sleeps", async () => {\n\tawait Bun.sleep(6000)\n\texpect(1).toBe(1)\n})\n',
)

const manager = new CommandJobManager({ maxExecutionDeadlineMs: 60_000, maxWaitBudgetMs: 60_000 })
const started = await manager.start(
	{
		command: { command: process.execPath, args: ["test", "test/slow.test.ts"] },
		cwd: root,
		// A SHORT wait budget returns control while the job is still RUNNING, which is
		// exactly the state a cancellation must observe.
		waitBudgetMs: 400,
		executionDeadlineMs: 60_000,
	},
	{ sessionId: "csq02a-probe" } as never,
)
process.stdout.write(`job=${started.jobId} initialState=${started.state} exitCode=${started.exitCode}\n`)

const cancelResult = await manager.cancel({ jobId: started.jobId })
process.stdout.write(`cancelResult=${JSON.stringify(cancelResult)}\n`)
const immediatelyAfterCancel = await manager.status({ jobId: started.jobId, waitMs: 0 })
process.stdout.write(
	`afterCancel=${JSON.stringify(immediatelyAfterCancel.ok ? { state: immediatelyAfterCancel.snapshot.state } : immediatelyAfterCancel)}\n`,
)
const status = await manager.status({ jobId: started.jobId, waitMs: 60_000 })
process.stdout.write(
	`final=${JSON.stringify(
		status.ok
			? {
					state: status.snapshot.state,
					exitCode: status.snapshot.exitCode,
					signal: status.snapshot.signal,
					containmentFailed: status.snapshot.containmentFailed,
				}
			: status,
	)}\n`,
)
process.stdout.write(`finalStdout=${JSON.stringify(status.ok ? status.snapshot.stdout.slice(-600) : "")}\n`)
process.stdout.write(`finalStderr=${JSON.stringify(status.ok ? status.snapshot.stderr.slice(-600) : "")}\n`)
manager.dispose?.()
fs.rmSync(root, { recursive: true, force: true })
