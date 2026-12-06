/**
 * ACT-CLINEMM-HEP-TRUSTED-POLICY-HOST-01 — public surface of the reusable
 * trusted policy host.
 *
 * Nothing in this package is attached to a production code path by this ACT.
 * The package is the reusable host; production attachment remains pending.
 */
export {
	createAdmissionRecord,
	scanAdmissionRegistry,
	validateAdmissionRecordShape,
	verifyAdmission,
	type AdmissionAuthority,
	type AdmissionRecord,
	type AdmissionRegistry,
	type AdmissionVerdict,
} from "./admission"

export {
	APPROVED_SUBJECT_MANIFEST_VERSION,
	readApprovedSubjectManifest,
	readApprovedSubjectReceipt,
	receiptIdentityOf,
	subjectDigest,
	verifyApprovedSubject,
	type ApprovedSubjectLiveIdentities,
	type ApprovedSubjectManifest,
	type ApprovedSubjectReceipt,
	type ApprovedSubjectRejectionReason,
	type ApprovedSubjectVerdict,
} from "./approved-subject"

export {
	TrustedPolicyHost,
	type Disposition,
	type DomainOutcome,
	type HostDecision,
	type HostDecisionValue,
	type InvocationIdentity,
	type PolicyHostOptions,
	runDomainThroughHost,
	scopeKeyOf,
} from "./host"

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
	canaryScriptPath,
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
	computeEvaluatorExecutableIdentity,
	defaultWorkerPath,
	type ArtifactClosureEntry,
	type EvaluatorArtifactIdentity,
	type EvaluatorExecutableIdentity,
} from "./artifacts"

export {
	compareCapabilitySurfaces,
	DECLARED_CEL_CAPABILITY_SURFACE,
	ENABLED_CEL_FEATURES,
	ENABLED_CEL_FUNCTIONS,
	type CelCapabilitySurface,
} from "./capabilities"

export {
	PRODUCTION_DOMAIN,
	deriveProductionIncumbent,
	guardProductionDecision,
	isMandatoryProductionCompaction,
	productionDomainStateId,
	productionInvariantContractIdentity,
	productionVerificationDomainIdentity,
	type ProductionCompactionMode,
	type ProductionCompactionState,
	type ProductionDecision,
} from "./production"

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
	TWL_ADVISORY_VOCABULARY,
	TWL_ALLOCATION_DOMAIN,
	TWL_INCUMBENT,
	guardTwlAllocationDecision,
	twlAllocationDomainStateId,
	twlAllocationInvariantContractIdentity,
	twlAllocationVerificationDomainIdentity,
	type TwlAdvisory,
	type TwlAllocationState,
	type TwlInvariantVerdict,
} from "./twl-allocation"

export {
	probeHeapCapEnforcement,
	workerScriptPath,
	workerScriptBytes,
	type HeapEnforcementResult,
} from "./heap"
