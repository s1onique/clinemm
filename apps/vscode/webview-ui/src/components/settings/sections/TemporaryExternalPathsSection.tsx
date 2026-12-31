/**
 * ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01
 *
 * Settings UI surface for the temporary external path authority
 * exception to R0 workspace path authority.
 *
 * Contract:
 *   - User enables a list of { path, expiresAt } entries.
 *   - `expiresAt` is an absolute ISO-8601 timestamp (NOT a relative
 *     duration). The UI persists `now + chosenDuration` so five
 *     Codium instances reading the same persisted list converge on
 *     the same absolute expiry.
 *   - 24h hard ceiling. The UI clamps `expiresAt = now + min(d, 24h)`.
 *   - Default duration: 4h (shorter than the ceiling).
 *   - One-click preset: "Allow /private/tmp for 24h".
 */

import type { TemporaryExternalPathAuthority } from "@cline/core"
import { VSCodeButton, VSCodeTextField } from "@vscode/webview-ui-toolkit/react"
import { memo, type ReactNode, useCallback, useMemo, useState } from "react"
import { useExtensionState } from "@/context/ExtensionStateContext"
import Section from "../Section"
import { updateSetting } from "../utils/settingsHandlers"

interface TemporaryExternalPathsSectionProps {
	renderSectionHeader: (tabId: string) => ReactNode
}

const HOUR_MS = 60 * 60 * 1000
const MAX_DURATION_HOURS = 24
const DEFAULT_DURATION_HOURS = 4

function durationHoursToExpiresAt(hours: number): string {
	return new Date(Date.now() + hours * HOUR_MS).toISOString()
}

/**
 * Render the relative time until `expiresAt`. Returns `{ text, expired }`
 * so the caller can branch on the expired state.
 *
 * CORRECTION01: also returns `expired: true` for unparseable timestamps
 * so the UI can show "Expired" rather than "expires in NaN".
 */
function formatRemainingHours(expiresAt: string): { text: string; expired: boolean } {
	const expiryMs = Date.parse(expiresAt)
	if (Number.isNaN(expiryMs)) return { text: "expired", expired: true }
	const remainingMs = expiryMs - Date.now()
	if (remainingMs <= 0) return { text: "expired", expired: true }
	const totalMinutes = Math.floor(remainingMs / 60_000)
	const hours = Math.floor(totalMinutes / 60)
	const minutes = totalMinutes % 60
	if (hours === 0) return { text: `${minutes}m`, expired: false }
	return { text: `${hours}h ${minutes}m`, expired: false }
}

const TemporaryExternalPathsSection = ({ renderSectionHeader }: TemporaryExternalPathsSectionProps) => {
	const { clinemmTemporaryExternalPathAuthorities = [], clinemmAlwaysAllowPrivateTmpR0 = false } = useExtensionState()
	const entries = useMemo(() => clinemmTemporaryExternalPathAuthorities ?? [], [clinemmTemporaryExternalPathAuthorities])
	const persistentEnabled = clinemmAlwaysAllowPrivateTmpR0 === true
	const [newPath, setNewPath] = useState("")
	const [newDurationHours, setNewDurationHours] = useState<number>(DEFAULT_DURATION_HOURS)

	const persist = useCallback((next: TemporaryExternalPathAuthority[]) => {
		// Wire format: serialized JSON array of { path, expiresAt } entries.
		updateSetting("clinemmTemporaryExternalPathAuthorities", JSON.stringify(next))
	}, [])

	const handleAdd = useCallback(() => {
		const path = newPath.trim()
		if (path.length === 0) return
		const entry: TemporaryExternalPathAuthority = {
			path,
			expiresAt: durationHoursToExpiresAt(newDurationHours),
		}
		persist([...entries, entry])
		setNewPath("")
	}, [entries, newDurationHours, newPath, persist])

	const handleRemove = useCallback(
		(targetExpiresAt: string) => {
			persist(entries.filter((e) => e.expiresAt !== targetExpiresAt))
		},
		[entries, persist],
	)

	// One-click preset for the canonical macOS user-temp directory.
	// `/tmp` is a symlink to `/private/tmp` on macOS; the user typed
	// the canonical form into the UI.
	const handleAllowPrivateTmpFor24h = useCallback(() => {
		const next: TemporaryExternalPathAuthority[] = [
			...entries,
			{
				path: "/private/tmp",
				expiresAt: durationHoursToExpiresAt(MAX_DURATION_HOURS),
			},
		]
		persist(next)
	}, [entries, persist])

	// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01:
	// The distinct fixed-root persistent opt-in. This is a SEPARATE persisted
	// strictly-boolean setting — it never touches the timed list, and the
	// timed list writes above never touch it. Enabling/disabling is idempotent
	// (the persisted value is a plain boolean).
	const handleTogglePersistentPrivateTmp = useCallback(() => {
		updateSetting("clinemmAlwaysAllowPrivateTmpR0", !persistentEnabled)
	}, [persistentEnabled])

	return (
		<div>
			{renderSectionHeader("sandbox")}
			<Section>
				<div className="text-xs font-medium text-foreground/80 uppercase tracking-wider mb-3">
					Temporary External Paths
				</div>
				<div className="relative p-3 pt-0 my-3 rounded-md border border-editor-widget-border/50">
					<p className="text-sm text-muted-foreground pt-3 pb-2">
						Temporarily trust specific external filesystem roots for R0 read-only command auto-approval. Each entry
						expires automatically. Maximum lifetime: 24h. This widens the workspace path authority set; it does not
						bypass hard deny, Seatbelt, sensitive-file protections, or realpath verification.
					</p>

					<p className="text-xs text-muted-foreground italic pb-2">
						CORRECTION01: each entry shows the path you typed. The host canonicalizes it (via{" "}
						<code>fs.realpathSync</code>) before granting authority at evaluation time, so symlinks at the configured
						path resolve to their target and only match when the target is itself inside the configured root. Expired
						entries are visually marked and do not grant authority.
					</p>

					{entries.length === 0 ? (
						<p className="text-sm text-muted-foreground italic pb-2">No temporary paths configured.</p>
					) : (
						<ul className="flex flex-col gap-2 pb-2">
							{entries.map((entry) => {
								const remaining = formatRemainingHours(entry.expiresAt)
								return (
									<li
										className={`flex items-center justify-between gap-2 px-3 py-2 rounded border ${
											remaining.expired
												? "border-description/40 bg-background/30 opacity-70"
												: "border-editor-widget-border/40 bg-background/50"
										}`}
										data-testid={`temp-external-entry-${entry.path}`}
										key={`${entry.path}-${entry.expiresAt}`}>
										<div className="flex flex-col gap-0.5 min-w-0">
											<code className="text-sm truncate" title={entry.path}>
												{entry.path}
											</code>
											<span
												className={`text-xs ${remaining.expired ? "text-error" : "text-description"}`}
												data-testid={`temp-external-status-${entry.path}`}>
												{remaining.expired ? "Expired (no authority)" : `expires in ${remaining.text}`}
											</span>
										</div>
										<VSCodeButton
											appearance="secondary"
											aria-label={`Remove temporary external path ${entry.path}`}
											data-testid={`remove-temp-external-${entry.path}`}
											onClick={() => handleRemove(entry.expiresAt)}>
											Remove
										</VSCodeButton>
									</li>
								)
							})}
						</ul>
					)}

					<div className="flex flex-col gap-2 pb-2">
						<label className="text-xs font-medium text-foreground/80">Add a path</label>
						<VSCodeTextField
							aria-label="Path to trust temporarily"
							data-testid="temp-external-path-input"
							onInput={(e) => setNewPath((e.target as HTMLInputElement).value)}
							placeholder="/private/tmp"
							value={newPath}
						/>
						<fieldset className="flex flex-col gap-1">
							<legend className="text-xs font-medium text-foreground/80">Duration</legend>
							<div className="flex items-center gap-3 text-sm">
								{[1, 4, 8, MAX_DURATION_HOURS].map((h) => (
									<label className="flex items-center gap-1" key={h}>
										<input
											checked={newDurationHours === h}
											data-testid={`temp-external-duration-${h}h`}
											name="temp-external-duration"
											onChange={() => setNewDurationHours(h)}
											type="radio"
										/>
										{h === MAX_DURATION_HOURS ? `${h}h (max)` : `${h}h`}
									</label>
								))}
							</div>
						</fieldset>
						<VSCodeButton
							appearance="primary"
							data-testid="temp-external-add"
							disabled={newPath.trim().length === 0}
							onClick={handleAdd}>
							Add path
						</VSCodeButton>
					</div>

					<div className="flex flex-col gap-1 pt-2 border-t border-editor-widget-border/30">
						<label className="text-xs font-medium text-foreground/80">Quick presets</label>
						<VSCodeButton
							appearance="secondary"
							data-testid="temp-external-preset-private-tmp"
							onClick={handleAllowPrivateTmpFor24h}>
							Allow /private/tmp for 24h
						</VSCodeButton>
					</div>
					{/* ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01:
					    The distinct fixed-root persistent opt-in. This is the
					    ONLY permanent grant the UI exposes, and it is bound to
					    the single fixed canonical macOS root — there is no
					    "Forever" chooser for arbitrary paths. Independent of
					    the timed list above: toggling it neither cancels nor
					    converts an existing timed lease. */}
					<div className="flex flex-col gap-1 pt-2 border-t border-editor-widget-border/30">
						<label className="text-xs font-medium text-foreground/80" htmlFor="temp-external-persistent-toggle">
							Allow /private/tmp until revoked (R0 read-only)
						</label>
						<div className="flex items-center gap-2">
							<input
								checked={persistentEnabled}
								data-testid="temp-external-persistent-private-tmp"
								id="temp-external-persistent-toggle"
								onChange={handleTogglePersistentPrivateTmp}
								type="checkbox"
							/>
							<span className="text-sm text-muted-foreground" data-testid="temp-external-persistent-state">
								{persistentEnabled ? "Enabled" : "Disabled"}
							</span>
						</div>
						<p className="text-xs text-muted-foreground">
							This is a shared temporary directory. Enabling this permanently adds the single fixed root{" "}
							<code>/private/tmp</code> to the R0 read-only path-containment exception until you revoke it. It does
							not bypass hard deny, Seatbelt, sensitive-file protections, realpath verification, or any write,
							network, or SSH authority. A timed entry above is independent: disabling this does not cancel an
							active timed grant, and enabling it does not convert a timed entry into permanent authority.
						</p>
					</div>
				</div>
			</Section>
		</div>
	)
}

export default memo(TemporaryExternalPathsSection)
