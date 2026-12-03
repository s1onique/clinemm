/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — public surface of the reusable
 * trusted policy host.
 *
 * Nothing in this package is attached to a production code path by this ACT.
 * The package is the reusable host; production attachment remains pending.
 */
export {
	BoundedEvaluatorTransport,
	CONTRACT_VERSION,
	DEFAULT_LIMITS,
	OUTPUT_ENUM,
	sanitizedEnv,
	schemaDigest,
	schemaFor,
	contractIdentity,
	resolveNodeBinary,
	validateInput,
	validateOutput,
	WORKER_HEAP_CAP_MB,
	type CompileOutcome,
	type EvaluateOutcome,
	type ExecutionLimits,
	type HookId,
	type InputValidation,
	type OutputType,
	type TransportChildRecord,
	type TransportFailureReason,
} from "./transport"

export {
	CANARY_SCRIPT_PATH,
	ISOLATION_DIMENSIONS,
	buildSandboxProfile,
	detectMechanisms,
	nodePermissionFlags,
	runCapabilityExperiment,
	sandboxCommand,
	SANDBOX_BINARY,
	type CapabilityExperiment,
	type CanaryResult,
	type IsolationDimension,
	type MechanismAvailability,
	type SandboxSpec,
} from "./isolation"

export {
	computeEvaluatorArtifactIdentity,
	type ArtifactClosureEntry,
	type EvaluatorArtifactIdentity,
} from "./artifacts"

export {
	ENUMERATE_DOMAIN,
	INCUMBENT_DECISION,
	domainStateId,
	guardDecision,
	invariantContractIdentity,
	isMandatoryCompaction,
	verificationDomainIdentity,
	type CompactionDecision,
	type CompactionState,
	type InvariantVerdict,
} from "./invariants"

export {
	probeHeapCapEnforcement,
	WORKER_SCRIPT_PATH,
	workerScriptBytes,
	type HeapEnforcementResult,
} from "./heap"
