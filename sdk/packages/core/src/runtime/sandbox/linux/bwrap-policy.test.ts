/**
 * Linux Bubblewrap policy projection — unit witnesses.
 *
 * ACT-CLINEMM-AA-04-03-LINUX-BUBBLEWRAP-CONTAINMENT-BACKEND-01.
 *
 * These tests pin the PURE projection: from an already-authorized
 * `CommandCapability` (canonicalized inputs) to a Bubblewrap argv.
 * They assert that (a) each capability field maps to exactly one
 * attributable mount/flag, (b) nothing is widened, and (c) the
 * unsupported-requirement refusal is not silently approximated.
 */

import { describe, expect, it } from "vitest";
import { buildBubblewrapPolicyArgs, type BubblewrapPolicyInput } from "./bwrap-policy";

function input(overrides: Partial<BubblewrapPolicyInput> = {}): BubblewrapPolicyInput {
	return {
		writableRoots: [],
		readonlyRoots: [],
		denyReadDirectories: [],
		denyReadFiles: [],
		cwd: "/workspace",
		network: "deny",
		environmentMode: "sanitized",
		environmentEntries: [],
		...overrides,
	};
}

/** Index of the first exact occurrence of `token` in `args`. */
function indexOfToken(args: readonly string[], token: string): number {
	return args.indexOf(token);
}

describe("buildBubblewrapPolicyArgs — trusted projection", () => {
	it("emits the broad read-only root bind FIRST (later mounts win)", () => {
		const { args } = buildBubblewrapPolicyArgs(input());
		expect(args[0]).toBe("--ro-bind");
		expect(args[1]).toBe("/");
		expect(args[2]).toBe("/");
	});

	it("maps writableRoots to read-write binds and readonlyRoots to read-only binds", () => {
		const { args } = buildBubblewrapPolicyArgs(
			input({ writableRoots: ["/ws"], readonlyRoots: ["/ro"] }),
		);
		// --bind /ws /ws
		const wi = indexOfToken(args, "--bind");
		expect(wi).toBeGreaterThan(-1);
		expect(args[wi + 1]).toBe("/ws");
		expect(args[wi + 2]).toBe("/ws");

		// --ro-bind /ro /ro (a later --ro-bind, not the root one)
		const roIndexes = args.reduce<number[]>(
			(i, a, idx) => (a === "--ro-bind" ? [...i, idx] : i),
			[],
		);
		const roForRoot = roIndexes.find((i) => args[i + 1] === "/ro" && args[i + 2] === "/ro");
		expect(roForRoot).toBeDefined();
	});

	it("network deny unshares the network namespace; allow does not", () => {
		const deny = buildBubblewrapPolicyArgs(input({ network: "deny" }));
		expect(deny.unsharedNetwork).toBe(true);
		expect(deny.args).toContain("--unshare-net");

		const allow = buildBubblewrapPolicyArgs(input({ network: "allow" }));
		expect(allow.unsharedNetwork).toBe(false);
		expect(allow.args).not.toContain("--unshare-net");
	});

	it("always unshares user/pid/ipc/uts and drops capabilities", () => {
		const { args } = buildBubblewrapPolicyArgs(input());
		for (const flag of ["--unshare-user", "--unshare-pid", "--unshare-ipc", "--unshare-uts"]) {
			expect(args).toContain(flag);
		}
		expect(args).toContain("--die-with-parent");
		expect(args).toContain("--new-session");
		const capDropIndex = indexOfToken(args, "--cap-drop");
		expect(capDropIndex).toBeGreaterThan(-1);
		expect(args[capDropIndex + 1]).toBe("ALL");
	});

	it("masks deny-read directories with tmpfs AFTER the root bind", () => {
		const { args } = buildBubblewrapPolicyArgs(
			input({ denyReadDirectories: ["/home/u/.gnupg/private-keys-v1.d"] }),
		);
		const tmpfsIndex = indexOfToken(args, "--tmpfs");
		expect(tmpfsIndex).toBeGreaterThan(0);
		expect(args[tmpfsIndex + 1]).toBe("/home/u/.gnupg/private-keys-v1.d");
		// The mask must come after the broad root bind.
		expect(tmpfsIndex).toBeGreaterThan(2);
	});

	it("masks deny-read files by binding an empty read-only mask source over them", () => {
		const { args } = buildBubblewrapPolicyArgs(
			input({
				denyReadFiles: ["/home/u/.ssh/id_ed25519"],
				denyReadFileMaskSource: "/tmp/mask/mask-abc",
			}),
		);
		const maskIndex = args.findIndex((a, i) => a === "--ro-bind" && args[i + 1] === "/tmp/mask/mask-abc");
		expect(maskIndex).toBeGreaterThan(-1);
		expect(args[maskIndex + 2]).toBe("/home/u/.ssh/id_ed25519");
	});

	it("REFUSES to project deny-read files without a mask source (fail closed)", () => {
		expect(() =>
			buildBubblewrapPolicyArgs(input({ denyReadFiles: ["/home/u/.ssh/id_ed25519"] })),
		).toThrow(/denyReadFileMaskSource/);
	});

	it("sanitized env emits --clearenv plus one --setenv per materialized entry", () => {
		const { args } = buildBubblewrapPolicyArgs(
			input({
				environmentMode: "sanitized",
				environmentEntries: [
					["PATH", "/usr/bin:/bin"],
					["TERM", "dumb"],
				],
			}),
		);
		expect(args).toContain("--clearenv");
		const pathIndex = args.findIndex((a, i) => a === "--setenv" && args[i + 1] === "PATH");
		expect(pathIndex).toBeGreaterThan(-1);
		expect(args[pathIndex + 2]).toBe("/usr/bin:/bin");
		const termIndex = args.findIndex((a, i) => a === "--setenv" && args[i + 1] === "TERM");
		expect(args[termIndex + 2]).toBe("dumb");
	});

	it("inherit env emits NO --clearenv and NO --setenv (overlay semantics preserved)", () => {
		const { args } = buildBubblewrapPolicyArgs(
			input({
				environmentMode: "inherit",
				environmentEntries: [["PATH", "/usr/bin:/bin"]],
			}),
		);
		expect(args).not.toContain("--clearenv");
		expect(args).not.toContain("--setenv");
	});

	it("sets the working directory via --chdir and a temp root via --bind", () => {
		const { args } = buildBubblewrapPolicyArgs(
			input({ cwd: "/ws", tempRoot: "/tmp/clinemm-sandbox-temp-x" }),
		);
		const chdir = indexOfToken(args, "--chdir");
		expect(args[chdir + 1]).toBe("/ws");
		const tempBind = args.findIndex(
			(a, i) => a === "--bind" && args[i + 1] === "/tmp/clinemm-sandbox-temp-x",
		);
		expect(tempBind).toBeGreaterThan(-1);
	});

	it("is deterministic: the same input yields byte-identical argv", () => {
		const i = input({
			writableRoots: ["/ws"],
			readonlyRoots: ["/ro"],
			network: "deny",
			environmentEntries: [["PATH", "/usr/bin:/bin"]],
		});
		expect(buildBubblewrapPolicyArgs(i).args).toEqual(buildBubblewrapPolicyArgs(i).args);
	});
});
