import { SVGProps } from "react"
import type { Environment } from "../../../src/shared/config-types"
import { getEnvironmentColor } from "../utils/environmentColors"

/** Seasonal Cline-- monogram; preserves editor theme and environment colors. */
const ClineLogoSanta = (props: SVGProps<SVGSVGElement> & { environment?: Environment }) => {
	const { environment, ...svgProps } = props
	const fillColor = environment ? getEnvironmentColor(environment) : "var(--vscode-icon-foreground)"

	return (
		<svg height="50" role="img" viewBox="0 0 128 128" width="47" xmlns="http://www.w3.org/2000/svg" {...svgProps}>
			<title>Cline-- festive logo</title>
			<g transform="translate(7 29) scale(.86)">
				<path
					d="M81 20 44.514719 20 17 47.514719 17 80.485281 44.514719 108 81 108 81 96 49.485281 96 29 75.514719 29 52.485281 49.485281 32 81 32Z M50 58 79 58 79 70 50 70Z M83 58 112 58 112 70 83 70Z"
					fill={fillColor}
				/>
			</g>
			<g transform="translate(7 4)">
				<path d="M26 40C26 20 40 7 59 7C76 7 86 15 96 29L84 34C78 25 72 22 65 22L67 42Z" fill="#C83840" />
				<rect fill="white" height="13" rx="6.5" stroke="#D3D7DA" strokeWidth="1" width="52" x="22" y="32" />
				<circle cx="92" cy="33" fill="white" r="8" stroke="#D3D7DA" strokeWidth="1" />
			</g>
		</svg>
	)
}
export default ClineLogoSanta
