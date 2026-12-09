import { createHash } from "node:crypto";
/**
 * ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (R1)
 *
 * Host-side classification of a `run_commands` call into INSPECTION versus
 * EXECUTION, for the runtime's execution-stagnation recovery.
 *
 * WHY THIS LIVES IN THE HOST
 * --------------------------
 * The runtime CANNOT make this judgement: a `run_commands` input carries
 * arbitrary shell text, and reading that text to decide "did this make
 * progress?" is exactly the provider-specific string matching this
 * repository forbids. The HOST owns the command-policy layer
 * (`command-guard.ts`), the tool-mechanism classifier
 * (`tool-mechanism-classifier.ts`) and the per-command approval plan, so
 * the HOST is the layer that legitimately knows whether a command was a
 * read-only inspection or a real execution.
 *
 * The runtime therefore accepts this classification through the
 * `ExecutionStagnationPolicy.classifyToolCall` hook and never guesses.
 *
 * WHAT THIS MODULE DOES
 * ---------------------
 * A small, explicit, centralized normalizer:
 *
 *   - a command whose PROGRAM is a known INSPECTION program (git log, git
 *     show, git status, git diff, grep, rg, ls, cat, sed -n, head, tail,
 *     find without -delete, wc, which, echo, pwd, tree, ...) is an
 *     INSPECTION;
 *   - a command that is a MUTATION (writes a file, installs, commits,
 *     stages, ...) is an EXECUTION of the deliverable — it changed
 *     something;
 *   - anything else — a test run, a build, a probe, an unknown program —
 *     is an EXECUTION, because running it produced EXECUTABLE EVIDENCE.
 *
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01
 * -------------------------------------------------------
 * The original decision shape was:
 *
 *     return isInspectionCommandInput(input) ? "inspected" : "executed";
 *
 * That shape has NO distinction between recognised execution, unrecognised
 * inspection, shell environment setup and unknown command semantics: anything
 * the classifier fails to positively recognise as an inspection becomes
 * EXECUTION. The independent review reproduced SEVEN counterexamples against
 * the production classifier — the SSH defect is only ONE manifestation of
 * that general optimism.
 *
 * The correction introduces a THREE-WAY command classification:
 *
 *   - `inspection` — positively recognised read-only work;
 *   - `execution`   — positively recognised work that ran something;
 *   - `unknown`     — the classifier cannot establish the semantics.
 *
 * and it recognises the SETUP and TRANSPORT shapes that used to hide an
 * inspection behind an unrecognised first token:
 *
 *   - ordinary shell assignment / export segments (`L=/tmp`, `export X=1`)
 *     are SETUP, not work;
 *   - environment assignments PRECEDING a command do not change that
 *     command's classification;
 *   - common environment inspection commands (`uname`, `env`, `id`, ...)
 *     are inspections;
 *   - `ssh` is a TRANSPORT WRAPPER: the remote payload is classified, not
 *     the local first token. OpenSSH explicitly separates the destination
 *     from the command and arguments sent for remote execution, so the
 *     remote command is the command that determines what actually ran.
 *
 * The classification of an UNKNOWN command remains CONSERVATIVE with
 * respect to declaring a stall: an unknown command is reported as an
 * execution, because the runtime must not declare a stall on the basis of a
 * command whose semantics were never established. What changed is that the
 * classifier no longer CONFLATES an unrecognised inspection with an
 * established execution, and it no longer lets setup/transport shapes mask a
 * positively recognisable inspection.
 *
 * THIS IS A RECOVERY HEURISTIC, NOT A SECURITY BOUNDARY. The command
 * authorization and sandbox policy are unchanged by this module.
 */
import type {
	ExecutionRoundProductivity,
	ExecutionStagnationPolicy,
} from "@cline/shared";
import { findFileEditingCommand } from "./command-guard";

/**
 * The program names (the FIRST token of a command) that are recognised as
 * pure INSPECTION.
 *
 * These are programs whose entire purpose is to READ state: they do not
 * build, test, install, or produce a deliverable. The list is explicit and
 * closed — an unrecognised program is never treated as inspection.
 */
const INSPECTION_PROGRAMS: ReadonlySet<string> = new Set([
	"cat",
	"echo",
	"file",
	"find",
	"git",
	"grep",
	"head",
	"ls",
	"nl",
	"od",
	"printenv",
	"pwd",
	"rg",
	"sed",
	"stat",
	"tail",
	"tree",
	"type",
	"wc",
	"whereis",
	"which",
	"whoami",
]);

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01.
 *
 * The COMMON ENVIRONMENT INSPECTION programs.
 *
 * These read the environment and the system identity; they build nothing,
 * test nothing, install nothing and produce no deliverable. They were
 * previously unrecognised, so an environment reconnaissance round was
 * reported as a productive execution.
 */
const ENVIRONMENT_INSPECTION_PROGRAMS: ReadonlySet<string> = new Set([
	"arch",
	"df",
	"du",
	"env",
	"hostname",
	"id",
	"lscpu",
	"lsblk",
	"printenv",
	"uname",
	"uptime",
	"who",
	"whoami",
]);

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-01.
 *
 * The `mount` program.
 *
 * `mount` with NO arguments LISTS the mounted filesystems: it reads the
 * system's mount table and changes nothing. `mount <device> <mountpoint>`
 * MOUNTS a filesystem: it changes the system's state, which is real work.
 *
 * `mount` therefore cannot be a member of the closed environment-inspection
 * program set. It gets a bounded, explicit rule instead: the listing form is
 * an inspection and every other form is an execution.
 */
const MOUNT_PROGRAM = "mount";

/**
 * The `git` SUBCOMMANDS that are pure inspection.
 *
 * `git stash`, `git commit`, `git checkout`, `git reset` etc. mutate the
 * repository and are therefore EXECUTION, not inspection.
 *
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01: `git tag` is
 * listed here because the LISTING form (`git tag`) only reads the tag
 * namespace. The CREATING form (`git tag <name>`) is a mutation and is
 * excluded by the argument check below.
 */
const INSPECTION_GIT_SUBCOMMANDS: ReadonlySet<string> = new Set([
	"blame",
	"cat-file",
	"diff",
	"grep",
	"log",
	"ls-files",
	"ls-tree",
	"rev-list",
	"rev-parse",
	"shortlog",
	"show",
	"show-ref",
	"status",
	"tag",
	"whatchanged",
]);

/**
 * The `git` SUBCOMMANDS whose ARGS are never a listing but always a
 * creation, even in the `git tag` family.
 *
 * `git tag <name>` creates a tag; `git tag` alone lists them. The listing
 * form is the only inspection.
 *
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-01:
 * the LISTING forms are now recognised EXPLICITLY, instead of by the absence
 * of a flag.
 *
 * The absence-of-a-flag rule let the CREATING and DELETING forms through as
 * inspections, because both carry a flag:
 *
 *   - `git tag -a new-tag -m msg`  (annotated tag creation)
 *   - `git tag -d new-tag`         (tag deletion)
 *
 * A flag-bearing `git tag` is therefore only an inspection when the flag is
 * one of the LISTING flags (`-l`, `--list`). Every other form — including a
 * form whose flag this module does not recognise — keeps the conservative
 * UNKNOWN disposition rather than claiming an inspection it cannot justify.
 */
const GIT_MUTATING_TAG_SUBCOMMANDS: ReadonlySet<string> = new Set(["tag"]);

/**
 * The `git tag` flags whose presence makes the invocation a LISTING.
 *
 * `-l` and `--list` are the two listing flags. Any other flag selects a
 * different operation: `-a` creates an annotated tag, `-d` deletes one,
 * `-s` creates a signed tag, `-v` verifies one.
 */
const GIT_TAG_LISTING_FLAGS: ReadonlySet<string> = new Set(["-l", "--list"]);

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 — CORRECTION-01.
 *
 * THE VERSION-QUERY FLAGS.
 *
 * A version query REPORTS what toolchain is installed. It builds nothing,
 * tests nothing, and produces no deliverable, so it is an INSPECTION
 * whatever program carries it: `node --version`, `python3 --version`,
 * `git --version`, `java -version`, `ssh -V`.
 *
 * WHY THIS IS A CLOSED FLAG SET AND NOT A PROGRAM LIST
 * ---------------------------------------------------
 * The set of programs whose version can be asked for is open-ended (every
 * toolchain, every runtime, every database client), so enumerating them
 * would be unmaintainable and would silently regress for the next tool.
 * The VERSION FLAG is the closed, bounded vocabulary: the shape is
 * unambiguous and the program name does not change its semantics.
 *
 * `-v` is DELIBERATELY ABSENT. For many programs `-v` means VERBOSE
 * (`curl -v`, `tar -v`) or INVERT-MATCH (`grep -v`), so accepting it would
 * turn real execution into a claimed inspection. Only the unambiguous
 * long form, the JVM single-dash form and the upper-case `-V` form are
 * recognised.
 *
 * A version query that WRITES A FILE (`node --version > v.txt`) is a
 * mutation and stays an execution: the command guard decides that, not
 * this flag set.
 */
const VERSION_QUERY_FLAGS: ReadonlySet<string> = new Set([
	"--version",
	"-version",
	"-V",
]);

/**
 * Whether an invocation is a VERSION QUERY of the program it runs.
 *
 * The flag must be the FIRST argument: `node --version` asks node for its
 * version, while `npm run build -- --version` passes the flag THROUGH to a
 * different program and says nothing about what was executed.
 */
function isVersionQueryInvocation(program: string, args: string[]): boolean {
	if (program.length === 0) {
		return false;
	}
	const flag = args[0];
	if (flag === undefined) {
		return false;
	}
	return VERSION_QUERY_FLAGS.has(flag);
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01 — CORRECTION-01.
 *
 * THE EXECUTABLE-LOCATION QUERY.
 *
 * `command -v node` and `command -V node` ask the SHELL where a program is.
 * They are the POSIX spelling of `which`: they resolve a path and read
 * nothing else. `command` is otherwise a TRANSPARENT WRAPPER
 * (`command git log` is the `git log` invocation), so the two flag forms
 * must be recognised BEFORE the wrapper is unwrapped — otherwise `-v` is
 * read as the program name and the query is reported as an unknown
 * execution.
 */
function isExecutableLocationQuery(tokens: string[]): boolean {
	const program = tokens[0]?.split("/").pop()?.toLowerCase();
	if (program !== "command") {
		return false;
	}
	const flag = tokens[1];
	return flag === "-v" || flag === "-V";
}

/**
 * Whether a `git tag` invocation is a pure LISTING.
 *
 * The listing form is `git tag` with no arguments, or `git tag` followed only
 * by listing flags (and, optionally, a PATTERN to filter by — `git tag -l
 * 'v*'` still only reads the tag namespace).
 */
function gitTagIsListing(args: string[]): boolean {
	const rest = args.slice(1);
	if (rest.length === 0) {
		return true;
	}
	let sawListingFlag = false;
	for (const arg of rest) {
		if (arg.startsWith("-")) {
			if (!GIT_TAG_LISTING_FLAGS.has(arg)) {
				// A non-listing flag selects a mutating operation.
				return false;
			}
			sawListingFlag = true;
		}
		// A bare argument is a PATTERN that filters the listing.
	}
	return sawListingFlag;
}

/**
 * Wrapper programs that only invoke the command that follows them, and the
 * number of ARGUMENTS each wrapper consumes before the wrapped command.
 *
 * `timeout 180 git log` — `timeout` takes a duration argument, then the
 * wrapped command. `sudo -u root git log` — `sudo` takes flags and their
 * values, then the wrapped command.
 */
const WRAPPER_PROGRAMS: ReadonlyMap<string, number> = new Map([
	["sudo", -1],
	["doas", -1],
	["env", -1],
	["command", 0],
	["builtin", 0],
	["nohup", 0],
	["time", 0],
	["nice", 0],
	["stdbuf", -1],
	["timeout", 1],
	["xargs", -1],
]);

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-01.
 *
 * The DESCRIPTOR DUPLICATION forms.
 *
 * `2>&1`, `>&2` and `1>&2` redirect one file descriptor onto another. They
 * are NOT a command separator and NOT a file mutation: the `&` in them does
 * not start a new command, and no file is written.
 *
 * The historical reconnaissance commands of the frozen Session A transcript
 * ALL carry the trailing `2>&1 | tail -N` shape. Reading the `&` of the
 * duplication as a separator fragmented the read-only reconnaissance into an
 * extra, unrecognised segment, so the classifier reported the reconnaissance
 * as a productive execution. That is the defect this form set repairs.
 *
 * A BACKGROUND separator (`cmd &`) and an actual OUTPUT REDIRECTION
 * (`cmd > file`) are DIFFERENT constructs and keep their own behaviour: the
 * `&` still splits the command, and the `>` still writes a file.
 */
/**
 * Split a command string into its simple-command segments.
 *
 * The split is QUOTE- and ESCAPE-aware: a `|` inside a quoted argument (for
 * example the grep pattern `"type: \"done\"\|type: 'done'"`) is part of the
 * argument, not a command separator. Splitting it would fragment the
 * command and misclassify a read-only inspection.
 *
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-01:
 * the split is also DESCRIPTOR-DUPLICATION-aware. The `&` of a duplication
 * (`2>&1`, `>&2`) is part of the redirection, not a command separator, so it
 * does not split the segment. The `&` of a BACKGROUND separator and the
 * `&` of an output redirection (`&> file`) still split it.
 */
function splitSegments(command: string): string[] {
	const segments: string[] = [];
	let current = "";
	let quote: '"' | "'" | undefined;
	let escaped = false;
	for (let index = 0; index < command.length; index += 1) {
		const char = command[index];
		if (escaped) {
			current += char;
			escaped = false;
			continue;
		}
		if (char === "\\") {
			current += char;
			escaped = true;
			continue;
		}
		if (quote !== undefined) {
			current += char;
			if (char === quote) {
				quote = undefined;
			}
			continue;
		}
		if (char === '"' || char === "'") {
			current += char;
			quote = char;
			continue;
		}
		if (
			char === "\n" ||
			char === ";" ||
			char === "|" ||
			char === "(" ||
			char === ")"
		) {
			segments.push(current);
			current = "";
			continue;
		}
		if (char === "&") {
			// The `&` has FOUR distinct shapes, and only ONE of them is a
			// descriptor duplication:
			//
			//   `&&`            the logical AND separator
			//   `&`             the background separator
			//   `&>`            the output redirection (`&> file`)
			//   `N>&M` / `>&M`  the DESCRIPTOR DUPLICATION
			//
			// Only the duplication stays inside the segment.
			const next = command[index + 1];
			if (next === "&") {
				// `&&` — the logical AND separator.
				segments.push(current);
				current = "";
				continue;
			}
			if (next === ">") {
				// `&>` — the output redirection to a file.
				segments.push(current);
				current = "";
				continue;
			}
			if (next === undefined) {
				// A trailing `&` — the background separator.
				segments.push(current);
				current = "";
				continue;
			}
			if (next !== ">" && !/^[0-9]$/.test(next)) {
				// The `&` is followed by whitespace or an ordinary
				// character: this is the BACKGROUND separator.
				segments.push(current);
				current = "";
				continue;
			}
			// The `&` is followed by `>` or a descriptor digit: this is the
			// duplication form `2>&1` or `>&1`. It is NOT a separator.
			current += char;
			continue;
		}
		current += char;
	}
	segments.push(current);
	return segments
		.map((segment) => segment.trim())
		.filter((segment) => segment.length > 0);
}

/**
 * Strip the wrapper programs from a command segment's tokens, returning the
 * program name and its arguments.
 *
 * A wrapper whose argument count is `-1` consumes every leading FLAG and
 * the value that follows a flag that takes one, up to the wrapped command.
 */
function unwrap(tokens: string[]): { program: string; args: string[] } {
	let index = 0;
	while (index < tokens.length) {
		const base = tokens[index].split("/").pop()?.toLowerCase() ?? "";
		const arity = WRAPPER_PROGRAMS.get(base);
		if (arity === undefined) {
			break;
		}
		index += 1;
		if (arity < 0) {
			// Consume leading flags (and the value of a flag that takes one)
			// until the wrapped command is reached.
			while (index < tokens.length) {
				const candidate = tokens[index];
				if (!candidate.startsWith("-")) {
					break;
				}
				index += 1;
				// `--flag=value` carries its own value; `--flag value` needs
				// the next token consumed.
				if (!candidate.includes("=") && index < tokens.length) {
					const next = tokens[index];
					if (!next.startsWith("-")) {
						index += 1;
					}
				}
			}
			continue;
		}
		index += arity;
	}
	const program = tokens[index]?.split("/").pop()?.toLowerCase() ?? "";
	return { program, args: tokens.slice(index + 1) };
}

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01.
 *
 * The SSH TRANSPORT WRAPPER.
 *
 * OpenSSH explicitly separates the remote DESTINATION from the command and
 * arguments sent for remote execution. So `ssh` is a TRANSPORT, not a
 * productivity classification: what ran is the REMOTE command, and the
 * remote command is what must be classified.
 *
 * This module supports only the BOUNDED, STATICALLY RECOGNISABLE command
 * shapes needed by the real witnesses:
 *
 *   ssh [options] destination 'remote command'
 *   ssh [options] destination remote-command
 *
 * The destination is identified by the first NON-OPTION argument. OpenSSH
 * options are recognised so an option's VALUE is never mistaken for the
 * destination, and so an option is never mistaken for the remote command.
 *
 * A payload that cannot be statically established — a dynamically constructed
 * command, a here-document, a shell metacharacter that changes the meaning
 * of the payload — yields `undefined`, and the caller keeps its HONEST
 * UNCERTAINTY disposition instead of claiming a semantic reading.
 */
const SSH_OPTIONS_WITH_VALUE: ReadonlySet<string> = new Set([
	"-b",
	"-c",
	"-D",
	"-E",
	"-e",
	"-F",
	"-I",
	"-i",
	"-J",
	"-L",
	"-l",
	"-m",
	"-O",
	"-o",
	"-p",
	"-Q",
	"-R",
	"-S",
	"-W",
	"-w",
]);

/**
 * The result of recognising an SSH invocation.
 */
interface SshInvocation {
	/** The remote payload, as written, or `undefined` when it is not statically recognisable. */
	readonly payload: string | undefined;
}

/**
 * Recognise an `ssh` invocation and extract its remote payload.
 *
 * Returns `undefined` when the segment is not an `ssh` invocation at all.
 * The returned payload is `undefined` when the invocation IS an ssh
 * invocation but its payload cannot be established statically — the caller
 * then keeps its uncertainty disposition.
 */
function readSshInvocation(tokens: string[]): SshInvocation | undefined {
	const program = tokens[0]?.split("/").pop()?.toLowerCase();
	if (program !== "ssh") {
		return undefined;
	}
	let index = 1;
	// Skip the OpenSSH options. An option that takes a value consumes the
	// next token, so the value is never mistaken for the destination.
	while (index < tokens.length) {
		const token = tokens[index];
		if (!token.startsWith("-") || token === "-") {
			break;
		}
		if (token === "--") {
			index += 1;
			break;
		}
		if (SSH_OPTIONS_WITH_VALUE.has(token)) {
			index += 2;
			continue;
		}
		// A `--option=value` form carries its own value.
		index += 1;
	}
	// The DESTINATION is the first non-option argument.
	if (index >= tokens.length) {
		return { payload: undefined };
	}
	index += 1;
	// Everything after the destination is the REMOTE COMMAND.
	const remote = tokens.slice(index);
	if (remote.length === 0) {
		// `ssh host` with no command opens an interactive session: it is
		// not a statically recognisable inspection or execution.
		return { payload: undefined };
	}
	// The remote command is normally a SINGLE quoted argument
	// (`ssh host 'grep -n foo bar'`). Its quotes are shell quoting, not part
	// of the command, so they are stripped before the payload is classified.
	// A single unquoted remote command (`ssh host grep -n foo bar`) keeps
	// its own token boundaries.
	const unquoted = remote.map((token) => stripOuterQuotes(token));
	return { payload: unquoted.join(" ") };
}

/**
 * Strip ONE layer of matching outer quotes from a token.
 *
 * `'grep -n foo bar'` becomes `grep -n foo bar`; `"x"` becomes `x`. A token
 * without matching outer quotes is returned unchanged.
 */
function stripOuterQuotes(token: string): string {
	if (token.length < 2) {
		return token;
	}
	const first = token[0];
	const last = token[token.length - 1];
	if ((first === "'" || first === '"') && last === first) {
		return token.slice(1, -1);
	}
	return token;
}

/**
 * Whether a remote payload contains a construct whose meaning cannot be
 * established statically.
 *
 * A here-document, a command substitution or a backtick substitution
 * produces a command whose text is not knowable from the payload alone.
 */
function payloadIsDynamic(payload: string): boolean {
	return /<<|`|\$\(/.test(payload);
}

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01.
 *
 * The classification of ONE command segment.
 *
 * The three-way result distinguishes "positively recognised inspection",
 * "positively recognised execution" and "semantics not established". The
 * distinction matters because the ORIGINAL two-way shape reported EVERY
 * unrecognised segment as an execution, which is exactly how an
 * unrecognised reconnaissance round became false productivity.
 */
type SegmentClassification = "inspection" | "execution" | "unknown";

/**
 * Whether a token is an ordinary shell ASSIGNMENT (`NAME=value`).
 *
 * The same shape the command guard already recognises, so the two layers
 * agree about what a shell assignment is.
 */
const SHELL_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*\+?=/;

/**
 * Whether a command segment is pure SHELL SETUP.
 *
 * Setup prepares the environment for the command that follows; it does not
 * itself observe or change anything. It is neither inspection nor
 * execution — it is not work.
 *
 * The recognised setup shapes are:
 *
 *   - an ordinary assignment: `L=/tmp`
 *   - an assignment with a command substitution: `L=$(pwd)`
 *   - `export NAME=value` / bare `export NAME`
 *   - `unset NAME`
 *   - `cd <dir>` (the shell's working directory only)
 *   - a `VAR=value` prefix on the FOLLOWING command
 *
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-01:
 * a setup form that carries an OUTPUT REDIRECTION is NOT setup.
 *
 * `cd /tmp > file` and `export X=1 > file` write a file. The setup action
 * itself changes nothing, but the redirection writes a deliverable, so the
 * segment is a MUTATION and not an inspection. The command guard is the
 * authority for the file-writing question, exactly as it is for `sed -i` and
 * `find -delete`.
 */
function segmentIsSetup(segment: string): boolean {
	const tokens = splitTokens(segment);
	if (tokens.length === 0) {
		return false;
	}
	const first = tokens[0];
	if (first === "export" || first === "unset") {
		return !segmentWritesAFile(segment);
	}
	if (first === "cd") {
		// `cd` only changes the shell's working directory: it is setup, not
		// work — unless it also writes a file.
		return !segmentWritesAFile(segment);
	}
	if (SHELL_ASSIGNMENT.test(first)) {
		// `L=/tmp` on its own is setup. `L=/tmp cmd` is a command WITH an
		// assignment prefix, which is handled by the prefix stripping, not
		// here — a bare assignment segment has exactly one token.
		return tokens.length === 1 && !segmentWritesAFile(segment);
	}
	return false;
}

/**
 * Whether a command segment WRITES A FILE.
 *
 * The existing command guard is the authority for this question: it already
 * distinguishes an output redirection to a real file from a descriptor
 * duplication (`2>&1`) and from an allowed temporary sink. This module
 * reuses that authority rather than inventing a second notion of "writes a
 * file".
 */
function segmentWritesAFile(segment: string): boolean {
	return findFileEditingCommand(segment) !== undefined;
}

/**
 * Strip the leading shell ASSIGNMENT prefixes from a token list.
 *
 * `L=/tmp grep -n foo bar` is the `grep` command with an environment
 * assignment in front of it. The assignment does not change what the
 * command DOES, so it must not change the command's classification.
 *
 * The `export`/`unset`/`cd` setup forms are NOT stripped here: they are
 * handled as their own segments.
 */
function stripAssignmentPrefixes(tokens: string[]): string[] {
	let index = 0;
	while (
		index < tokens.length &&
		SHELL_ASSIGNMENT.test(tokens[index]) &&
		// A `NAME=value` prefix only counts when it is followed by
		// something that could be a command.
		index < tokens.length - 1
	) {
		index += 1;
	}
	return tokens.slice(index);
}

/**
 * Split a command segment into tokens, respecting QUOTES.
 *
 * A quoted token (`'grep -n foo'`) is ONE token even though it contains
 * spaces, so the assignment prefix check never sees a fragment of a quoted
 * string.
 */
function splitTokens(segment: string): string[] {
	const tokens: string[] = [];
	let current = "";
	let quote: '"' | "'" | undefined;
	let escaped = false;
	let sawContent = false;
	for (const char of segment) {
		if (escaped) {
			current += char;
			sawContent = true;
			escaped = false;
			continue;
		}
		if (char === "\\") {
			current += char;
			sawContent = true;
			escaped = true;
			continue;
		}
		if (quote !== undefined) {
			current += char;
			if (char === quote) {
				quote = undefined;
			}
			continue;
		}
		if (char === '"' || char === "'") {
			current += char;
			quote = char;
			sawContent = true;
			continue;
		}
		if (char === " " || char === "\t") {
			if (sawContent) {
				tokens.push(current);
				current = "";
				sawContent = false;
			}
			continue;
		}
		current += char;
		sawContent = true;
	}
	if (sawContent) {
		tokens.push(current);
	}
	return tokens;
}

/**
 * Classify ONE command segment.
 *
 * The order of the checks matters:
 *
 *   1. SETUP — an assignment, an export, an unset, a `cd`. Setup is not
 *      work; it neither observes nor changes anything.
 *   2. TRANSPORT — an `ssh` invocation. The REMOTE payload is classified,
 *      because the remote command is the command that ran.
 *   3. MUTATION — a recognised inspection program whose invocation carries
 *      a mutating construct (`sed -i`, `find -delete`, an output
 *      redirection to a real file, `git tag <name>`). A mutation is an
 *      execution of the deliverable.
 *   4. INSPECTION — a recognised inspection program with no mutating
 *      construct.
 *   5. UNKNOWN — anything else. The semantics were not established.
 */
function classifySegment(segment: string): SegmentClassification {
	const tokens = splitTokens(segment);
	if (tokens.length === 0) {
		return "unknown";
	}
	// (1) SETUP.
	if (segmentIsSetup(segment)) {
		return "inspection";
	}
	// An environment assignment PREFIX does not change what the command
	// does: `L=/tmp grep -n foo bar` is the `grep` command.
	const effective = stripAssignmentPrefixes(tokens);
	if (effective.length === 0) {
		return "inspection";
	}
	// (1b) EXECUTABLE-LOCATION QUERY — `command -v <program>`.
	//
	// Recognised BEFORE the wrapper unwrap, because `command` is a
	// transparent wrapper and `-v` would otherwise be read as the program
	// name. A location query resolves a path and reads nothing else.
	if (isExecutableLocationQuery(effective)) {
		return segmentWritesAFile(segment) ? "execution" : "inspection";
	}
	// (2) TRANSPORT.
	const ssh = readSshInvocation(effective);
	if (ssh !== undefined) {
		if (ssh.payload === undefined || payloadIsDynamic(ssh.payload)) {
			// The remote payload could not be established statically: the
			// classifier keeps its HONEST UNCERTAINTY disposition and does
			// not claim a semantic reading.
			return "unknown";
		}
		return classifyRemotePayload(ssh.payload);
	}
	const { program, args } = unwrap(effective);
	if (program.length === 0) {
		return "unknown";
	}
	// (2b) VERSION QUERY — `<program> --version`, `<program> -V`.
	//
	// The flag set is closed and bounded, so this is a data-shape read of
	// the invocation, not a guess about the program. A version query is
	// INSPECTION for EVERY program, including the ones this module does not
	// know: `node --version`, `go --version`, `java -version`,
	// `git --version`. A version query that writes a file is a mutation.
	if (isVersionQueryInvocation(program, args)) {
		return segmentWritesAFile(segment) ? "execution" : "inspection";
	}
	// (3) MUTATION.
	if (program === "git") {
		const subcommand = args[0]?.toLowerCase();
		if (subcommand === undefined) {
			return "unknown";
		}
		if (!INSPECTION_GIT_SUBCOMMANDS.has(subcommand)) {
			return "execution";
		}
		if (
			GIT_MUTATING_TAG_SUBCOMMANDS.has(subcommand) &&
			!gitTagIsListing(args)
		) {
			// `git tag <name>` CREATES a tag and `git tag -d <name>` DELETES
			// one: a mutation. Only the LISTING form is an inspection.
			return "execution";
		}
		// A recognised inspection subcommand can still be a MUTATION when
		// the invocation carries a mutating construct — `git status > file`
		// writes a file. The command guard is the authority for that
		// question, exactly as it is for `sed -i` and `find -delete`.
		if (findFileEditingCommand(segment) !== undefined) {
			return "execution";
		}
		return "inspection";
	}
	// ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-01.
	//
	// `mount` with NO arguments LISTS the mounted filesystems; every other
	// form MOUNTS one and changes the system's state. The listing form is an
	// inspection; the mutating form is an execution.
	if (program === MOUNT_PROGRAM) {
		return args.length === 0 ? "inspection" : "execution";
	}
	if (
		!INSPECTION_PROGRAMS.has(program) &&
		!ENVIRONMENT_INSPECTION_PROGRAMS.has(program)
	) {
		// (5) UNKNOWN — the semantics were not established. The caller
		// reports this conservatively as an execution, but the distinction
		// is preserved here so the classifier does not CONFLATE an
		// unrecognised command with a recognised one.
		return "unknown";
	}
	// `sed -i` edits in place; `find -delete` deletes; `git status > file`
	// writes a file. None is inspection. The existing command guard already
	// knows how to detect file-modifying constructs, so it is the authority
	// for that question.
	if (findFileEditingCommand(segment) !== undefined) {
		return "execution";
	}
	// (4) INSPECTION.
	return "inspection";
}

/**
 * Classify a REMOTE payload — the command that actually ran on the other
 * side of an SSH transport.
 *
 * The payload is split into its own segments, so a remote command that
 * mixes a read with a build is classified as an execution, exactly like the
 * equivalent local command.
 */
function classifyRemotePayload(payload: string): SegmentClassification {
	const segments = splitSegments(payload);
	if (segments.length === 0) {
		return "unknown";
	}
	let sawInspection = false;
	for (const remoteSegment of segments) {
		const classification = classifySegment(remoteSegment);
		if (classification === "execution") {
			return "execution";
		}
		if (classification === "unknown") {
			return "unknown";
		}
		sawInspection = true;
	}
	return sawInspection ? "inspection" : "unknown";
}

/**
 * Whether a whole `run_commands` input is a pure INSPECTION.
 *
 * A command list is an inspection only when EVERY segment in it is an
 * inspection. One real execution in the list makes the whole call an
 * execution.
 *
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01: a SETUP segment
 * (`L=/tmp`, `export X=1`) does not make the call an execution — setup is
 * not work, so a call whose only non-inspection segments are setup segments
 * is still an inspection.
 */
export function isInspectionCommandInput(input: unknown): boolean {
	const record = (input ?? {}) as { commands?: unknown };
	const commands = record.commands;
	if (!Array.isArray(commands) || commands.length === 0) {
		return false;
	}
	let sawSegment = false;
	for (const command of commands) {
		if (typeof command !== "string") {
			// A structured argv command is not an inspection by default.
			return false;
		}
		for (const segment of splitSegments(command)) {
			sawSegment = true;
			if (classifySegment(segment) !== "inspection") {
				return false;
			}
		}
	}
	return sawSegment;
}

/**
 * Build the host-side `classifyToolCall` hook for the runtime's
 * execution-stagnation recovery policy.
 *
 * The hook classifies a `run_commands` call as INSPECTION when every
 * command in it is a recognised inspection program, and defers to the
 * runtime (`undefined`) for every other tool, so the runtime keeps its own
 * structural classification for reads and edits.
 *
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — EXECUTION
 * OUTCOME AUTHORITY
 * -----------------------------------------------
 * The hook used to DECLINE a failed observation, on the correct grounds that
 * the host has no authority to claim success about a command that failed.
 * But a DECLINE is not a verdict: the runtime's fallback then re-classified
 * the very same tool call as an EXECUTION, because the fallback checked only
 * the dispatch `isError` flag. The host's authoritative negative observation
 * DISAPPEARED at that boundary.
 *
 * The hook now reports the failure EXPLICITLY, with the `failed` verdict, so
 * the observation survives the boundary:
 *
 *   - a FAILED outcome (a non-zero exit code, an explicit `ok: false`) is
 *     `failed`;
 *   - a MISSING outcome (the result carries no execution outcome at all) is
 *     `failed` too — a missing result must not establish successful
 *     execution;
 *   - a STILL RUNNING observation remains a DECLINE, because a legitimate
 *     wait is neither an execution nor a failure and the runtime's own
 *     structural reading owns it;
 *   - every other command call is `inspected` or `executed` according to the
 *     command classification.
 */
/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — BOUNDED
 * CORRECTION-01 (C1) — THE AUTHORITATIVE LEDGER ADVANCE.
 *
 * THE DEFECT THIS REPAIRS
 * ----------------------
 * The runtime classifies ONE tool call by its INPUT SHAPE alone
 * (`AgentRuntime.classifyToolCallProductivity`): an edit shape is an edit, a
 * `commands` array is a command, and EVERYTHING ELSE is an inspection. The
 * host's `classifyToolCall` hook may override that, but it only spoke for
 * `run_commands`.
 *
 * The model-callable `task_work_ledger` tool therefore fell through to the
 * structural fallback: its input is `{ operation, itemId, expectedRevision, … }`
 * — neither edit-shaped nor command-shaped — so EVERY ledger round was
 * classified `inspected`, INCLUDING a round that COMMITTED an authoritative
 * settlement advance through the kernel.
 *
 * The consequence was measured at the real production seam: a round that
 * attested the coordinating root was classified `inspected`, exactly like a
 * read-only ledger inspection. A real settlement advance therefore never
 * reset the stagnation streak and was never counted as progress, so a
 * model working purely through the ledger could be declared stagnant while it
 * was in fact settling the task.
 *
 * THE REPAIR
 * ----------
 * The HOST owns the ledger, so the HOST is the layer that legitimately knows
 * whether a ledger operation COMMITTED an authoritative advance. This module
 * therefore reads that fact from the production tool result's DATA SHAPE —
 * the committed disposition and the closed effect union — and reports the
 * round as `executed` when the ledger really advanced.
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 * ---------------------------------
 *   - It never reads the operation NAME to decide progress. A `checkpoint`
 *     that changed nothing is NOT progress, and an `inspect` is NEVER
 *     progress; the decision is made from the COMMITTED STATE, not from the
 *     requested operation.
 *   - It never claims progress for a REFUSED or a NO-EFFECT operation: those
 *     leave the authoritative state unchanged.
 *   - It never inspects ledger CONTENT, item identities, titles or prose. It
 *     reads only the disposition and the effect kind.
 *   - It introduces no new vocabulary, no new state machine and no new
 *     authority: it reports the EXISTING `executed` verdict, which the
 *     incumbent accounting already consumes as progress.
 */

/**
 * The production ledger tool's stable name.
 *
 * It is the HOST's own tool identity, not a provider-specific string match:
 * the host defines the tool, so the host may recognise its own tool.
 */
const TASK_WORK_LEDGER_TOOL_NAME = "task_work_ledger";

/**
 * The CLOSED set of ledger effects that constitute an AUTHORITATIVE ADVANCE.
 *
 * These are the production `TWLEffectJson` kinds (elm-bridge.ts): a
 * committed snapshot, a quantum handoff to the parent, and an authorized
 * parent completion. Each one means the ledger's committed state MOVED.
 *
 * `hold_parent_completion` and `refuse_transition` are NOT advances: the
 * first holds the obligation open and the second refused the transition, so
 * neither moved the authoritative state. `no_effect` is, by definition, not
 * an effect.
 */
/**
 * The CLOSED set of ledger effects that constitute an AUTHORITATIVE ADVANCE.
 *
 * These are the production `TWLEffectJson` kinds (elm-bridge.ts): a
 * committed snapshot, a quantum handoff to the parent, and an authorized
 * parent completion. Each one means the ledger's committed state MOVED.
 *
 * `hold_parent_completion` and `refuse_transition` are NOT advances: the
 * first holds the obligation open and the second refused the transition, so
 * neither moved the authoritative state. `no_effect` is, by definition, not
 * an effect.
 */
const AUTHORITATIVE_LEDGER_EFFECT_KINDS: ReadonlySet<string> = new Set([
	"persist_snapshot",
	"yield_to_parent",
	"authorize_parent_completion",
]);

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — FINAL
 * CONSERVATION PROBE (ESSC-01).
 *
 * THE DEFECT THIS REPAIRS
 * ----------------------
 * The C1 predicate above is EFFECT-KIND-ONLY: any committed ledger effect of
 * kind `persist_snapshot` or `yield_to_parent` was reported as progress.
 * But the kernel commits `PersistSnapshot` for EVERY committed transition
 * (`Transition.elm`, `advance`), including transitions that change NOTHING
 * about what the task owes:
 *
 *   - `select_item` — an ownership/scheduling change;
 *   - `checkpoint_item` — a metadata update;
 *   - `observe_progress` — a durable evidence-reference update;
 *   - `record_round` — a durable round charge;
 *   - `breakdown` — a scope change.
 *
 * Durable state mutation is NOT semantic advancement. The reproduced
 * counterexample at the real production seam: a committed `checkpoint`
 * operation left the coordinating root OUTSTANDING and was nevertheless
 * classified `executed`, so the stagnation streak was reset by a round that
 * advanced nothing and recovery exhaustion was never naturally reached.
 *
 * THE REPAIR
 * ----------
 * Semantic advancement is read from the LEDGER'S OWN SETTLEMENT STATE, which
 * the production result already carries:
 *
 *   - the committed effect `authorize_parent_completion` IS an advance by
 *     construction: the kernel emits it only when every mandatory obligation
 *     is already settled (`Transition.elm`, `evaluateCompletion`);
 *   - a committed `persist_snapshot` / `yield_to_parent` is an advance ONLY
 *     when the committed result's SETTLEMENT COUNTERS moved: the production
 *     bounded projection carries the kernel's own `verifiedCount` and
 *     `attestedCount` (`Domain.elm`, `verifiedCount` / `attestedCount`), and
 *     a transition that settles an obligation increments one of them while a
 *     scheduling, metadata, charge or scope transition increments neither.
 *
 * The counters are the EXISTING typed transition facts of the ledger. No new
 * public protocol, state machine, recorder or policy subsystem is introduced:
 * this narrows an existing predicate over facts the host already owns.
 *
 * WHAT IT DELIBERATELY DOES NOT DO
 * ---------------------------------
 *   - It never infers progress from a generic revision increment: a
 *     committed snapshot with an unchanged settlement count is NOT progress.
 *   - It never infers progress from successful persistence: the effect kind
 *     alone never decides the verdict.
 *   - It never reads prose, item identities, titles or operation names.
 */
const SETTLEMENT_COUNTER_FIELDS: readonly string[] = [
	"verifiedCount",
	"attestedCount",
];

/**
 * The settlement counters carried by a ledger projection.
 *
 * The production per-operation result embeds the kernel's bounded projection
 * (`ledger-tool.ts`, `settlementOf` -> `boundedProjection`), whose
 * `verifiedCount` and `attestedCount` are the kernel's own counts of settled
 * obligations (`Domain.elm`).
 *
 * `undefined` means the value does not carry the counters at all — the
 * settlement state could not be established, so no settlement advancement may
 * be claimed from it.
 */
function readSettlementCounters(projection: unknown): number[] | undefined {
	if (
		!projection ||
		typeof projection !== "object" ||
		Array.isArray(projection)
	) {
		return undefined;
	}
	const record = projection as Record<string, unknown>;
	const counters: number[] = [];
	for (const field of SETTLEMENT_COUNTER_FIELDS) {
		const value = record[field];
		if (typeof value !== "number" || !Number.isFinite(value)) {
			return undefined;
		}
		counters.push(value);
	}
	return counters;
}

/**
 * Whether the committed ledger result reports a SETTLEMENT advancement.
 *
 * The COMMITTED transition's own effect carries the transition identity, and
 * the result carries the ledger's SETTLEMENT COUNTS AFTER the commit together
 * with the counts BEFORE it (the transition's own before/after settlement
 * state). A settlement ADVANCEMENT is a STRICT INCREASE in at least one of
 * the settlement counters.
 *
 * A strict increase is the discriminating fact: a transition that settles an
 * obligation increments a counter, while a scheduling, metadata, charge or
 * scope transition leaves every counter UNCHANGED — even when the ledger
 * already held settled obligations before the commit.
 *
 * A result whose settlement state cannot be established establishes NO
 * settlement advancement: the classifier never claims a progress it cannot
 * read.
 */
function ledgerCallSettledAnObligation(
	result: Record<string, unknown>,
): boolean {
	const after = readSettlementCounters(result.projection);
	const before = readSettlementCounters(result.settlementBefore);
	if (after === undefined || before === undefined) {
		return false;
	}
	return after.some((counter, index) => counter > (before[index] ?? 0));
}

/**
 * Whether the ledger tool result reports a COMMITTED, AUTHORITATIVE advance.
 *
 * The production result contract (`settlementOf` in ledger-tool.ts) is:
 *
 *   - `disposition: "committed"` with `ok: true` — the kernel COMMITTED the
 *     transition and the durable state advanced;
 *   - `disposition: "no_effect"` — the operation had no authoritative
 *     effect;
 *   - `disposition: "refused"` with `ok: false` — the kernel refused it.
 *
 * The effect kind then narrows WHICH committed transition it was, and the
 * closed advance set decides whether the authoritative state actually MOVED.
 *
 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — FINAL
 * CONSERVATION PROBE (ESSC-01): the effect kind ALONE does not decide the
 * verdict any more. A committed `persist_snapshot` or `yield_to_parent` is
 * an advance ONLY when the committed result also reports a SETTLEMENT
 * ADVANCEMENT (see `ledgerCallSettledAnObligation`). A committed transition
 * that merely persisted scheduling, metadata, a durable charge or a scope
 * change settles nothing, so it is NOT progress.
 *
 * `authorize_parent_completion` remains an advance by construction: the
 * kernel emits it only when every mandatory obligation is already settled.
 *
 * Only the DISPOSITION, the EFFECT KIND and the LEDGER'S OWN SETTLEMENT
 * COUNTERS are read. No operation name, no item identity, no title and no
 * prose is inspected, so this reading is a data-shape read rather than a
 * guess about the model's intent.
 */
function ledgerCallCommittedAuthoritativeAdvance(output: unknown): boolean {
	if (typeof output === "string") {
		try {
			return ledgerCallCommittedAuthoritativeAdvance(JSON.parse(output));
		} catch {
			// A plain-text result carries no structured disposition.
			return false;
		}
	}
	if (!output || typeof output !== "object") {
		return false;
	}
	const record = output as Record<string, unknown>;
	// The production per-operation result may be wrapped in the runtime's
	// single-element array envelope.
	const entries = Array.isArray(output) ? output : [record];
	for (const entry of entries) {
		if (!entry || typeof entry !== "object") {
			continue;
		}
		const candidate = entry as Record<string, unknown>;
		if (candidate.ok !== true) {
			continue;
		}
		if (candidate.disposition !== "committed") {
			continue;
		}
		const effect = candidate.effect;
		if (!effect || typeof effect !== "object") {
			continue;
		}
		const kind = (effect as Record<string, unknown>).kind;
		if (typeof kind !== "string") {
			continue;
		}
		if (!AUTHORITATIVE_LEDGER_EFFECT_KINDS.has(kind)) {
			continue;
		}
		if (kind === "authorize_parent_completion") {
			// The kernel emits this effect only when every mandatory
			// obligation is settled, so the advancement is established by
			// the effect's own construction.
			return true;
		}
		// A committed snapshot / quantum handoff is an advance ONLY when the
		// ledger's own settlement state says an obligation was settled.
		if (ledgerCallSettledAnObligation(candidate)) {
			return true;
		}
	}
	return false;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-SETTLEMENT-COMPOSITION-01 — BOUNDED
 * CORRECTION-01 (C1).
 *
 * THE AUTHORITATIVE LEDGER ADVANCE IS PROGRESS.
 *
 * A `task_work_ledger` call that COMMITTED an authoritative advance is
 * reported as `executed`: the model produced real, durable progress toward
 * the deliverable. A ledger call that only READ the ledger, or that was
 * refused, or that had no effect, is reported as `inspected` — it is
 * successful, but it is not progress toward the deliverable, and it must not
 * launder a non-progressing round into a productive one.
 */
export function createHostExecutionProgressClassifier(): NonNullable<
	ExecutionStagnationPolicy["classifyToolCall"]
> {
	return (toolName, input, result) => {
		if (toolName === TASK_WORK_LEDGER_TOOL_NAME) {
			// THE AUTHORITATIVE LEDGER ADVANCE. The host owns the ledger, so
			// the host is the layer that legitimately knows whether the
			// committed state moved.
			//
			// A REFUSED or a NO-EFFECT ledger call advances nothing, and a
			// read-only inspection advances nothing; both stay `inspected`.
			return ledgerCallCommittedAuthoritativeAdvance(result?.output)
				? "executed"
				: "inspected";
		}
		// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02.
		//
		// THE VERIFIED MUTATION FACT.
		//
		// A workspace write that VERIFIEDLY ADVANCED the destination's content
		// is `edited`: the model produced real, durable progress toward the
		// deliverable.
		//
		// A workspace write that did NOT advance the destination — a no-op
		// edit, or an edit that rewrote text with identical text — is NOT
		// progress. It is reported as `inspected`: the call SUCCEEDED, so it
		// is not a failure, but it moved nothing, so it must not reset the
		// stagnation streak.
		//
		// WHY THIS IS THE HOST'S AUTHORITY
		// ------------------------------
		// The host OWNS the write, so the host is the only layer that
		// legitimately knows whether the destination advanced. The runtime's
		// own structural classifier can only see the tool's INPUT SHAPE, and
		// an edit-shaped input that changes nothing is indistinguishable from
		// one that changes everything.
		//
		// WHY THE FACT IS READ BY DATA SHAPE
		// ----------------------------------
		// The fact is a `workspaceChanged` boolean plus two opaque content
		// digests. It is NEVER a prose read and never a provider-specific
		// string comparison.
		//
		// WHY THE PRODUCER MUST BE TRUSTED
		// --------------------------------
		// The fact is CONTROL-PLANE EVIDENCE. Only the production mutation
		// tools' own envelope -- which owns the write's result -- may assert
		// it. The predecessor accepted the fact from ANY result that
		// happened to carry a structurally matching boolean, so arbitrary
		// tool output, JSON prose and unsupported tool identities could
		// manufacture the model's own progress signal.
		//
		// An UNTRUSTED producer leaves the fact NOT ESTABLISHED, so the
		// incumbent fallback applies unchanged.
		if (TRUSTED_MUTATION_PRODUCERS.includes(toolName)) {
			const mutation = readVerifiedMutationFact(result?.output);
			if (mutation !== undefined) {
				return mutation.workspaceChanged ? "edited" : "inspected";
			}
		}
		// ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
		//
		// THE VERIFIED OBSERVATION FACT.
		//
		// A read-only inspection that actually performed its work reports the
		// OPAQUE identity of the observation it produced. The host owns the
		// read and search tools, so the host is the layer that legitimately
		// knows whether the observation it returned is the SAME observation
		// the runtime saw last time.
		//
		// The fact carries the IDENTITY only - never the content - and it is
		// CONTROL-PLANE EVIDENCE: only the production read/search tools' own
		// envelope may assert it. An UNTRUSTED producer leaves the fact NOT
		// ESTABLISHED, so the incumbent fallback applies unchanged.
		//
		// The host CANNOT decide, on its own, whether the observation
		// ADVANCED anything - that is a comparison against the PREVIOUS
		// round, and the runtime owns the streak. So the host does NOT
		// return a verdict here. It returns `undefined` and lets the
		// runtime's own observation-advance comparison consume the fact
		// through the incumbent evidence path.
		if (TRUSTED_OBSERVATION_PRODUCERS.includes(toolName)) {
			// The fact is read BY DATA SHAPE. A malformed fact is
			// `undefined`, so a broken envelope degrades to the incumbent
			// behaviour instead of inventing a verdict.
			readVerifiedObservationFact(result?.output);
		}
		if (toolName !== "run_commands") {
			return undefined;
		}
		// ACT-CLINEMM-AUTONOMOUS-EXECUTION-RECOVERY-01 (AMENDMENT-01):
		// a command that is STILL RUNNING is not an inspection and not an
		// execution — it is a LEGITIMATE WAIT, and the runtime's own
		// structural classifier owns that reading.
		//
		// Returning "executed" here would OVERRIDE the runtime's "awaiting"
		// verdict and manufacture a false progress signal for a job that
		// has not produced any evidence yet.
		//
		// The marker is a DATA-SHAPE fact about the observation (the
		// explicit `status` / `state` / `commandExecutionDisposition` fields
		// and the `isRunning` / `stillRunning` flags), never a prose read.
		if (observationReportsStillRunning(result?.output)) {
			return undefined;
		}
		// ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01: the
		// EXECUTION OUTCOME is authoritative.
		//
		// A FAILED observation — the production `command_status` snapshot of
		// a job that failed carries the observed exit code and the terminal
		// state — is reported as `failed`. The host must not claim an
		// INSPECTION verdict about a command that failed: the failed command
		// did not read anything, it ran and failed.
		//
		// A MISSING outcome is reported as `failed` too: neither a
		// successful dispatch nor an absent result establishes that the
		// command ran and succeeded.
		if (result?.isError === true) {
			return "failed";
		}
		// ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01.
		//
		// THE BATCH IS READ PER ENTRY, NOT AS A SINGLE AGGREGATE.
		//
		// The production `run_commands` result is an ARRAY of operation
		// results, so a single call can contain SEVERAL independent
		// outcomes — including one failed command next to one command that
		// genuinely ran and succeeded. Reading the array's polarity as a
		// whole let one failure erase a successful execution, which charged
		// a productive round to the stagnation streak.
		const batch = readOperationBatch(result?.output);
		if (batch !== undefined) {
			return classifyOperationBatch(batch, input);
		}
		// ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 —
		// AMENDMENT-02: the POLARITY of the observation decides the verdict.
		//
		// The predecessor read only TERMINALITY here: a terminal observation
		// was reported as a productive execution, so an EXPLICIT NEGATIVE
		// observation — a failed operation result, a failed or cancelled
		// terminal state — became positive evidence of progress.
		//
		//   - `unsuccessful` — an explicit negative signal. The command ran
		//     and did not succeed: it is `failed`.
		//   - `absent`      — no outcome at all (absent, empty, or a
		//     terminal state with no success signal). Nothing established
		//     that the command ran and succeeded: it is `failed`.
		//   - `successful`  — an explicit positive signal, or the documented
		//     nonempty plain-text legacy shape. Only this reading may be
		//     reported as a productive execution or inspection.
		const polarity = readObservationPolarity(result?.output);
		if (polarity !== "successful") {
			return "failed";
		}
		return isInspectionCommandInput(input) ? "inspected" : "executed";
	};
}

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-02.
 *
 * The production TERMINAL STATES that are NOT a successful execution.
 *
 * The production `CommandJobState` vocabulary is `running`, `exited`,
 * `deadline_exceeded`, `cancelled`, `spawn_failed` and `containment_failed`.
 * Of those, `exited` is the only one that can carry a success, and even then
 * only when an exit code says so. The remaining terminal states are outright
 * unsuccessful: the job was cancelled, it blew its deadline, it never
 * spawned, or its containment could not be proven.
 */
const UNSUCCESSFUL_TERMINAL_STATES: ReadonlySet<string> = new Set([
	"cancelled",
	"canceled",
	"deadline_exceeded",
	"spawn_failed",
	"containment_failed",
	"failed",
	"killed",
	"aborted",
	"terminated",
	"timeout",
	"timed_out",
]);

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-02.
 *
 * The production TERMINAL STATES that CAN carry a successful execution.
 *
 * `exited` is the production state of a job whose process has exited. It
 * says the command reached a terminal state; whether it SUCCEEDED is
 * carried by the exit code, not by the state itself.
 */
const SUCCESSFUL_TERMINAL_STATES: ReadonlySet<string> = new Set([
	"exited",
	"completed",
	"done",
]);

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-02.
 *
 * The POLARITY of an execution observation.
 *
 * The predecessor conflated TERMINALITY with SUCCESS: a terminal observation
 * was reported as a productive execution. That conflation let an explicit
 * NEGATIVE observation — a failed operation result, a failed/cancelled
 * terminal state — become positive evidence of progress.
 *
 * The three readings are now DISTINCT:
 *
 *   - `unsuccessful` — the observation carries an EXPLICIT negative signal
 *     (a failed operation result, a non-zero exit code, an unsuccessful
 *     terminal state). It is `failed`: real work that did not succeed.
 *   - `successful`   — the observation carries an EXPLICIT positive signal
 *     (a successful operation result, a zero exit code, a successful
 *     terminal state with a successful exit). Only this reading may be
 *     reported as a productive execution or inspection.
 *   - `absent`       — the observation carries NEITHER signal. It is
 *     `failed`: nothing established that the command ran and succeeded.
 *
 * No new public vocabulary and no runtime lifecycle mechanism is introduced:
 * these are INTERNAL readings of the EXISTING production result fields.
 */
type ObservationPolarity = "unsuccessful" | "successful" | "absent";

/**
 * Whether an observation carries an EXPLICIT NEGATIVE signal.
 *
 * The negative signals are the ones the production result contract sets:
 *
 *   - `ToolOperationResult.success === false` — the production per-command
 *     operation result of a command that failed, was terminated by a
 *     signal, timed out, or failed generically. The production source
 *     states it explicitly: "must be reported as `success: false` — never
 *     as a silent success."
 *   - a non-zero `exitCode` — the observed terminal status of the command.
 *   - an unsuccessful terminal `state` — the production `CommandJobState`
 *     vocabulary's negative states.
 *   - `ok === false` — the OBSERVATION itself failed.
 *
 * The production batch contract is PER-COMMAND: `run_commands` returns one
 * `ToolOperationResult` per command, so a batch in which one command
 * succeeded and another failed carries the negative entry. The negative
 * signal is therefore NOT silently discarded by a positive sibling.
 */
function observationCarriesNegativeSignal(output: unknown): boolean {
	if (typeof output === "string") {
		try {
			return observationCarriesNegativeSignal(JSON.parse(output));
		} catch {
			// A plain-text observation carries no structured negative
			// signal. No prose is parsed.
			return false;
		}
	}
	if (!output || typeof output !== "object") {
		return false;
	}
	const record = output as Record<string, unknown>;
	// The production per-command operation result.
	if (record.success === false) {
		return true;
	}
	// The OBSERVATION itself failed.
	if (record.ok === false) {
		return true;
	}
	// The observed terminal status of the command.
	if (typeof record.exitCode === "number" && record.exitCode !== 0) {
		return true;
	}
	// An unsuccessful terminal lifecycle state.
	if (typeof record.state === "string") {
		if (UNSUCCESSFUL_TERMINAL_STATES.has(record.state.toLowerCase())) {
			return true;
		}
	}
	if (Array.isArray(output)) {
		for (const entry of output) {
			if (observationCarriesNegativeSignal(entry)) {
				return true;
			}
		}
	}
	return false;
}

/**
 * Whether an observation carries an EXPLICIT POSITIVE signal.
 *
 * The positive signals are the ones the production result contract sets:
 *
 *   - `ToolOperationResult.success === true` — the production per-command
 *     operation result of a command that ran and succeeded.
 *   - `exitCode === 0` — the observed terminal status of the command.
 *   - a successful terminal `state` (`exited`) TOGETHER WITH a successful
 *     exit, because the state alone does not say the command SUCCEEDED.
 *
 * The production `ok` flag is NOT a positive signal: it reports that the
 * OBSERVATION was taken, not that the COMMAND ran and succeeded.
 */
function observationCarriesPositiveSignal(output: unknown): boolean {
	if (typeof output === "string") {
		try {
			return observationCarriesPositiveSignal(JSON.parse(output));
		} catch {
			// A plain-text observation carries no structured positive
			// signal. The documented plain-text legacy behavior is applied
			// by the caller.
			return false;
		}
	}
	if (!output || typeof output !== "object") {
		return false;
	}
	const record = output as Record<string, unknown>;
	// The production per-command operation result.
	if (record.success === true) {
		return true;
	}
	// The observed terminal status of the command.
	if (typeof record.exitCode === "number" && record.exitCode === 0) {
		return true;
	}
	// A successful terminal lifecycle state TOGETHER WITH a successful
	// exit. `exited` without an exit code is TERMINAL but not SUCCESSFUL.
	if (
		typeof record.state === "string" &&
		SUCCESSFUL_TERMINAL_STATES.has(record.state.toLowerCase()) &&
		typeof record.exitCode === "number" &&
		record.exitCode === 0
	) {
		return true;
	}
	if (Array.isArray(output)) {
		// The production batch contract is per-command. A batch in which
		// EVERY command succeeded carries the positive signal; a batch in
		// which one command failed carries the NEGATIVE signal, which the
		// caller reads first.
		//
		// An EMPTY batch carries no evidence at all: `every` over no entries
		// is vacuously true, so the empty case is rejected explicitly.
		return (
			output.length > 0 &&
			output.every((entry) => observationCarriesPositiveSignal(entry))
		);
	}
	return false;
}

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-02.
 *
 * Whether an observation is a NONEMPTY plain-text observation.
 *
 * The documented plain-text legacy limitation: the classifier cannot
 * distinguish a completed command with no structured envelope from a command
 * whose outcome was never reported. A NONEMPTY plain-text observation is
 * therefore treated as a COMPLETED observation, classified by the command's
 * shape.
 *
 * An EMPTY plain-text observation carries no evidence at all and establishes
 * no outcome.
 */
function isNonemptyPlainTextObservation(output: unknown): boolean {
	if (typeof output !== "string") {
		return false;
	}
	if (output.trim().length === 0) {
		return false;
	}
	try {
		// A JSON envelope is a STRUCTURED observation, not plain text.
		JSON.parse(output);
		return false;
	} catch {
		return true;
	}
}

/**
 * ACT-CLINEMM-EXECUTION-PROGRESS-CLASSIFIER-CORRECTION-01 — AMENDMENT-02.
 *
 * Read the POLARITY of an execution observation.
 *
 * The order of the readings matters:
 *
 *   1. a NEGATIVE signal — an explicit failure, an unsuccessful terminal
 *      state, a non-zero exit code. The observation is `failed`.
 *   2. a POSITIVE signal — an explicit success. The observation may be
 *      reported as a productive execution or inspection.
 *   3. a NONEMPTY plain-text observation — the documented legacy shape. It
 *      is treated as a COMPLETED observation, classified by the command's
 *      shape.
 *   4. otherwise — the observation carries NO outcome at all: it is
 *      `failed`. Neither a successful dispatch nor an absent or empty
 *      observation establishes that the command ran and succeeded.
 */
function readObservationPolarity(output: unknown): ObservationPolarity {
	if (observationCarriesNegativeSignal(output)) {
		return "unsuccessful";
	}
	if (observationCarriesPositiveSignal(output)) {
		return "successful";
	}
	if (isNonemptyPlainTextObservation(output)) {
		// The documented plain-text legacy limitation.
		return "successful";
	}
	return "absent";
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 -- CORRECTION-01 (C1).
 *
 * THE VERIFIED WORKSPACE-CHANGE FACT, read from a tool observation.
 *
 * The fact is carried by the production mutation tools' result envelope as
 * `mutation`: `{ contentVersionPre?, contentVersionPost?, workspaceChanged,
 * destinationTransitioned? }`.
 *
 * The reading is a DATA-SHAPE read:
 *
 *   - a JSON string observation is parsed structurally, exactly as the
 *     production `run_commands` RUNNING envelope is read;
 *   - a single-object observation is read directly;
 *   - an ARRAY observation (the production envelope may be wrapped in a
 *     single-element array) is searched for the first entry that carries
 *     the fact.
 *
 * `undefined` means the fact is NOT PRESENT — "not established", never
 * "unchanged". A malformed fact is also `undefined`, so a broken envelope
 * degrades to the incumbent behaviour instead of inventing a verdict.
 */
/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-02 -- CORRECTION-01 (C1).
 *
 * THE TRUSTED PRODUCER PATHS.
 *
 * The mutation fact is CONTROL-PLANE EVIDENCE. It is authoritative only when
 * it was produced by the production mutation tools' own envelope, which owns
 * the write's result.
 *
 * The predecessor accepted ANY result carrying a structurally matching
 * boolean, so arbitrary tool output, JSON prose, a malformed fact and an
 * unsupported tool identity all gained progress-classification authority.
 *
 * The boundary is now the TOOL IDENTITY: only the production mutation tools
 * may assert a fact, and an unsupported tool identity never carries authority.
 */
const TRUSTED_MUTATION_PRODUCERS: readonly string[] = ["editor", "apply_patch"];

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
 *
 * THE TRUSTED OBSERVATION PRODUCER PATHS.
 *
 * The observation fact is CONTROL-PLANE EVIDENCE. It is authoritative only
 * when it was produced by the production read/search tools' own envelope,
 * which owns the observation it actually returned.
 *
 * The boundary is the TOOL IDENTITY: only the production observation tools
 * may assert a fact, and an unsupported tool identity never carries
 * authority. An UNTRUSTED producer leaves the fact NOT ESTABLISHED, so the
 * incumbent fallback applies unchanged and the model cannot manufacture its
 * own progress signal.
 */
/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
 *
 * THE WITNESS-SIDE OBSERVATION DIGEST.
 *
 * The production read and search tools report the identity of the
 * observation they actually returned. A witness that drives the REAL runtime
 * through SYNTHETIC tool handlers has to report the SAME shape, or it does
 * not exercise the repaired path at all.
 *
 * This is the same digest the production tools compute: a SHA-256 hex digest
 * of the observation, never the observation itself.
 */
export function digestObservationForWitness(observation: unknown): string {
	const payload =
		typeof observation === "string"
			? observation
			: (JSON.stringify(observation) ?? "");
	return createHash("sha256").update(payload, "utf8").digest("hex");
}

const TRUSTED_OBSERVATION_PRODUCERS: readonly string[] = [
	"read_files",
	"search_codebase",
];

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-EPISTEMIC-PROGRESS-01 (SEP-01).
 *
 * THE VERIFIED OBSERVATION FACT, read from a tool observation.
 *
 * The fact is carried by the production read/search tools' result envelope
 * as `observation`: `{ observationId }`.
 *
 * The reading is a DATA-SHAPE read, exactly as the verified mutation fact is
 * read:
 *
 *   - a JSON string observation is parsed structurally;
 *   - a single-object observation is read directly;
 *   - an ARRAY observation (the production envelope wraps the operation
 *     results in an array) is searched for the first entry that carries the
 *     fact.
 *
 * `undefined` means the fact is NOT PRESENT - "not established", never
 * "unchanged". A malformed fact is also `undefined`, so a broken envelope
 * degrades to the incumbent behaviour instead of inventing a verdict.
 *
 * The returned identity is an OPAQUE digest. The observation CONTENT never
 * crosses this boundary.
 */
function readVerifiedObservationFact(
	output: unknown,
): { readonly observationId: string } | undefined {
	const read = (
		value: unknown,
	): { readonly observationId: string } | undefined => {
		if (typeof value === "string") {
			try {
				return read(JSON.parse(value));
			} catch {
				return undefined;
			}
		}
		if (!value || typeof value !== "object") {
			return undefined;
		}
		if (Array.isArray(value)) {
			for (const entry of value) {
				const candidate = read(entry);
				if (candidate) {
					return candidate;
				}
			}
			return undefined;
		}
		const record = value as Record<string, unknown>;
		const observation = record.observation;
		if (
			!observation ||
			typeof observation !== "object" ||
			Array.isArray(observation)
		) {
			return undefined;
		}
		const fact = observation as Record<string, unknown>;
		if (
			typeof fact.observationId !== "string" ||
			fact.observationId.length === 0
		) {
			return undefined;
		}
		return { observationId: fact.observationId };
	};
	return read(output);
}

function readVerifiedMutationFact(
	output: unknown,
): { readonly workspaceChanged: boolean } | undefined {
	const read = (
		value: unknown,
	): { readonly workspaceChanged: boolean } | undefined => {
		if (typeof value === "string") {
			try {
				return read(JSON.parse(value));
			} catch {
				return undefined;
			}
		}
		if (!value || typeof value !== "object") {
			return undefined;
		}
		if (Array.isArray(value)) {
			for (const entry of value) {
				const candidate = read(entry);
				if (candidate) {
					return candidate;
				}
			}
			return undefined;
		}
		const record = value as Record<string, unknown>;
		const mutation = record.mutation;
		if (!mutation || typeof mutation !== "object" || Array.isArray(mutation)) {
			return undefined;
		}
		const fact = mutation as Record<string, unknown>;
		if (typeof fact.workspaceChanged !== "boolean") {
			return undefined;
		}
		return { workspaceChanged: fact.workspaceChanged };
	};
	return read(output);
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01.
 *
 * THE PRODUCTION `run_commands` BATCH ENVELOPE, as a list of operation
 * results, or `undefined` when the observation is not a batch.
 *
 * The production `run_commands` tool returns ONE `ToolOperationResult` per
 * command (`sdk/packages/core/src/extensions/tools/definitions.ts`), and the
 * per-command identity is positional: each entry carries the `query` it ran.
 * The batch is therefore the only shape in which SEVERAL commands — and so
 * several independent outcomes — arrive in a single observation.
 */
function readOperationBatch(output: unknown): readonly unknown[] | undefined {
	if (typeof output === "string") {
		// The production RUNNING envelope is a JSON STRING; a JSON-encoded
		// batch is read structurally for the same reason.
		try {
			return readOperationBatch(JSON.parse(output));
		} catch {
			return undefined;
		}
	}
	if (!Array.isArray(output) || output.length === 0) {
		return undefined;
	}
	return output;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01.
 *
 * The command a BATCH ENTRY actually ran, from the production operation
 * result's own `query` field, or `undefined` when the entry does not carry
 * one.
 *
 * This is a DATA-SHAPE read of the production contract — the field the
 * producer sets — never a prose read and never a provider-specific string
 * comparison.
 */
function readEntryQuery(entry: unknown): string | undefined {
	if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
		return undefined;
	}
	const query = (entry as Record<string, unknown>).query;
	return typeof query === "string" && query.length > 0 ? query : undefined;
}

/**
 * ACT-CLINEMM-EXECUTION-STAGNATION-FALSE-POSITIVE-01.
 *
 * THE VERDICT FOR ONE `run_commands` BATCH, read PER ENTRY.
 *
 * THE DEFECT THIS REPAIRS
 * -----------------------
 * The polarity of a batch used to be read over the WHOLE envelope:
 * `observationCarriesNegativeSignal` walks the array and returns TRUE when ANY
 * entry carries a negative signal, so ONE failed command made the WHOLE batch
 * "unsuccessful", and the hook reported `failed`.
 *
 * A batch may legitimately contain BOTH a failure AND a successful execution
 * — the incident-shaped case is a test invocation whose executable cannot be
 * resolved NEXT TO the toolchain discovery that DID run. Reporting that batch
 * as a total failure DISCARDED the successful execution, the round was
 * charged to the stagnation streak as if nothing had run, and the terminal
 * authority eventually terminated a producing run.
 *
 * THE RULE
 * --------
 * Each entry is read on its OWN, and the entry's own `query` says what it
 * ran. Then:
 *
 *   - a SUCCESSFUL entry whose command is a real EXECUTION → `executed`. It
 *     ran and produced its result; that is real, executed evidence, and a
 *     sibling failure does not un-erase it;
 *   - no successful entry at all → `failed`. A batch in which EVERY command
 *     failed is still a total failure — a failed command is never laundered
 *     into verified engineering success;
 *   - a batch in which EVERY entry succeeded and at least one command is a
 *     real execution → `executed` (with every entry successful, the
 *     established execution demonstrably succeeded);
 *   - otherwise → `inspected`. The successful entries were read-only
 *     discovery (or their identity is not established), so the round is NOT
 *     progress: a read-only discovery does not become progress merely
 *     because it succeeded.
 *
 * A mixed batch therefore stops being a TOTAL failure without ever claiming
 * that a read-only round, or a failed round, was productive.
 */
function classifyOperationBatch(
	batch: readonly unknown[],
	input: unknown,
): ExecutionRoundProductivity {
	let sawSuccessfulEntry = false;
	let sawUnsuccessfulEntry = false;
	let sawSuccessfulExecution = false;
	for (const entry of batch) {
		// The per-entry polarity: exactly the production signals, read on
		// the ENTRY instead of over the envelope.
		if (readObservationPolarity(entry) !== "successful") {
			sawUnsuccessfulEntry = true;
			continue;
		}
		sawSuccessfulEntry = true;
		const query = readEntryQuery(entry);
		if (query === undefined) {
			// The entry does not carry its own command, so the entry alone
			// cannot establish that a real execution succeeded.
			continue;
		}
		if (!isInspectionCommandInput({ commands: [query] })) {
			sawSuccessfulExecution = true;
		}
	}
	if (sawSuccessfulExecution) {
		return "executed";
	}
	if (!sawSuccessfulEntry) {
		return "failed";
	}
	if (!sawUnsuccessfulEntry && !isInspectionCommandInput(input)) {
		// EVERY entry succeeded and the call contains a real execution:
		// that execution demonstrably ran and succeeded.
		return "executed";
	}
	return "inspected";
}

/**
 * Whether an observation carries the explicit "still running" marker.
 *
 * The marker is read from the EXPLICIT fields only — the same fields the
 * runtime's own structural classifier reads — and through BOTH the single
 * operation-result shape and the production array envelope
 * (`ToolOperationResult[]`), because the production tools return their
 * result as an array and the marker lives on the ENTRY.
 *
 * No prose is parsed: a command whose output merely mentions "running" is
 * not treated as still running by this function.
 */
function observationReportsStillRunning(output: unknown): boolean {
	if (typeof output === "string") {
		// The production `run_commands` RUNNING envelope is a JSON STRING.
		// It is parsed as JSON and read structurally; a non-JSON string is
		// not a still-running observation.
		try {
			return observationReportsStillRunning(JSON.parse(output));
		} catch {
			return false;
		}
	}
	if (!output || typeof output !== "object") {
		return false;
	}
	const record = output as Record<string, unknown>;
	for (const key of ["status", "state", "commandExecutionDisposition"]) {
		const marker = record[key];
		if (typeof marker === "string") {
			const normalized = marker.toLowerCase();
			if (
				normalized === "running" ||
				normalized === "backgrounded" ||
				normalized === "still_running" ||
				normalized === "in_progress"
			) {
				return true;
			}
		}
	}
	if (record.isRunning === true || record.stillRunning === true) {
		return true;
	}
	if (Array.isArray(output)) {
		for (const entry of output) {
			if (observationReportsStillRunning(entry)) {
				return true;
			}
		}
	}
	return false;
}
