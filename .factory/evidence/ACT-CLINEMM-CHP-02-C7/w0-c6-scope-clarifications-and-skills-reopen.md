# W0 — C6 scope clarifications and skills reopen (fix-forward, no C6 rerun)

C6 evidence was preserved byte-for-byte (16/16 OK). No C6 P0 appeared; the clarifications below are
nonblocking scope/lineage refinements applied to the existing C6 rows (no comparison/intent change).

## agent.mcp.resources — unchanged
Client-level list/read support is not proof of model-facing resource/prompt/instruction exposure.
The PARTIAL_OVERLAP comparison and ADAPT intent are preserved with the existing scope-honest wording;
no new pinned evidence warranted a change.

## agent.plan — narrowed scope (text appended)
Enforced restriction scoped to the actual host/mode and recognized mutation routes (plan-mode
command-guard beforeTool hook on run_commands + structured tool-permission seam). Universal
read-only behavior across every host and tool is explicitly NOT claimed. PARTIAL_OVERLAP / KEEP unchanged.

## agent.plugin — narrowed scope (text appended)
Worker and subprocess lifecycle paths are execution-mode plumbing; they are not proof of a uniformly
enforced plugin policy or runtime isolation across every host. PARTIAL_OVERLAP / KEEP unchanged.

## agent.skills — reopen narrowed with exact pinned spans
Prior review pointed at sdk/packages/core/src/extensions/tools/definitions.ts (blob
12317d03606cc4b1afdf9886462d8b04d95663e3) and runtime-builder.ts (blob
8249120909a592620481814bef3bc67ef5203719). Resolved at pin clinemm-current 20a7e051:
- definitions.ts createSkillsTool L1324-1374: `execute` (L1345) validates input with validateWithZod and
  calls executor(skill, args || undefined, context) under withTimeout(timeoutMs, 'Skills operation timed
  out after ...ms'); description getter appends configured non-disabled skill ids.
- registration: definitions.ts L1553-1555 `if (enableSkills && executors.skills) tools.push(createSkillsTool(
  executors.skills, config))`; enableSkills set from !!skillsExecutor in the tool catalog builder (L192).
- runtime-builder.ts: L192/L197 skills executor enablement; L554-594 config skills service (userInstructionService
  hasConfiguredSkills at L576, allowedSkillNames at L594); L737-740 agent.skills gating.
Remaining reopen (narrowed): only the SkillsExecutorWithMetadata implementation that resolves configured
skill content/activation at call time was not traced to a defining line. No universal skill-permission
claim. PARTIAL_OVERLAP / KEEP unchanged.
