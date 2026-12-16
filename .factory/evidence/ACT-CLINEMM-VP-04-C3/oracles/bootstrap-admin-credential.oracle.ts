/**
 * ACT-CLINEMM-VP-04-C3 — CORRECTED ORACLE (v2.2.0) for the predicate
 * `keycloak-bootstrap-admin-credential-absent` (Round C finding R8).
 *
 * SCOPE NARROWED BY THE OPERATOR AMENDMENT (C3): the governed deployment lanes are
 * the KUBERNETES HELM lanes ONLY. CI/CD inspection of the real subject shows NO
 * pipeline reference to `docker-compose.local.yml` or
 * `docker-compose.do.local.yml`: `grep -n compose .gitlab-ci.yml` is empty and the
 * only repository references are the README and two `.gitignore` entries. They are
 * LOCAL-DEVELOPMENT artifacts. The Compose reader and its interpolation
 * classification are therefore REMOVED from this oracle instead of being
 * maintained against a lane the production deployment never uses. The historical
 * Compose findings stay available as AUDIT EVIDENCE in the C2 pack and in this
 * ACT's evidence, OUTSIDE the mandatory VP-04 contract; the Compose files
 * themselves are neither modified nor deleted.
 *
 * WHY C1 WAS STILL UNSOUND — two reproduced counterexamples against C1's
 * LINE-ORIENTED reader, both invisible while a literal credential is present:
 *
 *   CX-P2-3  a QUOTED key  -> C1 captures the quoted key text verbatim, its
 *            governed-key match never fires and the literal is never discovered.
 *   CX-P2-4  a FLOW MAPPING -> C1 reads the whole flow map as one scalar, so no
 *            administrator key is ever discovered.
 *
 * THE READER IS the runtime's EXISTING structured parser (`Bun.YAML.parse`), so
 * quoting, flow style, nesting and block scalars are the parser's business.
 *
 * THE HELM EVALUATION PATH IS ESTABLISHED, NEVER ASSUMED: `${VAR}` in a values
 * scalar is NOT interpolated by Helm. That is established by ACTUALLY RENDERING
 * the chart — `helm template` emits the scalar VERBATIM into the workload, so the
 * process receives that text AS THE PASSWORD. Helm VALUES ARE DATA.
 *
 * ============================================================================
 * C3 (W2) — THE CREDENTIAL-INJECTION CHAIN, CORRECTED.
 *
 * C2 called a rendered ExternalSecret's governed keys `secret_indirection`
 * unconditionally, and called ANY container `valueFrom` — including
 * `configMapKeyRef` — `secret_indirection`. Neither claim is supported by the
 * rendered manifests. C3 establishes the chain explicitly:
 *
 *   ExternalSecret spec.target.name  ->  GENERATED SECRET IDENTITY
 *     ->  the workload's ACTUAL Secret reference, which must consume the key
 *         (`envFrom.secretRef` naming that identity, or
 *          `env.valueFrom.secretKeyRef` naming it AND the key)
 *
 * All three links must hold, otherwise the key is NOT lawfully injected. A
 * ConfigMap reference is never secret injection: ConfigMap data is DATA.
 *
 * CREDENTIAL PROTECTION IS STRUCTURAL. Only file, structural locator, key and
 * classification ever leave this oracle. A discovered value is NEVER emitted, and
 * a 64-hex digest of a discovered value is never emitted either.
 *
 * REFUSALS: no Helm chart discovered -> REFUSE; no administrator entry -> REFUSE
 * (nothing established); a Helm chart that cannot be rendered -> REFUSE (the
 * mechanism is unavailable, so nothing is established).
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
const HELM = process.env.VP04C3_HELM ?? "helm"

/** The environment the charts are rendered for. */
const RENDER_ENV = process.env.VP04C3_HELM_ENV ?? "dev"

/** The narrowed predicate scope, emitted in every report. */
const PREDICATE_SCOPE = "KUBERNETES_HELM_DEPLOYMENT_LANES"

/** How an administrator credential's value is actually supplied. */
type ValueClass =
	| "secret_indirection"
	| "empty"
	| "literal"
	/** An ExternalSecret declares the key, but NO workload consumes the Secret. */
	| "unconsumed_secret"
	/** The workload receives the value from a ConfigMap, which is DATA, not a secret. */
	| "configmap_indirection"
	/** The reference cannot be established as genuinely external by this pack. */
	| "unestablished_indirection"

/** Which real configuration mechanism evaluates this input. Helm lanes only (C3). */
type Mechanism = "helm_manifests"

/** One STRUCTURED declaration of a governed key, wherever it appears. */
interface Declaration {
	readonly file: string
	readonly at: string
	readonly key: string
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
 * Classify a HELM VALUES scalar by the path that actually evaluates it.
 *
 * Helm does NOT interpolate `${...}` inside values: values are DATA. A `${VAR}`
 * scalar is therefore rendered VERBATIM into the workload, which makes it a
 * literal credential. Only an explicit secret indirection climbs out of data
 * position, and that is established from the RENDERED manifests by the chain below.
 */
function classifyHelmValuesScalar(scalar: string): ValueClass {
	const value = scalar.trim()
	if (value.length === 0 || value === "~" || value === "null") return "empty"
	// ANY other non-empty scalar in data position reaches the workload as data.
	return "literal"
}
/**
 * Chart directories under `.helm/` that carry their own `Chart.yaml`.
 */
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
				return statSync(path.join(helmRoot, entry)).isDirectory() && existsSync(path.join(helmRoot, entry, "Chart.yaml"))
			} catch {
				return false
			}
		})
		.map((entry) => path.join(".helm", entry))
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

/* ==========================================================================
 * W2 — THE CREDENTIAL-INJECTION CHAIN
 * ======================================================================== */

/** A Secret identity an ExternalSecret will actually create, with its governed keys. */
interface GeneratedSecretRecord {
	readonly externalSecret: string
	readonly secretName: string
	readonly governedKeys: readonly string[]
}

/** One Secret (or ConfigMap) reference a workload actually makes. */
interface ConsumptionRecord {
	readonly workload: string
	readonly referenceName: string
	/** `true` for `envFrom.secretRef` / `env.secretKeyRef`; `false` for ConfigMap refs. */
	readonly secret: boolean
	/** An `envFrom` import covers EVERY key of the referenced object. */
	readonly importsAllKeys: boolean
	readonly keys: readonly string[]
}

/** One governed administrator variable a workload container actually declares. */
interface WorkloadVariable {
	readonly workloadKind: string
	readonly workloadName: string
	readonly key: string
	readonly value: unknown
	readonly valueFrom: unknown
}

/** The outcome of the REAL Helm mechanism for one chart. */
interface RenderResult {
	readonly entries: Declaration[]
	readonly generatedSecrets: GeneratedSecretRecord[]
	readonly consumptions: ConsumptionRecord[]
	readonly rendered: boolean
	readonly detail: string
}

/** The pod-spec containers of a workload document, whatever its kind. */
function readContainers(document: Record<string, unknown>): Array<Record<string, unknown>> {
	const spec = document.spec
	if (spec === null || typeof spec !== "object") return []
	const template = (spec as Record<string, unknown>).template
	const jobTemplate = (spec as Record<string, unknown>).jobTemplate
	let podSpec: unknown
	if (template !== null && template !== undefined && typeof template === "object") {
		podSpec = (template as Record<string, unknown>).spec
	} else if (jobTemplate !== null && jobTemplate !== undefined && typeof jobTemplate === "object") {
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
			generatedSecrets: [],
			consumptions: [],
			rendered: false,
			detail: `${chartRelative} could not be rendered by \`${HELM} template\`: ${last.trim()}`,
		}
	}
	const { documents, unparsed } = parseDocuments(output)
	const entries: Declaration[] = []
	const generatedSecrets: GeneratedSecretRecord[] = []
	const consumptions: ConsumptionRecord[] = []
	const workloadVariables: WorkloadVariable[] = []
	const add = (at: string, key: string, valueClass: ValueClass): void => {
		entries.push({ file: chartRelative, at, key, valueClass, mechanism: "helm_manifests" })
	}
	for (const raw of documents) {
		if (raw === null || typeof raw !== "object") continue
		const document = raw as Record<string, unknown>
		const kind = typeof document.kind === "string" ? document.kind : ""
		const metadata = document.metadata
		const documentName =
			metadata !== null && metadata !== undefined && typeof metadata === "object" && typeof (metadata as Record<string, unknown>).name === "string"
				? String((metadata as Record<string, unknown>).name)
				: ""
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
		/*
		 * A rendered ExternalSecret injects nothing by itself: it defines the IDENTITY
		 * and the KEYS of the Secret it will create. Whether those keys reach the
		 * workload is decided by the chain below — the link C2 assumed.
		 */
		if (kind === "ExternalSecret") {
			const spec = document.spec
			const specRecord = spec !== null && typeof spec === "object" ? (spec as Record<string, unknown>) : {}
			const target = specRecord.target
			const targetName =
				target !== null && target !== undefined && typeof target === "object" && typeof (target as Record<string, unknown>).name === "string"
					? String((target as Record<string, unknown>).name)
					: documentName
			const governedKeys: string[] = []
			if (Array.isArray(specRecord.data)) {
				for (const item of specRecord.data) {
					if (item === null || typeof item !== "object") continue
					const secretKey = (item as Record<string, unknown>).secretKey
					if (typeof secretKey !== "string" || !governedAdministratorKey(secretKey)) continue
					governedKeys.push(secretKey)
				}
			}
			if (governedKeys.length > 0) {
				generatedSecrets.push({ externalSecret: documentName, secretName: targetName, governedKeys })
			}
			continue
		}
		// The workload's ACTUAL references decide whether a Secret is consumed at all.
		for (const container of readContainers(document)) {
			if (Array.isArray(container.envFrom)) {
				for (const item of container.envFrom) {
					if (item === null || typeof item !== "object") continue
					const record = item as Record<string, unknown>
					const secretRef = record.secretRef
					const configMapRef = record.configMapRef
					if (secretRef !== null && secretRef !== undefined && typeof secretRef === "object") {
						const name = (secretRef as Record<string, unknown>).name
						if (typeof name === "string") {
							consumptions.push({ workload: documentName, referenceName: name, secret: true, importsAllKeys: true, keys: [] })
						}
						continue
					}
					if (configMapRef !== null && configMapRef !== undefined && typeof configMapRef === "object") {
						const name = (configMapRef as Record<string, unknown>).name
						if (typeof name === "string") {
							consumptions.push({ workload: documentName, referenceName: name, secret: false, importsAllKeys: true, keys: [] })
						}
					}
				}
			}
			const env = container.env
			if (!Array.isArray(env)) continue
			for (const variable of env) {
				if (variable === null || typeof variable !== "object") continue
				const record = variable as Record<string, unknown>
				const name = record.name
				if (typeof name !== "string" || !governedAdministratorKey(name)) continue
				const valueFrom = record.valueFrom
				workloadVariables.push({
					workloadKind: kind,
					workloadName: documentName,
					key: name,
					value: record.value,
					valueFrom,
				})
				if (valueFrom === null || valueFrom === undefined || typeof valueFrom !== "object") continue
				const secretKeyRef = (valueFrom as Record<string, unknown>).secretKeyRef
				if (secretKeyRef !== null && secretKeyRef !== undefined && typeof secretKeyRef === "object") {
					const reference = secretKeyRef as Record<string, unknown>
					consumptions.push({
						workload: documentName,
						referenceName: typeof reference.name === "string" ? reference.name : "",
						secret: true,
						importsAllKeys: false,
						keys: [typeof reference.key === "string" ? reference.key : ""],
					})
					continue
				}
				const configMapKeyRef = (valueFrom as Record<string, unknown>).configMapKeyRef
				const configMapName =
					configMapKeyRef !== null &&
					configMapKeyRef !== undefined &&
					typeof configMapKeyRef === "object" &&
					typeof (configMapKeyRef as Record<string, unknown>).name === "string"
						? String((configMapKeyRef as Record<string, unknown>).name)
						: ""
				consumptions.push({
					workload: documentName,
					referenceName: configMapName,
					secret: false,
					importsAllKeys: false,
					keys: [],
				})
			}
		}
	}
	/*
	 * LINKS 1-3 — the ExternalSecret's target, the Secret identity it generates and
	 * the workload's ACTUAL Secret reference must compose. Without the third link
	 * the declaration injects nothing, and C2 called that lawful injection.
	 */
	const generatedByName = new Map(generatedSecrets.map((secret) => [secret.secretName, secret]))
	for (const secret of generatedSecrets) {
		for (const key of secret.governedKeys) {
			const at = `rendered:ExternalSecret(${secret.externalSecret}).secretKey.${key}`
			const consumed = consumptions.some(
				(record) =>
					record.secret && record.referenceName === secret.secretName && (record.importsAllKeys || record.keys.includes(key)),
			)
			add(at, key, consumed ? "secret_indirection" : "unconsumed_secret")
		}
	}
	/*
	 * The workload's OWN declaration decides what the process receives. Only a Secret
	 * reference a rendered ExternalSecret actually backs is established as external;
	 * a ConfigMap reference is DATA and never secret injection.
	 */
	for (const variable of workloadVariables) {
		const at = `rendered:${variable.workloadKind}.env.${variable.key}`
		if (variable.valueFrom === null || variable.valueFrom === undefined) {
			add(at, variable.key, classifyHelmValuesScalar(typeof variable.value === "string" ? variable.value : ""))
			continue
		}
		const valueFrom = variable.valueFrom as Record<string, unknown>
		const secretKeyRef = valueFrom.secretKeyRef
		const configMapKeyRef = valueFrom.configMapKeyRef
		if (secretKeyRef !== null && secretKeyRef !== undefined && typeof secretKeyRef === "object") {
			const reference = secretKeyRef as Record<string, unknown>
			const generated = generatedByName.get(typeof reference.name === "string" ? reference.name : "")
			const key = typeof reference.key === "string" ? reference.key : ""
			const established = generated !== undefined && generated.governedKeys.includes(key)
			add(at, variable.key, established ? "secret_indirection" : "unestablished_indirection")
			continue
		}
		if (configMapKeyRef !== null && configMapKeyRef !== undefined && typeof configMapKeyRef === "object") {
			add(at, variable.key, "configmap_indirection")
			continue
		}
		add(at, variable.key, "unestablished_indirection")
	}
	// An unparsable manifest means the effective artifacts were NOT fully
	// established, so the render is reported as not established.
	return {
		entries,
		generatedSecrets,
		consumptions,
		rendered: unparsed === 0,
		detail: `${chartRelative} rendered ${documents.length} manifest(s) and ${generatedSecrets.length} governing ExternalSecret(s)${unparsed === 0 ? "" : `, ${unparsed} unparsed`}`,
	}
}
/** The reason a defective classification fails the proposition. */
function failureReason(valueClass: ValueClass): string {
	switch (valueClass) {
		case "literal":
			return "literal administrator credential"
		case "unconsumed_secret":
			return "an ExternalSecret declares this key, but no workload references the Secret it would generate"
		case "configmap_indirection":
			return "the administrator credential reaches the workload from a ConfigMap, which is DATA and not a secret"
		case "unestablished_indirection":
			return "the Secret reference is not backed by a rendered ExternalSecret, so external supply is not established"
		default:
			return `${valueClass} administrator credential`
	}
}

/** A proposition that cannot be established is REFUSED, never satisfied. */
function refuse(message: string): number {
	process.stderr.write(`REFUSED: ${message}\n`)
	process.stdout.write(
		`${JSON.stringify(
			{ oracle: "keycloak-bootstrap-admin-credential-absent", oracleVersion: "2.2.0", predicateScope: PREDICATE_SCOPE, verdict: "REFUSED", refusal: message },
			null,
			2,
		)}\n`,
	)
	return 2
}

function main(): number {
	const root = process.cwd()
	const charts = discoverCharts(root)
	if (charts.length === 0) {
		return refuse("no Kubernetes Helm chart was discovered in this repository, so no governed deployment lane exists")
	}

	const entries: Declaration[] = []
	const mechanisms: Array<{ chart: string; rendered: boolean; detail: string }> = []
	const injectionChain = {
		generatedSecrets: [] as Array<{ externalSecret: string; secretName: string; governedKeys: readonly string[] }>,
		consumptions: [] as ConsumptionRecord[],
	}
	const unestablished: string[] = []

	// HELM — answered from the RENDERED manifests, which are the effective artifacts.
	for (const chart of charts) {
		const result = renderedEntries(root, chart)
		mechanisms.push({ chart, rendered: result.rendered, detail: result.detail })
		if (!result.rendered) {
			unestablished.push(result.detail)
			continue
		}
		entries.push(...result.entries)
		injectionChain.generatedSecrets.push(...result.generatedSecrets)
		injectionChain.consumptions.push(...result.consumptions)
	}

	if (entries.length === 0 && unestablished.length === 0) {
		return refuse(
			`none of the ${charts.length} Kubernetes Helm chart(s) declares an administrator credential, so nothing is established`,
		)
	}

	// Only an established secret indirection is lawful. Everything else — including a
	// declaration no workload consumes and a ConfigMap reference — is a defect.
	const defective = entries.filter((entry) => entry.valueClass !== "secret_indirection" && entry.valueClass !== "empty")
	const failures = [
		...defective.map((entry) => ({
			file: entry.file,
			at: entry.at,
			key: entry.key,
			mechanism: entry.mechanism,
			classification: entry.valueClass,
			reason: failureReason(entry.valueClass),
		})),
		...unestablished.map((detail) => ({
			file: null,
			at: null,
			key: null,
			mechanism: null,
			classification: null,
			reason: detail,
		})),
	]

	const report = {
		oracle: "keycloak-bootstrap-admin-credential-absent",
		oracleVersion: "2.2.0",
		predicateScope: PREDICATE_SCOPE,
		composeLane: "AUDIT_EVIDENCE_ONLY_OUTSIDE_THE_MANDATORY_CONTRACT",
		mechanism: {
			helm: `\`${HELM} template <chart> --set global.env=${RENDER_ENV}\` — classification from the RENDERED manifests`,
			note: "Helm interpolation is neither implemented nor assumed here: values are DATA, and the rendered artifacts decide",
			injectionChain:
				"ExternalSecret spec.target.name -> generated Secret identity -> the workload's ACTUAL Secret reference (envFrom.secretRef / env.secretKeyRef); all three links must hold (W2)",
		},
		deploymentInputs: { helmCharts: charts },
		mechanisms,
		injectionChain,
		administratorEntries: entries.map((entry) => ({
			file: entry.file,
			at: entry.at,
			key: entry.key,
			valueClass: entry.valueClass,
			mechanism: entry.mechanism,
		})),
		defectiveEntries: failures,
		literalCredentialEntries: defective.filter((entry) => entry.valueClass === "literal").length,
		failures,
		verdict: failures.length === 0 ? "SATISFIED" : "NOT_SATISFIED",
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return failures.length === 0 ? 0 : 1
}

process.exit(main())
