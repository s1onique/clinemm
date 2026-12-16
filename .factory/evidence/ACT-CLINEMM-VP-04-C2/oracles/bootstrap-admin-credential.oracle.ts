/**
 * ACT-CLINEMM-VP-04-C2 — CORRECTED ORACLE (v2.0.0) for the predicate
 * `keycloak-bootstrap-admin-credential-absent` (Round C finding R8).
 *
 * WHY C1 IS STILL UNSOUND — two reproduced counterexamples against C1's
 * LINE-ORIENTED reader, both invisible while a literal credential is present:
 *
 *   CX-P2-3  a QUOTED key:  `"KC_BOOTSTRAP_ADMIN_PASSWORD": <literal>`.
 *            C1 captures the quoted key text verbatim, so its governed-key match
 *            never fires and the literal is never discovered -> false SATISFIED.
 *   CX-P2-4  a FLOW MAPPING: `environment: {KC_BOOTSTRAP_ADMIN_PASSWORD: <literal>}`.
 *            C1 reads `environment` as the key and the whole flow map as its
 *            scalar, so no administrator key is ever discovered -> false SATISFIED.
 *
 * THE READER IS REPLACED with the runtime's EXISTING structured parser
 * (`Bun.YAML.parse`), so quoting, flow style, nesting and block scalars are the
 * parser's business and are no longer re-implemented here.
 *
 * THE EVALUATION PATH IS ESTABLISHED PER MECHANISM, NEVER ASSUMED (W1):
 *
 *   Compose  `${VAR}` IS interpolated by Compose                 -> external_reference
 *            `${VAR:-lit}` / `${VAR-lit}` / `${VAR:+lit}`        -> literal_fallback (DEFECT)
 *            a plain scalar                                      -> literal (DEFECT)
 *
 *   Helm     `${VAR}` in a values scalar is NOT interpolated by Helm.
 *            This is ESTABLISHED by actually rendering the chart: `helm template`
 *            emits `KC_BOOTSTRAP_ADMIN_PASSWORD: "${KC_BOOTSTRAP_ADMIN_PASSWORD}"`,
 *            i.e. the workload receives that literal text AS THE PASSWORD.
 *            C1 called that `external_reference`; that classification is the
 *            defect this oracle removes. Helm VALUES ARE DATA.
 *
 *            A genuine Helm secret path is `secretKeyRef`, `existingSecret`, or an
 *            ExternalSecret-backed `extraEnvFrom.secretRef` -> secret_indirection.
 *
 * So the Helm question is answered from the RENDERED manifests — the effective
 * artifacts the cluster receives — and not from how the values text looks.
 *
 * CREDENTIAL PROTECTION IS STRUCTURAL. Only file, structural locator, key, form
 * and classification ever leave this oracle. A discovered value is NEVER emitted,
 * and a 64-hex digest of a discovered value is never emitted either.
 *
 * REFUSALS: no deployment input -> REFUSE; no administrator entry -> REFUSE
 * (nothing established); a Helm chart that cannot be rendered -> REFUSE for that
 * chart (the mechanism is unavailable, so nothing is established).
 *
 * It reads the subject working copy and runs the real Helm rendering mechanism.
 */

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

/** The administrator credential keys this proposition governs. */
const ADMIN_CREDENTIAL_KEYS = [
	"KC_BOOTSTRAP_ADMIN_PASSWORD",
	"KC_BOOTSTRAP_ADMIN_USERNAME",
	"KEYCLOAK_ADMIN_PASSWORD",
	"KEYCLOAK_ADMIN",
	"KEYCLOAK_ADMIN_CLIENT_SECRET",
] as const

/** The real Helm binary. Absent means the Helm mechanism cannot be established. */
const HELM = process.env.VP04C2_HELM ?? "helm"

/** The environment the charts are rendered for. */
const RENDER_ENV = process.env.VP04C2_HELM_ENV ?? "dev"

/** How an administrator credential's value is actually supplied. */
type ValueClass = "external_reference" | "secret_indirection" | "empty" | "literal" | "literal_fallback"

/** Which real configuration mechanism evaluates this input. */
type Mechanism = "compose" | "helm_values"

/** One STRUCTURED declaration of a governed key, wherever it appears. */
interface Declaration {
	readonly file: string
	/** Structural locator (e.g. `$.configmap.KC_BOOTSTRAP_ADMIN_PASSWORD`). */
	readonly at: string
	readonly key: string
	/** `mapping`, `sequence`, or `flow` — how the parser saw it. */
	readonly form: "mapping" | "sequence" | "flow"
	readonly valueClass: ValueClass
	readonly mechanism: Mechanism
}

/** Whether a declared key is one of the governed administrator credential keys. */
function governedAdministratorKey(key: string): boolean {
	const normalized = key.trim()
	if (normalized.endsWith("_FILE")) {
		return ADMIN_CREDENTIAL_KEYS.includes(normalized.slice(0, -"_FILE".length) as (typeof ADMIN_CREDENTIAL_KEYS)[number])
	}
	return ADMIN_CREDENTIAL_KEYS.includes(normalized as (typeof ADMIN_CREDENTIAL_KEYS)[number])
}

/**
 * Classify a COMPOSE scalar by Compose's own interpolation semantics. Compose
 * really does interpolate `${...}` from the environment, so a pure reference is
 * lawful; a `-`/`+` alternative supplies COMMITTED TEXT and is not.
 */
function classifyComposeScalar(scalar: string): ValueClass {
	const value = scalar.trim()
	if (value.length === 0 || value === "~" || value === "null") return "empty"
	// A pure Compose reference: `${VAR}`, `$VAR`, or `${VAR:?message}`.
	if (/^\$[A-Za-z_][A-Za-z0-9_]*$/.test(value)) return "external_reference"
	if (/^\$\{[^}]*\}$/.test(value)) {
		const inner = value.slice(2, -1)
		const operator = /^([A-Za-z_][A-Za-z0-9_]*)(:?[-?+])(.*)$/.exec(inner)
		if (operator === null) return "external_reference"
		const operatorKind = operator[2]
		const remainder = operator[3]
		// `${VAR:?message}` supplies no value, only an error message.
		if (operatorKind.includes("?")) return "external_reference"
		// A `-` or `+` form supplies a COMMITTED alternative text.
		return remainder.trim().length === 0 ? "empty" : "literal_fallback"
	}
	return "literal"
}

/**
 * Classify a HELM VALUES scalar by the path that actually evaluates it.
 *
 * Helm does NOT interpolate `${...}` inside values: values are DATA. A `${VAR}`
 * scalar is therefore rendered VERBATIM into the workload, which makes it a
 * literal credential. Only an explicit secret indirection climbs out of data
 * position, and that is established from the RENDERED manifests rather than from
 * the text (see `renderedSecretIndirections`).
 */
function classifyHelmValuesScalar(scalar: string): ValueClass {
	const value = scalar.trim()
	if (value.length === 0 || value === "~" || value === "null") return "empty"
	// `valueFrom` / `secretKeyRef` / `existingSecret` are real indirections.
	if (/^(valueFrom|secretKeyRef|secretRef|existingSecret|envFrom|configMapKeyRef)\b/.test(value)) {
		return "secret_indirection"
	}
	// ANY other non-empty scalar in values position reaches the workload as data.
	return "literal"
}

/** Every `[key, value]` pair the STRUCTURED parser produced, with a locator. */
interface VisitedKey {
	readonly at: string
	readonly key: string
	readonly value: unknown
	readonly form: "mapping" | "sequence" | "flow"
}

/**
 * Walk a parsed document and yield every governed key declaration.
 *
 * Because the runtime's structured parser already resolved quoting and flow
 * style, `"KC_BOOTSTRAP_ADMIN_PASSWORD"` and `KC_BOOTSTRAP_ADMIN_PASSWORD` are
 * the SAME key here, and a flow mapping is a mapping — the two counterexamples
 * that defeated C1 cannot survive this reader.
 */
function visitDocument(document: unknown, base: string, onKey: (visited: VisitedKey) => void): void {
	const walk = (node: unknown, at: string): void => {
		if (node === null || node === undefined) return
		if (Array.isArray(node)) {
			node.forEach((item, index) => walk(item, `${at}[${index}]`))
			return
		}
		if (typeof node !== "object") return
		for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
			const childAt = `${at}.${key}`
			if (governedAdministratorKey(key)) {
				// A Compose `environment:` sequence item is a single `KEY=value` string.
				onKey({ at: childAt, key, value, form: "mapping" })
				continue
			}
			// Compose sequence syntax: `- KEY=value` items.
			if (Array.isArray(value)) {
				value.forEach((item, index) => {
					if (typeof item !== "string") return
					const separator = item.indexOf("=")
					if (separator <= 0) return
					const itemKey = item.slice(0, separator).trim()
					if (!governedAdministratorKey(itemKey)) return
					onKey({
						at: `${childAt}[${index}]`,
						key: itemKey,
						value: item.slice(separator + 1),
						form: "sequence",
					})
				})
			}
			walk(value, childAt)
		}
	}
	walk(document, base)
}

/** Chart directories under `.helm/` that carry their own `Chart.yaml`. */
function discoverCharts(root: string): string[] {
	const helmRoot = path.join(root, ".helm")
	let entries: string[]
	try {
		entries = readdirSync(helmRoot)
	} catch {
		return []
	}
	return entries
		.filter((entry) => {
			try {
				return (
					statSync(path.join(helmRoot, entry)).isDirectory() && existsSync(path.join(helmRoot, entry, "Chart.yaml"))
				)
			} catch {
				return false
			}
		})
		.map((entry) => path.join(".helm", entry))
		.sort()
}

/** Compose files at the repository root. */
function discoverComposeFiles(root: string): string[] {
	let entries: string[]
	try {
		entries = readdirSync(root)
	} catch {
		return []
	}
	return entries
		.filter((entry) => /^docker-compose.*\.ya?ml$/.test(entry))
		.filter((entry) => {
			try {
				return statSync(path.join(root, entry)).isFile()
			} catch {
				return false
			}
		})
		.sort()
}

/** The runtime's EXISTING structured YAML parser. */
function parseYaml(text: string): unknown {
	return (Bun as unknown as { YAML: { parse(input: string): unknown } }).YAML.parse(text)
}

/** Split a multi-document YAML render into parsed documents. */
function parseDocuments(text: string): { documents: unknown[]; unparsed: number } {
	const documents: unknown[] = []
	let unparsed = 0
	for (const chunk of text.split(/^---\s*$/m)) {
		if (chunk.trim().length === 0) continue
		try {
			documents.push(parseYaml(chunk))
		} catch {
			unparsed += 1
		}
	}
	return { documents, unparsed }
}

interface RenderResult {
	readonly entries: Declaration[]
	readonly rendered: boolean
	readonly detail: string
}

/**
 * THE ACTUAL HELM MECHANISM. `helm template` produces the manifests the cluster
 * receives, so a governed value that lands in a ConfigMap `data` field is a
 * LITERAL credential however it was spelled in `values.yaml`. THIS is what
 * establishes `${VAR}`'s evaluation path instead of assuming it.
 */
function renderedEntries(root: string, chartRelative: string): RenderResult {
	let output: string
	try {
		output = execFileSync(HELM, ["template", chartRelative, "--set", `global.env=${RENDER_ENV}`], {
			cwd: root,
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
			timeout: 180_000,
		})
	} catch (error) {
		const stderr = (error as { stderr?: string }).stderr ?? ""
		const last = stderr.split("\n").filter((line) => line.trim().length > 0).pop() ?? "unknown failure"
		return {
			entries: [],
			rendered: false,
			detail: `${chartRelative} could not be rendered by \`${HELM} template\`: ${last.trim()}`,
		}
	}
	const { documents, unparsed } = parseDocuments(output)
	const entries: Declaration[] = []
	const add = (at: string, key: string, valueClass: ValueClass): void => {
		entries.push({ file: chartRelative, at, key, form: "mapping", valueClass, mechanism: "helm_values" })
	}
	for (const raw of documents) {
		if (raw === null || typeof raw !== "object") continue
		const document = raw as Record<string, unknown>
		const kind = typeof document.kind === "string" ? document.kind : ""
		// A rendered ConfigMap carries DATA the workload receives verbatim.
		if (kind === "ConfigMap") {
			const data = document.data
			if (data !== null && typeof data === "object" && !Array.isArray(data)) {
				for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
					if (!governedAdministratorKey(key)) continue
					add(`rendered:ConfigMap.data.${key}`, key, classifyHelmValuesScalar(typeof value === "string" ? value : ""))
				}
			}
			continue
		}
		// A rendered ExternalSecret is a GENUINE external reference for its keys.
		if (kind === "ExternalSecret") {
			const spec = document.spec
			const data = spec !== null && typeof spec === "object" ? (spec as Record<string, unknown>).data : undefined
			if (Array.isArray(data)) {
				for (const item of data) {
					if (item === null || typeof item !== "object") continue
					const secretKey = (item as Record<string, unknown>).secretKey
					if (typeof secretKey !== "string" || !governedAdministratorKey(secretKey)) continue
					add(`rendered:ExternalSecret.spec.data.${secretKey}`, secretKey, "secret_indirection")
				}
			}
			continue
		}
		// A workload's container env decides what the process actually receives.
		for (const container of readContainers(document)) {
			const env = container.env
			if (!Array.isArray(env)) continue
			for (const variable of env) {
				if (variable === null || typeof variable !== "object") continue
				const name = (variable as Record<string, unknown>).name
				if (typeof name !== "string" || !governedAdministratorKey(name)) continue
				const valueFrom = (variable as Record<string, unknown>).valueFrom
				const value = (variable as Record<string, unknown>).value
				if (valueFrom !== undefined && valueFrom !== null) {
					add(`rendered:${kind}.env.${name}`, name, "secret_indirection")
					continue
				}
				add(`rendered:${kind}.env.${name}`, name, classifyHelmValuesScalar(typeof value === "string" ? value : ""))
			}
		}
	}
	// An unparsable manifest means the effective artifacts were NOT fully
	// established, so the render is reported as not established.
	return {
		entries,
		rendered: unparsed === 0,
		detail: `${chartRelative} rendered ${documents.length} manifest(s)${unparsed === 0 ? "" : `, ${unparsed} unparsed`}`,
	}
}

/** The pod-spec containers of a workload document, whatever its kind. */
function readContainers(document: Record<string, unknown>): Array<Record<string, unknown>> {
	const spec = document.spec
	if (spec === null || typeof spec !== "object") return []
	const template = (spec as Record<string, unknown>).template
	const jobTemplate = (spec as Record<string, unknown>).jobTemplate
	let podSpec: unknown
	if (template !== null && typeof template === "object") {
		podSpec = (template as Record<string, unknown>).spec
	} else if (jobTemplate !== null && typeof jobTemplate === "object") {
		const inner = (jobTemplate as Record<string, unknown>).spec
		if (inner !== null && typeof inner === "object") {
			const innerTemplate = (inner as Record<string, unknown>).template
			if (innerTemplate !== null && typeof innerTemplate === "object") {
				podSpec = (innerTemplate as Record<string, unknown>).spec
			}
		}
	}
	if (podSpec === null || podSpec === undefined || typeof podSpec !== "object") return []
	const containers = (podSpec as Record<string, unknown>).containers
	if (!Array.isArray(containers)) return []
	return containers.filter((item): item is Record<string, unknown> => item !== null && typeof item === "object")
}

interface ComposeResult {
	readonly entries: Declaration[]
	readonly parsed: boolean
	readonly detail: string
}

/**
 * THE ACTUAL COMPOSE MECHANISM. Compose interpolates `${...}` from the process
 * environment when it materialises the container definition, so a pure reference
 * defers to an external source. The declarations are read with the runtime's
 * structured parser, in MAPPING and in SEQUENCE form, at any depth.
 */
function composeEntries(root: string, relativePath: string): ComposeResult {
	let text: string
	try {
		text = readFileSync(path.join(root, relativePath), "utf8")
	} catch {
		return { entries: [], parsed: false, detail: `${relativePath} could not be read` }
	}
	let document: unknown
	try {
		document = parseYaml(text)
	} catch {
		return { entries: [], parsed: false, detail: `${relativePath} is not parseable by the structured YAML parser` }
	}
	const entries: Declaration[] = []
	visitDocument(document, "$", (visited) => {
		const scalar = typeof visited.value === "string" ? visited.value : ""
		entries.push({
			file: relativePath,
			at: visited.at,
			key: visited.key,
			form: visited.form,
			valueClass: classifyComposeScalar(scalar),
			mechanism: "compose",
		})
	})
	return { entries, parsed: true, detail: `${relativePath} parsed ${entries.length} administrator declaration(s)` }
}

/** A proposition that cannot be established is REFUSED, never satisfied. */
function refuse(message: string): number {
	process.stderr.write(`REFUSED: ${message}\n`)
	return 2
}

function main(): number {
	const root = process.cwd()
	const charts = discoverCharts(root)
	const composeFiles = discoverComposeFiles(root)
	if (charts.length === 0 && composeFiles.length === 0) {
		return refuse("no effective deployment-input file (Helm chart or Compose file) was discovered in this repository")
	}

	const entries: Declaration[] = []
	const mechanisms = {
		helm: [] as Array<{ chart: string; rendered: boolean; detail: string }>,
		compose: [] as Array<{ file: string; parsed: boolean; detail: string }>,
	}
	const unestablished: string[] = []

	// HELM — answered from the RENDERED manifests, which are the effective artifacts.
	for (const chart of charts) {
		const result = renderedEntries(root, chart)
		mechanisms.helm.push({ chart, rendered: result.rendered, detail: result.detail })
		if (!result.rendered) {
			unestablished.push(result.detail)
			continue
		}
		entries.push(...result.entries)
	}

	// COMPOSE — answered from Compose's own interpolation semantics.
	for (const file of composeFiles) {
		const result = composeEntries(root, file)
		mechanisms.compose.push({ file, parsed: result.parsed, detail: result.detail })
		if (!result.parsed) {
			unestablished.push(result.detail)
			continue
		}
		entries.push(...result.entries)
	}

	if (entries.length === 0 && unestablished.length === 0) {
		return refuse(
			`none of the ${charts.length} Helm chart(s) and ${composeFiles.length} Compose file(s) declare an administrator credential, so nothing is established`,
		)
	}

	const defective = entries.filter((entry) => entry.valueClass === "literal" || entry.valueClass === "literal_fallback")

	const failures = [
		...defective.map((entry) => ({
			file: entry.file,
			at: entry.at,
			key: entry.key,
			mechanism: entry.mechanism,
			reason: `${entry.valueClass} administrator credential${entry.valueClass === "literal_fallback" ? " (committed fallback)" : ""}`,
		})),
		...unestablished.map((detail) => ({
			file: null,
			at: null,
			key: null,
			mechanism: null,
			reason: detail,
		})),
	]

	const report = {
		oracle: "keycloak-bootstrap-admin-credential-absent",
		mechanism: {
			compose: "structured parse (Bun.YAML.parse) + Compose interpolation semantics",
			helm: `\`${HELM} template <chart> --set global.env=${RENDER_ENV}\` — classification from the RENDERED manifests`,
			note: "Helm interpolation is neither implemented nor assumed here: values are DATA, and the rendered artifacts decide",
		},
		deploymentInputs: { helmCharts: charts, composeFiles },
		mechanisms,
		administratorEntries: entries.map((entry) => ({
			file: entry.file,
			at: entry.at,
			key: entry.key,
			form: entry.form,
			valueClass: entry.valueClass,
			mechanism: entry.mechanism,
		})),
		defectiveEntries: failures,
		literalCredentialEntries: defective.length,
		failures,
		verdict: failures.length === 0 ? "SATISFIED" : "NOT_SATISFIED",
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return failures.length === 0 ? 0 : 1
}

process.exit(main())
