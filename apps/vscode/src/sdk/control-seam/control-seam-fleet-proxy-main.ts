/**
 * ACT-CLINEMM-LRI-01-MULTI-INSTANCE-DISCOVERY-AND-INSPECTION-01
 *
 * ENTRY POINT for the FLEET stdio MCP surface.
 *
 * ONE registration serves the whole fleet — register this ONCE, then every
 * ClineMM host that is enrolled publishes its own incarnation endpoint and
 * is discovered automatically:
 *
 *   {
 *     "mcpServers": {
 *       "clinemm-fleet": {
 *         "command": "bun",
 *         "args": ["<repo>/apps/vscode/src/sdk/control-seam/control-seam-fleet-proxy-main.ts"],
 *         "env": { "CLINEMM_RUNTIME_PROFILE": "dogfood" }
 *       }
 *     }
 *   }
 *
 * The INCUMBENT single-instance worker entry point
 * (`control-seam-proxy-main.ts`) is untouched and keeps its own pinned
 * behaviour, so an explicitly configured legacy worker and the fleet
 * surface can be registered side by side.
 *
 * NOTHING IS EVER WRITTEN TO STDOUT EXCEPT THE MCP PROTOCOL.
 */

import { runControlSeamFleetProxy } from "./control-seam-fleet-proxy"

void runControlSeamFleetProxy().catch(() => {
	// Fail closed and quiet: a proxy that cannot start must not leave a
	// partial protocol stream on stdout. The exit code is the only signal.
	process.exit(1)
})
