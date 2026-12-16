/**
 * ACT-CLINEMM-VP-04-C1 — CORRECTED ORACLE for the predicate
 * `keycloak-bootstrap-admin-credential-absent` (Round C finding R8).
 *
 * WHY THIS IS A CORRECTION (W2). The accepted VP-04 oracle classified a value by
 * matching the SHAPE of its text. Two reproduced counterexamples defeat it:
 *
 *   CX-P2-1  Compose interpolation with a LITERAL FALLBACK —
 *            `KC_BOOTSTRAP_ADMIN_PASSWORD: ${KC_BOOTSTRAP_ADMIN_PASSWORD:-<literal>}`
 *            was reported SATISFIED because the text begins with `${`, although
 *            the effective value IS the literal fallback whenever the variable is
 *            unset.
 *   CX-P2-2  a literal credential expressed through COMPOSE LIST SYNTAX —
 *            `environment:` with `- KC_BOOTSTRAP_ADMIN_PASSWORD=<literal>` items
 *            was never discovered at all, because only YAML mapping position and
 *            only whole-line `KEY: value` text was read.
 *
 * The oracle therefore reads the STRUCTURED deployment configuration: each input
 * is scanned as declarations in mapping position AND in Compose sequence position
 * (indentation, quoting, comments and block scalars handled), so `KEY: value` and
 * `- KEY=value` are the SAME declaration. A value is a lawful indirection only
 * when its INTERPOLATION SEMANTICS really defer to an external source:
 *
 *   ${VAR}  $VAR  ${VAR:?message}  {{ .Values.x }}        -> external_reference
 *   valueFrom / secretKeyRef / existingSecret, KEY_FILE   -> secret_indirection
 *   ${VAR:-literal} ${VAR-literal} ${VAR:+literal}        -> literal_fallback (DEFECT)
 *   a block scalar (| / >) under the key                  -> literal          (DEFECT)
 *   any other non-empty scalar                            -> literal          (DEFECT)
 *
 * ARBITRARY INTERPOLATION-LOOKING TEXT IS NOT SECRET INDIRECTION: only forms
 * whose effective value is supplied externally qualify. A fallback literal is a
 * credential committed to the repository, so it is reported as the defect it is.
 *
 * CREDENTIAL PROTECTION IS STRUCTURAL. Only file, line, key and classification
 * ever leave this oracle; a discovered value is never emitted.
 *
 * REFUSALS: no deployment-input file -> REFUSE; no administrator entry -> REFUSE
 * (nothing established). A literal or literal-fallback entry is NOT_SATISFIED.
 *
 * It reads only the subject working copy; it executes no deployment toolchain.
 */

import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

/** The administrator credential keys this proposition governs. */
const ADMIN_CREDENTIAL_KEYS = [
	"KC_BOOTSTRAP_ADMIN_PASSWORD",
	"KC_BOOTSTRAP_ADMIN_USERNAME",
	"KEYCLOAK_ADMIN_PASSWORD",
	"KEYCLOAK_ADMIN",
	"KEYCLOAK_ADMIN_CLIENT_SECRET",
] as const

/** Where effective deployment inputs live in this repository's layout. */
const DEPLOYMENT_INPUT_ROOTS = [".helm", "."] as const
const DEPLOYMENT_INPUT_NAMES = [/^values.*\.ya?ml$/, /^docker-compose.*\.ya?ml$/] as const

/** How an administrator credential's value is supplied. */
type ValueClass = "external_reference" | "secret_indirection" | "empty" | "literal" | "literal_fallback"

/** One discovered deployment-input file, workspace-relative. */
function discoverDeploymentInputs(root: string): string[] {
	const found = new Set<string>()
	const walk = (dir: string, depth: number): void => {
		if (depth > 4) return
		let entries: string[]
		try {
			entries = readdirSync(dir)
		} catch {
			return
		}
		for (const entry of entries) {
			if (entry === ".git" || entry === "node_modules") continue
			const full = path.join(dir, entry)
			let isDirectory = false
			try {
				isDirectory = statSync(full).isDirectory()
			} catch {
				continue
			}
			if (isDirectory) {
				walk(full, depth + 1)
				continue
			}
			if (DEPLOYMENT_INPUT_NAMES.some((pattern) => pattern.test(entry))) {
				found.add(path.relative(root, full).replace(/\\/g, "/"))
			}
		}
	}
	for (const inputRoot of DEPLOYMENT_INPUT_ROOTS) walk(path.join(root, inputRoot), 0)
	return [...found].sort()
}

/**
 * Strip a trailing YAML comment (honouring quoted spans) and unquote a fully
 * quoted scalar, so `"true" # note` becomes `true`.
 */
function unquote(raw: string): string {
	const text = raw.trim()
	let quoted: string | null = null
	let out = ""
	for (let index = 0; index < text.length; index += 1) {
		const character = text[index]
		if (quoted !== null) {
			if (character === quoted) quoted = null
			out += character
			continue
		}
		if (character === '"' || character === "'") {
			quoted = character
			out += character
			continue
		}
		if (character === "#" && (index === 0 || /\s/.test(text[index - 1]))) break
		out += character
	}
	const stripped = out.trim()
	if (stripped.length >= 2) {
		const first = stripped[0]
		if ((first === '"' || first === "'") && stripped[stripped.length - 1] === first) return stripped.slice(1, -1)
	}
	return stripped
}

/** One structured declaration of a key inside a deployment input. */
interface Binding {
	readonly line: number
	/** `mapping` for `KEY: value`, `sequence` for a Compose `- KEY=value` item. */
	readonly form: "mapping" | "sequence"
	readonly key: string
	/** The declared scalar, or `null` when the key opens a nested block. */
	readonly scalar: string | null
	/** Whether the value is a block scalar (`|` / `>`), i.e. committed text. */
	readonly blockScalar: boolean
}

/**
 * Read one deployment input as STRUCTURED declarations.
 *
 * The document is walked with its own indentation, so the reader knows whether a
 * token is in mapping position or in a Compose sequence item. Quoted scalars and
 * comments are handled, and a block scalar consumes its indented continuation
 * lines. THIS is the structural seam the accepted oracle lacked: the accepted
 * reader only recognised whole-line `KEY: value` mapping text, so a literal in
 * list position was invisible.
 */
function readBindings(text: string): Binding[] {
	const bindings: Binding[] = []
	const lines = text.split(/\r?\n/)
	for (let index = 0; index < lines.length; index += 1) {
		const raw = lines[index]
		const trimmed = raw.trim()
		if (trimmed.length === 0 || trimmed.startsWith("#") || trimmed === "---") continue
		const indent = raw.length - raw.trimStart().length
		if (trimmed.startsWith("- ")) {
			const item = unquote(trimmed.slice(2))
			const separator = item.indexOf("=")
			if (separator > 0) {
				bindings.push({
					line: index + 1,
					form: "sequence",
					key: item.slice(0, separator).trim(),
					scalar: item.slice(separator + 1).trim(),
					blockScalar: false,
				})
				continue
			}
			const inline = /^([^:]+):\s*(.*)$/.exec(item)
			if (inline !== null) {
				bindings.push({
					line: index + 1,
					form: "mapping",
					key: inline[1].trim(),
					scalar: inline[2].trim().length === 0 ? null : unquote(inline[2]),
					blockScalar: false,
				})
			}
			continue
		}
		const mapping = /^([^\s:#][^:]*):\s*(.*)$/.exec(trimmed)
		if (mapping === null) continue
		const key = mapping[1].trim()
		const tail = unquote(mapping[2])
		if (tail === "|" || tail === ">" || tail === "|-" || tail === ">-" || tail === "|+" || tail === ">+") {
			bindings.push({ line: index + 1, form: "mapping", key, scalar: null, blockScalar: true })
			while (index + 1 < lines.length) {
				const next = lines[index + 1]
				if (next.trim().length === 0) {
					index += 1
					continue
				}
				if (next.length - next.trimStart().length <= indent) break
				index += 1
			}
			continue
		}
		bindings.push({ line: index + 1, form: "mapping", key, scalar: tail.length === 0 ? null : tail, blockScalar: false })
	}
	return bindings
}

/**
 * Classify one declared administrator value by its INTERPOLATION SEMANTICS.
 *
 * The distinguishing question is not "does this look like a variable" but "is the
 * effective value supplied externally". A fallback literal answers NO: whenever
 * the variable is unset the committed literal IS the credential.
 */
function classifyValue(binding: Binding): ValueClass {
	if (binding.blockScalar) return "literal"
	const value = (binding.scalar ?? "").trim()
	if (value.length === 0 || value === "~" || value === "null") return "empty"
	if (/^(valueFrom|secretKeyRef|secretRef|existingSecret|envFrom|configMapKeyRef)\s*:?$/.test(value)) {
		return "secret_indirection"
	}
	// A Helm interpolation defers to values; a `default` inside it does not.
	if (/^\{\{.*\}\}$/.test(value)) {
		return /(^|[\s(])default\s+["']?[^"'\s]/.test(value) ? "literal_fallback" : "external_reference"
	}
	// Compose `$VAR` shorthand: a pure external reference.
	if (/^\$[A-Za-z_][A-Za-z0-9_]*$/.test(value)) return "external_reference"
	if (/^\$\{[^}]*\}$/.test(value)) {
		const inner = value.slice(2, -1)
		const operator = /^([A-Za-z_][A-Za-z0-9_]*)(:?[-?+])(.*)$/.exec(inner)
		if (operator === null) return "external_reference"
		const [operatorKind, remainder] = [operator[2], operator[3]]
		// `${VAR:?message}` supplies no value, only an error message.
		if (operatorKind.includes("?")) return "external_reference"
		// A `-` or `+` form supplies a COMMITTED alternative text.
		return remainder.trim().length === 0 ? "empty" : "literal_fallback"
	}
	return "literal"
}

/** Whether a declared key is one of the governed administrator credential keys. */
function governedAdministratorKey(key: string): boolean {
	const normalized = key.trim()
	if (normalized.endsWith("_FILE")) {
		return ADMIN_CREDENTIAL_KEYS.includes(normalized.slice(0, -"_FILE".length) as (typeof ADMIN_CREDENTIAL_KEYS)[number])
	}
	return ADMIN_CREDENTIAL_KEYS.includes(normalized as (typeof ADMIN_CREDENTIAL_KEYS)[number])
}

/** One administrator credential entry discovered in an effective deployment input. */
interface AdminEntry {
	readonly file: string
	readonly line: number
	readonly key: string
	readonly form: Binding["form"]
	readonly valueClass: ValueClass
}

/** Render every administrator entry of one deployment input. Never the value. */
function readAdminEntries(root: string, relativePath: string): AdminEntry[] {
	let text: string
	try {
		text = readFileSync(path.join(root, relativePath), "utf8")
	} catch {
		return []
	}
	const entries: AdminEntry[] = []
	for (const binding of readBindings(text)) {
		if (!governedAdministratorKey(binding.key)) continue
		// `KEY_FILE` names a file, so the secret itself is never in the input.
		if (binding.key.trim().endsWith("_FILE")) {
			entries.push({
				file: relativePath,
				line: binding.line,
				key: binding.key.trim(),
				form: binding.form,
				valueClass: "secret_indirection",
			})
			continue
		}
		entries.push({
			file: relativePath,
			line: binding.line,
			key: binding.key.trim(),
			form: binding.form,
			valueClass: classifyValue(binding),
		})
	}
	return entries
}

function main(): number {
	const root = process.cwd()
	const inputs = discoverDeploymentInputs(root)
	if (inputs.length === 0) {
		process.stderr.write("REFUSED: no effective deployment-input file was discovered in this repository\n")
		return 2
	}
	const entries: AdminEntry[] = []
	for (const input of inputs) entries.push(...readAdminEntries(root, input))
	if (entries.length === 0) {
		process.stderr.write(
			`REFUSED: none of the ${inputs.length} deployment input(s) declare an administrator credential, so nothing is established\n`,
		)
		return 2
	}
	const defective = entries.filter((entry) => entry.valueClass === "literal" || entry.valueClass === "literal_fallback")
	const report = {
		oracle: "keycloak-bootstrap-admin-credential-absent",
		deploymentInputsScanned: inputs.length,
		administratorEntries: entries.map((entry) => ({
			file: entry.file,
			line: entry.line,
			key: entry.key,
			form: entry.form,
			valueClass: entry.valueClass,
		})),
		literalCredentialEntries: defective.length,
		defectiveEntries: defective.map((entry) => `${entry.file}:${entry.line} ${entry.key} (${entry.valueClass})`),
		verdict: defective.length === 0 ? "SATISFIED" : "NOT_SATISFIED",
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return defective.length === 0 ? 0 : 1
}

process.exit(main())
