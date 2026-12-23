import { isDogfoodFeatureEnabled, DOGFOOD_FEATURE_REGISTRY } from "../apps/vscode/src/sdk/dogfood-feature-profile"
import { applyDogfoodFeatureActivationProfile, resolveRepositoryInspectionEnabled } from "../apps/vscode/src/sdk/dogfood-feature-activation"
const dogfoodEnv = { CLINEMM_RUNTIME_PROFILE: "dogfood" } as NodeJS.ProcessEnv
const entry = DOGFOOD_FEATURE_REGISTRY.find((e) => e.id === "repository-inspection")!
console.log("REGISTRY", JSON.stringify({ id: entry.id, classification: entry.classification, behaviour: entry.behaviour, authorityImpact: entry.authorityImpact, stableDefault: entry.stableDefault, dogfoodDefault: entry.dogfoodDefault, overrideEnvVar: entry.overrideEnvVar }))
console.log("IS_ENABLED_DOGFOOD_DEFAULT", isDogfoodFeatureEnabled("repository-inspection", dogfoodEnv, "dogfood"))
const state = applyDogfoodFeatureActivationProfile(dogfoodEnv)
console.log("EFFECTIVE_REPOSITORY_INSPECTION", state.repositoryInspection, "profile", state.profile, "resolveEnabled", resolveRepositoryInspectionEnabled())
const stable = applyDogfoodFeatureActivationProfile({} as NodeJS.ProcessEnv)
console.log("STABLE_REPOSITORY_INSPECTION", stable.repositoryInspection, "profile", stable.profile)
