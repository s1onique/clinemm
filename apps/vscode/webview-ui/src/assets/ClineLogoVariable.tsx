import { SVGProps } from "react"
import type { Environment } from "../../../src/shared/config-types"
import { getEnvironmentColor } from "../utils/environmentColors"

/** Cline-- monogram with editor theme and deployment-environment colors. */
const ClineLogoVariable = (props: SVGProps<SVGSVGElement> & { environment?: Environment }) => {
	const { environment, ...svgProps } = props
	const fillColor = environment ? getEnvironmentColor(environment) : "var(--vscode-icon-foreground)"

	return (
		<svg fill="none" height="50" role="img" viewBox="0 0 128 128" width="50" xmlns="http://www.w3.org/2000/svg" {...svgProps}>
			<title>Cline--</title>
			<path
				d="M81 20 44.514719 20 17 47.514719 17 80.485281 44.514719 108 81 108 81 96 49.485281 96 29 75.514719 29 52.485281 49.485281 32 81 32Z M50 58 79 58 79 70 50 70Z M83 58 112 58 112 70 83 70Z"
				fill={fillColor}
			/>
		</svg>
	)
}
export default ClineLogoVariable
