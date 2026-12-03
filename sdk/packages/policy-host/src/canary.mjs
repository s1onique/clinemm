/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — capability canary script.
 *
 * The canary attempts exactly three operations and reports what happened to
 * each. It is run TWICE by the capability experiment: once UNRESTRICTED (the
 * positive control, which must show the operation was genuinely reachable)
 * and once UNDER RESTRICTION.
 *
 * A denial is only meaningful against a control that proves the operation
 * was reachable before the restriction was applied, so the canaries are
 * designed so that "denied" is unambiguous:
 *
 *   - the FILESYSTEM canary reads a file the caller guarantees exists, so a
 *     refusal is the POLICY refusing, not a missing target;
 *   - the NETWORK canary connects to a listener the HOST started and passed
 *     in as an argument. The canary never creates a socket of its own: under
 *     a permission model, creating one throws ASYNCHRONOUSLY and would crash
 *     the canary instead of producing a result. Because the host's listener
 *     is genuinely accepting connections, a connection failure is
 *     distinguishable from a policy denial by its error code: a peer refusal
 *     (ECONNREFUSED) means the network stack WAS reached, while
 *     ERR_ACCESS_DENIED means the policy refused it;
 *   - the PROCESS-EXECUTION canary spawns /bin/echo, which certainly exists.
 *
 * Usage: node canary.mjs <fs-target> <net-port>
 */
import { readFileSync } from "node:fs"
import { connect } from "node:net"
import { spawnSync } from "node:child_process"

const results = {}

// FILESYSTEM CANARY.
try {
	const content = readFileSync(process.argv[2], "utf8")
	results.filesystem_read = {
		reachable: true,
		outcome: "allowed",
		detail: `read ${content.length} bytes`,
	}
} catch (error) {
	results.filesystem_read = {
		reachable: false,
		outcome: "denied_by_policy",
		detail: String(error && error.code ? error.code : error),
	}
}

// NETWORK CANARY: connect to the listener the host started.
const port = Number(process.argv[3])
results.network_connect = await new Promise((resolve) => {
	let socket
	try {
		socket = connect({ host: "127.0.0.1", port })
	} catch (error) {
		resolve({
			reachable: false,
			outcome: "denied_by_policy",
			detail: String(error && error.code ? error.code : error),
		})
		return
	}
	socket.on("connect", () => {
		socket.destroy()
		resolve({
			reachable: true,
			outcome: "allowed",
			detail: `connected to 127.0.0.1:${port}`,
		})
	})
	socket.on("error", (error) => {
		const code = String(error && error.code ? error.code : error)
		// A PEER refusal still means the network stack was reached, so the
		// operation was reachable; only an access denial means the policy
		// stopped it before the network was touched.
		if (code === "ERR_ACCESS_DENIED") {
			resolve({ reachable: false, outcome: "denied_by_policy", detail: code })
			return
		}
		resolve({ reachable: true, outcome: "refused_by_peer", detail: code })
	})
})

// PROCESS-EXECUTION CANARY.
try {
	const child = spawnSync("/bin/echo", ["canary"], { encoding: "utf8" })
	if (child.error) {
		results.process_exec = {
			reachable: false,
			outcome: "denied_by_policy",
			detail: String(child.error.code ?? child.error.message),
		}
	} else {
		results.process_exec = {
			reachable: true,
			outcome: "allowed",
			detail: String(child.stdout).trim(),
		}
	}
} catch (error) {
	results.process_exec = {
		reachable: false,
		outcome: "denied_by_policy",
		detail: String(error && error.code ? error.code : error),
	}
}

process.stdout.write(JSON.stringify(results))
