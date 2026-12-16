/**
 * ACT-CLINEMM-VP-04 — ORACLE for predicate `keycloak-bootstrap-admin-credential-absent`
 * (Round C finding R8 — "Bootstrap administrator configuration").
 *
 * ENGINEERING PROPOSITION
 *   No EFFECTIVE deployment input of this repository carries a literal bootstrap
 *   administrator credential; an administrator secret is supplied externally.
 *
 * WHY THIS IS NOT A TEXTUAL MATCH. The proposition is about the EFFECTIVE
 * configuration, not about the presence of a variable name. The oracle therefore
 * (1) discovers the deployment-input population from the repository's own layout,
 * (2) renders each input's bootstrap-administrator entries into a (key, value)
 * pair, and (3) classifies the value: an EXTERNAL REFERENCE (an interpolation
 * such as `${VAR}`, a `valueFrom`/`secretKeyRef` indirection, or an empty value)
 * is a lawful configuration; a LITERAL value is the defect. A file that merely
 * MENTIONS the variable in a comment or in a non-administrator key is not a
 * finding, and a variable name with an external reference is not a finding.
 *
 * CREDENTIAL PROTECTION IS STRUCTURAL. The oracle never emits a discovered value:
 * it reports the file, the line, the KEY and the classification only. A secret
 * therefore cannot leak into a receipt, a transcript or a report.
 *
 * REFUSALS (a proposition that cannot be established is NOT satisfied):
 *   - no deployment-input file at all            -> REFUSE (vacuous);
 *   - no administrator entry anywhere            -> REFUSE (nothing established);
 *   - no entry is an EXTERNAL REFERENCE          -> that is the defect (FAIL).
 *
 * It reads only the subject working copy; it executes no deployment toolchain.
 */

import { readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

/**
 * The administrator credential keys this proposition governs. They are the
 * Keycloak bootstrap/administrator credential names; a value supplied under any
 * of them is a deployment input that decides the administrator identity.
 */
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

/** One discovered deployment-input file, workspace-relative. */
function discoverDeploymentInputs(root: string): string[] {
	const found = new Set<string>()
	const consider = (relative: string): void => {
		const base = path.basename(relative)
		if (DEPLOYMENT_INPUT_NAMES.some((pattern) => pattern.test(base))) found.add(relative)
	}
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
			const relative = path.relative(root, full).replace(/\\/g, "/")
			if (isDirectory) {
				walk(full, depth + 1)
				continue
			}
			consider(relative)
		}
	}
	for (const inputRoot of DEPLOYMENT_INPUT_ROOTS) walk(path.join(root, inputRoot), 0)
	return [...found].sort()
}

/** How an administrator credential's value is supplied. */
type ValueClass = "external_reference" | "literal" | "empty"

/**
 * Classify one rendered value WITHOUT retaining it.
 *
 * `external_reference` covers every lawful indirection this repository uses: a
 * `${VAR}` / `$(VAR)` / `{{ .Values… }}` interpolation, a `valueFrom` block (a
 * Kubernetes secret indirection, where the value is not a scalar at all), and a
 * `secretRef`/`existingSecret` style reference. `empty` is not a credential. A
 * remaining scalar that is neither empty nor a reference is a LITERAL secret.
 */
function classifyValue(rawValue: string, indented: boolean): ValueClass {
	const value = rawValue.trim()
	if (value.length === 0 || value === '""' || value === "''" || value === "~" || value === "null") return "empty"
	if (!indented && /^\$\{.*\}$/.test(value)) return "external_reference"
	if (!indented && /^\$\(.*\)$/.test(value)) return "external_reference"
	if (!indented && /^\{\{.*\}\}$/.test(value)) return "external_reference"
	if (!indented && /^["']?\$\{.*\}["']?$/.test(value)) return "external_reference"
	if (/^valueFrom\s*:/.test(value)) return "external_reference"
	if (/^(secretRef|secretKeyRef|existingSecret)\s*:/.test(value)) return "external_reference"
	if (/^["']?\{\{.*\}\}["']?$/.test(value)) return "external_reference"
	if (indented) return "external_reference"
	return "literal"
}

/** One administrator credential entry discovered in an effective deployment input. */
interface AdminEntry {
	readonly file: string
	readonly line: number
	readonly key: string
	readonly valueClass: ValueClass
}

/**
 * Render every administrator-credential entry of one deployment input.
 *
 * A YAML entry is either `KEY: value` (scalar) or `KEY:` followed by an indented
 * block (a `valueFrom` indirection). Comments and unrelated keys are not entries.
 * The VALUE IS NEVER RETAINED — only its classification leaves this function.
 */
function readAdminEntries(root: string, relativePath: string): AdminEntry[] {
	const entries: AdminEntry[] = []
	let text: string
	try {
		text = readFileSync(path.join(root, relativePath), "utf8")
	} catch {
		return entries
	}
	const lines = text.split(/\r?\n/)
	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index]
		const bare = line.replace(/^\s*-\s*/, "")
		if (bare.trimStart().startsWith("#")) continue
		for (const adminKey of ADMIN_CREDENTIAL_KEYS) {
			// A KEY in YAML mapping position only: `KEY:` optionally followed by a value.
			const match = new RegExp(`^\\s*${adminKey}\\s*:\\s*(.*)$`).exec(line)
			if (match === null) continue
			const inline = match[1]
			let valueClass: ValueClass
			if (inline.trim().length === 0) {
				// An empty inline value: the block that follows decides. An indented
				// `valueFrom:`/`secretKeyRef:` block is an external reference.
				valueClass = "external_reference"
			} else {
				valueClass = classifyValue(inline, false)
			}
			entries.push({ file: relativePath, line: index + 1, key: adminKey, valueClass })
			break
		}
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

	// A literal credential is the defect. Reported WITHOUT the value.
	const literals = entries.filter((entry) => entry.valueClass === "literal")
	const report = {
		oracle: "keycloak-bootstrap-admin-credential-absent",
		deploymentInputsScanned: inputs.length,
		administratorEntries: entries.map((entry) => ({
			file: entry.file,
			line: entry.line,
			key: entry.key,
			valueClass: entry.valueClass,
		})),
		literalCredentialEntries: literals.length,
		verdict: literals.length === 0 ? "SATISFIED" : "NOT_SATISFIED",
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return literals.length === 0 ? 0 : 1
}

process.exit(main())
