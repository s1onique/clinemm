/**
 * ACT-CLINEMM-VP-04-C4 — CORRECTED ORACLE (v2.3.0) for the predicate
 * `keycloak-bootstrap-admin-credential-absent` (Round C finding R8).
 *
 * CONSERVED FROM C3 (v2.2.0), never rewritten away:
 *
 *   - the runtime's EXISTING structured reader (`Bun.YAML.parse`), so quoting, flow
 *     style, nesting and block scalars stay the parser's business (CX-P2-3, CX-P2-4);
 *   - the REAL evaluation path, established by ACTUALLY RENDERING the chart with
 *     `helm template` — Helm values are DATA and `${VAR}` is emitted verbatim;
 *   - the ExternalSecret -> generated Secret identity -> workload Secret reference
 *     chain (C3 W2);
 *   - the narrowed scope: KUBERNETES HELM DEPLOYMENT LANES ONLY (operator
 *     amendment; Compose stays audit evidence outside this contract);
 *   - credential protection: only file, structural locator, key and classification
 *     ever leave this oracle. No value is emitted, and no digest of a value either.
 *
 * ============================================================================
 * C4 — THREE NON-VACUITY DEFECTS IN C3, CORRECTED. All three let C3 answer
 * SATISFIED without the governed administrator keys actually reaching the Keycloak
 * process.
 *
 * CX-P2-5  WORKLOAD CORRELATION WAS CHART-WIDE. C3 accepted the chain when ANY
 *          workload in the chart consumed the generated Secret:
 *          `consumptions.some(record => record.secret && record.referenceName ===
 *          secret.secretName ...)`. A decoy workload — or the chart's own
 *          profiler-watcher Deployment — satisfying that predicate says nothing
 *          about the Keycloak container. The INTENDED KEYCLOAK WORKLOAD/CONTAINER is
 *          now discovered structurally and only ITS consumption establishes
 *          injection. If no Keycloak container is discovered the proposition is
 *          REFUSED: the destination of the injection is not established.
 *
 * CX-P2-6  `envFrom.prefix` WAS IGNORED. Both `envFrom.secretRef` and
 *          `envFrom.configMapRef` accept a `prefix`, and Kubernetes prepends it to
 *          EVERY imported variable name. A prefixed import therefore delivers
 *          `PRE_KC_BOOTSTRAP_ADMIN_PASSWORD`, never the governed key, so the governed
 *          key does not reach the process at all. C3 read `envFrom` as
 *          `importsAllKeys: true` and accepted it as secret injection. The prefix is
 *          now read per import and the EFFECTIVE variable name is computed.
 *
 * CX-P2-7  AN EMPTY DECLARATION WAS VACUOUSLY SATISFYING. C3 excluded `empty` from
 *          the defect set unconditionally:
 *          `entry.valueClass !== "secret_indirection" && entry.valueClass !== "empty"`.
 *          A subject that declared `KC_BOOTSTRAP_ADMIN_PASSWORD: ""` in DATA position
 *          and injected nothing anywhere was therefore SATISFIED with zero real
 *          assertions. An empty declaration is now a defect
 *          (`empty_without_injection`) unless the SAME governed key is established as
 *          injected into the intended Keycloak container.
 *
 * NON-VACUITY REQUIREMENT. The proposition is only satisfied when the governed
 * administrator keys actually REACH the intended container. "Nothing declared" is
 * REFUSED, "declared but unreachable" is NOT_SATISFIED, and only a key that arrives
 * under its governed name from a rendered ExternalSecret-backed Secret is lawful.
 *
 * EFFECTIVE-ENVIRONMENT PRECEDENCE is established, not guessed: Kubernetes applies
 * `envFrom` sources in declaration order (a later source wins for a duplicate key)
 * and `env` entries override `envFrom`. The winning source decides the
 * classification.
 */

import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, statSync } from "node:fs"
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
const HELM = process.env.VP04C4_HELM ?? "helm"

/** The environment the charts are rendered for. */
const RENDER_ENV = process.env.VP04C4_HELM_ENV ?? "dev"

/** The narrowed predicate scope, emitted in every report. */
const PREDICATE_SCOPE = "KUBERNETES_HELM_DEPLOYMENT_LANES"

const ORACLE_ID = "keycloak-bootstrap-admin-credential-absent"
const ORACLE_VERSION = "2.3.0"

/**
 * How an administrator credential's value is actually supplied, decided by the
 * WINNING source for the governed variable name on the intended container.
 */
type ValueClass =
	/** The governed key arrives from a rendered ExternalSecret-backed Secret. */
	| "secret_indirection"
	/** A literal value reaches the container under the governed name. */
	| "literal"
	/** An empty declaration, and the same governed key IS established as injected. */
	| "empty_with_injection"
	/** An empty declaration with NO established injection of that governed key. */
	| "empty_without_injection"
	/** The ExternalSecret declares the key, but the intended container never receives it. */
	| "unconsumed_secret"
	/** The Secret IS imported, but behind an `envFrom.prefix` that renames the key. */
	| "prefixed_import"
	/** The value arrives from a ConfigMap, which is DATA, not a secret. */
	| "configmap_indirection"
	/** The reference cannot be established as genuinely external by this pack. */
	| "unestablished_indirection"

/** One STRUCTURED declaration of a governed key, wherever it appears. */
interface Declaration {
	readonly file: string
	readonly at: string
	readonly key: string
	readonly valueClass: ValueClass
	readonly mechanism: "helm_manifests"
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
 * Classify a scalar that reaches the container as DATA. Helm does NOT interpolate
 * `${...}` inside values, so any non-empty scalar rendered into DATA position is a
 * literal credential. Whether an EMPTY declaration is a defect is decided later, by
 * whether the same governed key is separately injected (CX-P2-7).
 */
function classifyDataScalar(scalar: unknown): "empty" | "literal" {
	const value = typeof scalar === "string" ? scalar : scalar === null || scalar === undefined ? "" : String(scalar)
	const trimmed = value.trim()
	if (trimmed.length === 0 || trimmed === "~" || trimmed === "null") return "empty"
	return "literal"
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
 * THE INTENDED KEYCLOAK WORKLOAD/CONTAINER (C4, CX-P2-5)
 * ======================================================================== */

/** One pod-spec container of one rendered workload. */
interface ContainerRecord {
	readonly workloadKind: string
	readonly workloadName: string
	readonly containerName: string
	readonly image: string
	readonly document: Record<string, unknown>
	readonly container: Record<string, unknown>
}

/** The pod-spec containers of a workload document, whatever its kind. */
function readContainerRecords(document: Record<string, unknown>): ContainerRecord[] {
	const kind = typeof document.kind === "string" ? document.kind : ""
	const metadata = document.metadata
	const name =
		metadata !== null && metadata !== undefined && typeof metadata === "object" && typeof (metadata as Record<string, unknown>).name === "string"
			? String((metadata as Record<string, unknown>).name)
			: ""
	const spec = document.spec
	if (spec === null || typeof spec !== "object") return []
	const specRecord = spec as Record<string, unknown>
	let podSpec: unknown
	const template = specRecord.template
	const jobTemplate = specRecord.jobTemplate
	if (template !== null && template !== undefined && typeof template === "object") {
		podSpec = (template as Record<string, unknown>).spec
	} else if (jobTemplate !== null && jobTemplate !== undefined && typeof jobTemplate === "object") {
		const inner = (jobTemplate as Record<string, unknown>).spec
		if (inner !== null && inner !== undefined && typeof inner === "object") {
			const innerTemplate = (inner as Record<string, unknown>).template
			if (innerTemplate !== null && innerTemplate !== undefined && typeof innerTemplate === "object") {
				podSpec = (innerTemplate as Record<string, unknown>).spec
			}
		}
	}
	if (podSpec === null || podSpec === undefined || typeof podSpec !== "object") return []
	const containers = (podSpec as Record<string, unknown>).containers
	if (!Array.isArray(containers)) return []
	return containers
		.filter((item): item is Record<string, unknown> => item !== null && typeof item === "object")
		.map((container) => ({
			workloadKind: kind,
			workloadName: name,
			containerName: typeof container.name === "string" ? container.name : "",
			image: typeof container.image === "string" ? container.image : "",
			document,
			container,
		}))
}

/** The image repository basename, without tag or digest. */
function imageRepositoryBasename(image: string): string {
	const withoutDigest = image.split("@")[0] ?? ""
	const lastSlash = withoutDigest.lastIndexOf("/")
	const lastSegment = lastSlash >= 0 ? withoutDigest.slice(lastSlash + 1) : withoutDigest
	return (lastSegment.split(":")[0] ?? "").trim().toLowerCase()
}

/**
 * THE INTENDED KEYCLOAK CONTAINER — established structurally, never by matching a
 * provider/config string. Two independent structural signals are accepted: the
 * container runs a Keycloak server image (repository basename `keycloak` /
 * `keycloak-*`), or the container is the conventional Keycloak server container
 * named `keycloak`. A subject with neither signal is REFUSED, so the injection
 * destination is never guessed.
 */
function intendedKeycloakSignal(container: ContainerRecord): string | null {
	const basename = imageRepositoryBasename(container.image)
	if (basename === "keycloak" || basename.startsWith("keycloak-")) {
		return `image repository basename "${basename}"`
	}
	if (container.containerName.trim().toLowerCase() === "keycloak") {
		return `container name "${container.containerName}"`
	}
	return null
}

/* ==========================================================================
 * THE CREDENTIAL-INJECTION CHAIN (conserved from C3) + envFrom.prefix (C4)
 * ======================================================================== */

/** A Secret identity an ExternalSecret will actually create, with its governed keys. */
interface GeneratedSecretRecord {
	readonly externalSecret: string
	readonly secretName: string
	readonly governedKeys: readonly string[]
}

/** One `envFrom` import a container actually makes, including its prefix (CX-P2-6). */
interface ImportRecord {
	readonly workloadKind: string
	readonly workloadName: string
	readonly containerName: string
	readonly intendedKeycloakContainer: boolean
	readonly referenceName: string
	/** `true` for `secretRef`; `false` for `configMapRef`. */
	readonly secret: boolean
	/** Kubernetes `envFrom[].prefix`: EVERY imported variable name is renamed with it. */
	readonly prefix: string
}

/** One governed variable the effective environment actually assigns. */
interface Assignment {
	readonly key: string
	readonly valueClass: ValueClass
	readonly container: string
	readonly source: string
	/** The imported object name that assigned it, when there is one. */
	readonly referenceName: string
}

/** The intended Keycloak container, with the structural signal that identified it. */
interface IntendedContainer {
	readonly workloadKind: string
	readonly workloadName: string
	readonly containerName: string
	readonly image: string
	readonly signal: string
}

/** The outcome of the REAL Helm mechanism for one chart. */
interface ChartAnalysis {
	readonly chart: string
	readonly entries: Declaration[]
	readonly generatedSecrets: GeneratedSecretRecord[]
	readonly imports: ImportRecord[]
	readonly intendedContainers: IntendedContainer[]
	readonly assignments: Assignment[]
	readonly rendered: boolean
	readonly detail: string
}

/** Read one `envFrom` entry's reference name and `prefix` (C4, CX-P2-6). */
function readImport(
	item: unknown,
): { referenceName: string; secret: boolean; prefix: string } | null {
	if (item === null || typeof item !== "object") return null
	const record = item as Record<string, unknown>
	const prefix = typeof record.prefix === "string" ? record.prefix : ""
	const secretRef = record.secretRef
	if (secretRef !== null && secretRef !== undefined && typeof secretRef === "object") {
		const name = (secretRef as Record<string, unknown>).name
		return { referenceName: typeof name === "string" ? name : "", secret: true, prefix }
	}
	const configMapRef = record.configMapRef
	if (configMapRef !== null && configMapRef !== undefined && typeof configMapRef === "object") {
		const name = (configMapRef as Record<string, unknown>).name
		return { referenceName: typeof name === "string" ? name : "", secret: false, prefix }
	}
	return null
}

/**
 * THE ACTUAL HELM MECHANISM, per chart. `helm template` produces the manifests the
 * cluster receives, so a governed value that lands in DATA position is a LITERAL
 * credential however it was spelled in `values.yaml`. THIS is what establishes the
 * evaluation path instead of assuming it.
 */
function analyseChart(root: string, chartRelative: string): ChartAnalysis {
	const empty = (detail: string): ChartAnalysis => ({
		chart: chartRelative,
		entries: [],
		generatedSecrets: [],
		imports: [],
		intendedContainers: [],
		assignments: [],
		rendered: false,
		detail,
	})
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
		return empty(`${chartRelative} could not be rendered by \`${HELM} template\`: ${last.trim()}`)
	}
	const { documents, unparsed } = parseDocuments(output)
	if (unparsed > 0) {
		return empty(`${chartRelative} rendered ${unparsed} manifest(s) the structured reader could not parse`)
	}

	const generatedSecrets: GeneratedSecretRecord[] = []
	const configMapData = new Map<string, Record<string, unknown>>()
	const containers: ContainerRecord[] = []
	for (const raw of documents) {
		if (raw === null || typeof raw !== "object") continue
		const document = raw as Record<string, unknown>
		const kind = typeof document.kind === "string" ? document.kind : ""
		const metadata = document.metadata
		const documentName =
			metadata !== null && metadata !== undefined && typeof metadata === "object" && typeof (metadata as Record<string, unknown>).name === "string"
				? String((metadata as Record<string, unknown>).name)
				: ""
		if (kind === "ConfigMap") {
			const data = document.data
			if (data !== null && data !== undefined && typeof data === "object" && !Array.isArray(data)) {
				configMapData.set(documentName, data as Record<string, unknown>)
			}
			continue
		}
		/*
		 * A rendered ExternalSecret injects nothing by itself: it defines the IDENTITY
		 * and the KEYS of the Secret it will create. Whether those keys reach the
		 * intended container is decided by the chain below.
		 */
		if (kind === "ExternalSecret") {
			const spec = document.spec
			const specRecord = spec !== null && spec !== undefined && typeof spec === "object" ? (spec as Record<string, unknown>) : {}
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
					if (!governedKeys.includes(secretKey)) governedKeys.push(secretKey)
				}
			}
			if (governedKeys.length > 0) {
				generatedSecrets.push({ externalSecret: documentName, secretName: targetName, governedKeys })
			}
			continue
		}
		containers.push(...readContainerRecords(document))
	}
	const generatedByName = new Map(generatedSecrets.map((secret) => [secret.secretName, secret]))

	/* THE INTENDED KEYCLOAK CONTAINERS — the ONLY lawful injection destination (CX-P2-5). */
	const intendedContainers: IntendedContainer[] = []
	for (const container of containers) {
		const signal = intendedKeycloakSignal(container)
		if (signal === null) continue
		intendedContainers.push({
			workloadKind: container.workloadKind,
			workloadName: container.workloadName,
			containerName: container.containerName,
			image: container.image,
			signal,
		})
	}
	const intendedIds = new Set(intendedContainers.map((entry) => `${entry.workloadKind}/${entry.workloadName}/${entry.containerName}`))

	const entries: Declaration[] = []
	const imports: ImportRecord[] = []
	const add = (at: string, key: string, valueClass: ValueClass): void => {
		entries.push({ file: chartRelative, at, key, valueClass, mechanism: "helm_manifests" })
	}

	/* THE EFFECTIVE ENVIRONMENT of the intended containers, in Kubernetes precedence. */
	const assignments = new Map<string, Assignment>()
	const setAssignment = (containerName: string, assignment: Assignment): void => {
		assignments.set(`${containerName}\u0000${assignment.key}`, assignment)
	}
	for (const container of containers) {
		if (!intendedIds.has(`${container.workloadKind}/${container.workloadName}/${container.containerName}`)) continue
		const envFrom = container.container.envFrom
		if (Array.isArray(envFrom)) {
			for (const item of envFrom) {
				const parsed = readImport(item)
				if (parsed === null) continue
				imports.push({
					workloadKind: container.workloadKind,
					workloadName: container.workloadName,
					containerName: container.containerName,
					intendedKeycloakContainer: true,
					referenceName: parsed.referenceName,
					secret: parsed.secret,
					prefix: parsed.prefix,
				})
				if (parsed.secret) {
					const generated = generatedByName.get(parsed.referenceName)
					if (generated === undefined) continue
					for (const key of generated.governedKeys) {
						/* CX-P2-6: a non-empty prefix renames EVERY imported key, so the
						 * governed key never arrives under its governed name. */
						if (parsed.prefix.length > 0) continue
						setAssignment(container.containerName, {
							key,
							valueClass: "secret_indirection",
							container: container.containerName,
							source: `envFrom.secretRef(${parsed.referenceName})`,
							referenceName: parsed.referenceName,
						})
					}
					continue
				}
				const data = configMapData.get(parsed.referenceName) ?? {}
				for (const key of Object.keys(data)) {
					if (!governedAdministratorKey(key)) continue
					if (parsed.prefix.length > 0) continue
					setAssignment(container.containerName, {
						key,
						valueClass: "configmap_indirection",
						container: container.containerName,
						source: `envFrom.configMapRef(${parsed.referenceName})`,
						referenceName: parsed.referenceName,
					})
				}
			}
		}
		/* `env` entries override `envFrom` entirely. */
		const env = container.container.env
		if (!Array.isArray(env)) continue
		for (const variable of env) {
			if (variable === null || typeof variable !== "object") continue
			const record = variable as Record<string, unknown>
			const name = record.name
			if (typeof name !== "string" || !governedAdministratorKey(name)) continue
			const valueFrom = record.valueFrom
			if (valueFrom !== null && valueFrom !== undefined && typeof valueFrom === "object") {
				const secretKeyRef = (valueFrom as Record<string, unknown>).secretKeyRef
				if (secretKeyRef !== null && secretKeyRef !== undefined && typeof secretKeyRef === "object") {
					const reference = secretKeyRef as Record<string, unknown>
					const referenceName = typeof reference.name === "string" ? reference.name : ""
					const referenceKey = typeof reference.key === "string" ? reference.key : ""
					const generated = generatedByName.get(referenceName)
					// The VALUE is the governed credential only when the projected key IS the
					// governed key; a differently named projection supplies something else.
					const established = generated !== undefined && referenceKey === name && generated.governedKeys.includes(name)
					setAssignment(container.containerName, {
						key: name,
						valueClass: established ? "secret_indirection" : "unestablished_indirection",
						container: container.containerName,
						source: `env.secretKeyRef(${referenceName}/${referenceKey})`,
						referenceName,
					})
					continue
				}
				const configMapKeyRef = (valueFrom as Record<string, unknown>).configMapKeyRef
				setAssignment(container.containerName, {
					key: name,
					valueClass:
						configMapKeyRef !== null && configMapKeyRef !== undefined && typeof configMapKeyRef === "object"
							? "configmap_indirection"
							: "unestablished_indirection",
					container: container.containerName,
					source: "env.valueFrom",
					referenceName:
						configMapKeyRef !== null && configMapKeyRef !== undefined && typeof configMapKeyRef === "object"
							? String((configMapKeyRef as Record<string, unknown>).name ?? "")
							: "",
				})
				continue
			}
			/* A plain `env` value overrides every `envFrom` import: DATA wins. */
			const scalar = classifyDataScalar(record.value)
			setAssignment(container.containerName, {
				key: name,
				valueClass: scalar === "literal" ? "literal" : "empty_without_injection",
				container: container.containerName,
				source: "env.value",
				referenceName: "",
			})
		}
	}

	/*
	 * DATA declarations. Every governed ConfigMap entry is a declaration in effective
	 * deployment inputs, and every intended-container `env` value is one too. CX-P2-7:
	 * an EMPTY declaration is lawful only where the SAME governed key is genuinely
	 * injected into the intended container.
	 */
	const secretAssignments = [...assignments.values()].filter(
		(assignment) => assignment.valueClass === "secret_indirection",
	)
	const establishedKeys = new Set(secretAssignments.map((assignment) => assignment.key))
	for (const [configMapName, data] of configMapData) {
		for (const [key, value] of Object.entries(data)) {
			if (!governedAdministratorKey(key)) continue
			const at = `rendered:ConfigMap(${configMapName}).data.${key}`
			if (classifyDataScalar(value) === "literal") {
				add(at, key, "literal")
				continue
			}
			add(at, key, establishedKeys.has(key) ? "empty_with_injection" : "empty_without_injection")
		}
	}
	for (const assignment of assignments.values()) {
		/* `envFrom` imports are recorded on the import surface and through the
		 * ExternalSecret chain below; only the container's OWN `env` entries are
		 * declarations here. */
		if (!assignment.source.startsWith("env.")) continue
		add(`rendered:${assignment.container}.env.${assignment.key}`, assignment.key, assignment.valueClass)
	}

	/*
	 * THE EXTERNAL SECRET CHAIN (conserved from C3, correlated to the INTENDED
	 * container by CX-P2-5). A generated key is lawful only when THAT identity's key
	 * arrives on the intended container's effective environment.
	 */
	for (const secret of generatedSecrets) {
		for (const key of secret.governedKeys) {
			const at = `rendered:ExternalSecret(${secret.externalSecret}).secretKey.${key}`
			const reaches = secretAssignments.some(
				(assignment) => assignment.key === key && assignment.referenceName === secret.secretName,
			)
			if (reaches) {
				add(at, key, "secret_indirection")
				continue
			}
			const prefixed = imports.some(
				(entry) =>
					entry.intendedKeycloakContainer &&
					entry.secret &&
					entry.referenceName === secret.secretName &&
					entry.prefix.length > 0,
			)
			add(at, key, prefixed ? "prefixed_import" : "unconsumed_secret")
		}
	}

	return {
		chart: chartRelative,
		entries,
		generatedSecrets,
		imports,
		intendedContainers,
		assignments: [...assignments.values()],
		rendered: true,
		detail: `${chartRelative} rendered ${documents.length} manifest(s), ${generatedSecrets.length} governing ExternalSecret(s), ${intendedContainers.length} intended Keycloak container(s)`,
	}
}

/** The reason a defective classification fails the proposition. */
function failureReason(valueClass: ValueClass): string {
	switch (valueClass) {
		case "literal":
			return "literal administrator credential in effective deployment inputs"
		case "empty_without_injection":
			return "an empty administrator declaration with NO established injection of that governed key"
		case "unconsumed_secret":
			return "an ExternalSecret declares this key, but the intended Keycloak container never receives it"
		case "prefixed_import":
			return "the Secret is imported behind an envFrom.prefix, so the governed key never arrives under its governed name"
		case "configmap_indirection":
			return "the administrator credential reaches the workload from a ConfigMap, which is DATA and not a secret"
		case "unestablished_indirection":
			return "the Secret reference is not backed by a rendered ExternalSecret, so external supply is not established"
		case "empty_with_injection":
		case "secret_indirection":
			return "lawful"
	}
}

function main(): number {
	const root = process.cwd()
	const charts = discoverCharts(root)
	if (charts.length === 0) {
		return refuse("no Kubernetes Helm chart was discovered in this repository, so no governed deployment lane exists")
	}

	const analyses: ChartAnalysis[] = []
	const unestablished: string[] = []
	for (const chart of charts) {
		const analysis = analyseChart(root, chart)
		analyses.push(analysis)
		if (!analysis.rendered) unestablished.push(analysis.detail)
	}
	/* FAIL CLOSED: a governed lane that cannot be established establishes nothing. */
	if (unestablished.length > 0) {
		return refuse(`a governed Helm lane could not be established: ${unestablished.join("; ")}`)
	}

	const entries = analyses.flatMap((analysis) => analysis.entries)
	if (entries.length === 0) {
		return refuse(
			`none of the ${charts.length} Kubernetes Helm chart(s) declares an administrator credential, so nothing is established`,
		)
	}

	/*
	 * CX-P2-5 — THE INJECTION DESTINATION MUST BE THE ACTUAL INTENDED KEYCLOAK
	 * WORKLOAD/CONTAINER. If it cannot be identified, nothing is established.
	 */
	const intendedContainers = analyses.flatMap((analysis) =>
		analysis.intendedContainers.map((container) => ({ chart: analysis.chart, ...container })),
	)
	if (intendedContainers.length === 0) {
		return refuse(
			"no intended Keycloak workload/container could be identified from the rendered manifests, so the injection destination is not established",
		)
	}

	// Only an established secret indirection (or an empty declaration whose governed
	// key IS established as injected) is lawful. Everything else is a defect.
	const lawful: ReadonlySet<ValueClass> = new Set<ValueClass>(["secret_indirection", "empty_with_injection"])
	const defective = entries.filter((entry) => !lawful.has(entry.valueClass))
	const failures = defective.map((entry) => ({
		file: entry.file,
		at: entry.at,
		key: entry.key,
		mechanism: entry.mechanism,
		classification: entry.valueClass,
		reason: failureReason(entry.valueClass),
	}))

	const report = {
		oracle: ORACLE_ID,
		oracleVersion: ORACLE_VERSION,
		predicateScope: PREDICATE_SCOPE,
		composeLane: "AUDIT_EVIDENCE_ONLY_OUTSIDE_THE_MANDATORY_CONTRACT",
		mechanism: {
			helm: `\`${HELM} template <chart> --set global.env=${RENDER_ENV}\` — classification from the RENDERED manifests`,
			note: "Helm interpolation is neither implemented nor assumed here: values are DATA, and the rendered artifacts decide",
			injectionDestination:
				"the INTENDED Keycloak workload/container, identified structurally (Keycloak server image repository, or the conventional `keycloak` container); no other workload can establish injection (CX-P2-5)",
			injectionChain:
				"ExternalSecret spec.target.name -> generated Secret identity -> the intended container's ACTUAL Secret reference consuming the KEY (CX-P2-6: an envFrom.prefix renames every imported variable, so a prefixed import never delivers the governed name)",
			precedence:
				"envFrom sources apply in declaration order (a later source wins) and `env` entries override `envFrom`; the winning source decides the classification",
			nonVacuity:
				"an empty declaration (CX-P2-7) and a declaration no intended container receives are DEFECTS, never a vacuous satisfaction",
		},
		deploymentInputs: { helmCharts: charts },
		mechanisms: analyses.map((analysis) => ({ chart: analysis.chart, rendered: analysis.rendered, detail: analysis.detail })),
		intendedContainers,
		injectionChain: {
			generatedSecrets: analyses.flatMap((analysis) => analysis.generatedSecrets),
			imports: analyses.flatMap((analysis) => analysis.imports),
			effectiveEnvironment: analyses.flatMap((analysis) =>
				analysis.assignments.map((assignment) => ({
					container: assignment.container,
					key: assignment.key,
					source: assignment.source,
					valueClass: assignment.valueClass,
				})),
			),
		},
		administratorEntries: entries.map((entry) => ({
			file: entry.file,
			at: entry.at,
			key: entry.key,
			valueClass: entry.valueClass,
			mechanism: entry.mechanism,
		})),
		defectiveEntries: failures,
		literalCredentialEntries: defective.filter((entry) => entry.valueClass === "literal").length,
		establishedKeys: [...new Set(entries.filter((entry) => lawful.has(entry.valueClass)).map((entry) => entry.key))].filter(
			(key) => entries.some((entry) => entry.key === key && entry.valueClass === "secret_indirection"),
		),
		failures,
		verdict: failures.length === 0 ? "SATISFIED" : "NOT_SATISFIED",
	}
	process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
	return failures.length === 0 ? 0 : 1
}

process.exit(main())
