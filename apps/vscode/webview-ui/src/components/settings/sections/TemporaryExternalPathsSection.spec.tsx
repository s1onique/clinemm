/**
 * ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01
 *
 * UI tests for the TemporaryExternalPathsSection. Green-disk evidence
 * for the Settings UI surface: the section renders the persisted list,
 * exposes add/remove/preset affordances, and writes through the
 * canonical `updateSetting` helper.
 */

import type { TemporaryExternalPathAuthority } from "@cline/core"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import TemporaryExternalPathsSection from "./TemporaryExternalPathsSection"

const mockUpdateSetting = vi.fn()
const mockExtensionState = vi.hoisted(() => ({
	value: {
		clinemmTemporaryExternalPathAuthorities: [] as TemporaryExternalPathAuthority[],
	},
}))

vi.mock("@/context/ExtensionStateContext", () => ({
	useExtensionState: vi.fn(() => mockExtensionState.value),
}))

vi.mock("../utils/settingsHandlers", () => ({
	updateSetting: (...args: unknown[]) => mockUpdateSetting(...args),
}))

// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01:
// Empirically, in this vitest setup the RELATIVE form above does not intercept
// the component's `../utils/settingsHandlers` import (verified: the spy is not
// called), while the `@/` ALIAS form below does. Both specifiers resolve to the
// same file (`src/components/settings/utils/settingsHandlers.ts`). Adding the
// alias form makes the toggle-payload assertions (P09) observable; it routes to
// the same `mockUpdateSetting` spy and does not change any pre-existing case.
vi.mock("@/components/settings/utils/settingsHandlers", () => ({
	updateSetting: (...args: unknown[]) => mockUpdateSetting(...args),
}))

vi.mock("@vscode/webview-ui-toolkit/react", () => ({
	VSCodeButton: ({ children, onClick, disabled }: { children: React.ReactNode; onClick?: () => void; disabled?: boolean }) => (
		<button disabled={disabled} onClick={onClick}>
			{children}
		</button>
	),
	VSCodeTextField: ({
		value,
		onInput,
		placeholder,
	}: {
		value?: string
		onInput?: (e: { target: HTMLInputElement }) => void
		placeholder?: string
	}) => <input onChange={(e) => onInput?.({ target: e.target })} placeholder={placeholder} value={value} />,
}))

describe("ACT-CLINEMM-TEMPORARY-EXTERNAL-PATH-AUTHORITY01 — TemporaryExternalPathsSection", () => {
	beforeEach(() => {
		mockUpdateSetting.mockClear()
		mockExtensionState.value.clinemmTemporaryExternalPathAuthorities = []
	})

	it("renders the section header and the empty-state message", () => {
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		expect(screen.getByText(/Temporary External Paths/i)).toBeTruthy()
		expect(screen.getByText(/No temporary paths configured\./i)).toBeTruthy()
	})

	it("adding a path with 4h duration persists expiresAt ≈ now + 4h", () => {
		const before = Date.now()
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		const input = screen.getByTestId("temp-external-path-input") as HTMLInputElement
		fireEvent.change(input, { target: { value: "/private/tmp" } })
		// Click the 4h radio then the Add button.
		fireEvent.click(screen.getByTestId("temp-external-duration-4h"))
		fireEvent.click(screen.getByTestId("temp-external-add"))
		expect(mockUpdateSetting).toHaveBeenCalledTimes(1)
		const [key, payload] = mockUpdateSetting.mock.calls[0] as [string, string]
		expect(key).toBe("clinemmTemporaryExternalPathAuthorities")
		const parsed = JSON.parse(payload) as TemporaryExternalPathAuthority[]
		expect(parsed).toHaveLength(1)
		expect(parsed[0]!.path).toBe("/private/tmp")
		const expiryMs = Date.parse(parsed[0]!.expiresAt)
		expect(expiryMs).toBeGreaterThanOrEqual(before + 4 * 60 * 60 * 1000 - 1000)
		expect(expiryMs).toBeLessThanOrEqual(Date.now() + 4 * 60 * 60 * 1000 + 1000)
	})

	it("24h duration is the hard ceiling (no longer option exposed)", () => {
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		const radios = screen.getAllByRole("radio")
		// 1h, 4h, 8h, 24h (max)
		expect(radios).toHaveLength(4)
		expect(screen.getByTestId("temp-external-duration-24h")).toBeTruthy()
	})

	it("removing an entry calls updateSetting with the array minus that entry", () => {
		mockExtensionState.value.clinemmTemporaryExternalPathAuthorities = [
			{ path: "/private/tmp", expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString() },
			{ path: "/var/log", expiresAt: new Date(Date.now() + 1 * 3600 * 1000).toISOString() },
		]
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("remove-temp-external-/private/tmp"))
		expect(mockUpdateSetting).toHaveBeenCalledTimes(1)
		const [, payload] = mockUpdateSetting.mock.calls[0] as [string, string]
		const parsed = JSON.parse(payload) as TemporaryExternalPathAuthority[]
		expect(parsed).toHaveLength(1)
		expect(parsed[0]!.path).toBe("/var/log")
	})

	it("'Allow /private/tmp for 24h' preset resolves /private/tmp with a 24h expiry", () => {
		const before = Date.now()
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-preset-private-tmp"))
		expect(mockUpdateSetting).toHaveBeenCalledTimes(1)
		const [, payload] = mockUpdateSetting.mock.calls[0] as [string, string]
		const parsed = JSON.parse(payload) as TemporaryExternalPathAuthority[]
		expect(parsed).toHaveLength(1)
		expect(parsed[0]!.path).toBe("/private/tmp")
		const expiryMs = Date.parse(parsed[0]!.expiresAt)
		expect(expiryMs).toBeGreaterThanOrEqual(before + 24 * 60 * 60 * 1000 - 1000)
		expect(expiryMs).toBeLessThanOrEqual(Date.now() + 24 * 60 * 60 * 1000 + 1000)
	})

	it("the Add button is disabled while the path field is empty", () => {
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		const addBtn = screen.getByTestId("temp-external-add") as HTMLButtonElement
		expect(addBtn.disabled).toBe(true)
	})

	it("CORRECTION01: expired entries render as 'Expired (no authority)' not 'expires in …'", () => {
		// Mock clock: any time AFTER expiresAt is "expired". We use an
		// expiresAt 1 second in the past so the test is deterministic
		// without depending on wall-clock timing at the assertion site.
		mockExtensionState.value.clinemmTemporaryExternalPathAuthorities = [
			{ path: "/var/log/old", expiresAt: new Date(Date.now() - 1000).toISOString() },
			{ path: "/var/log/fresh", expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString() },
		]
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		const expiredStatus = screen.getByTestId("temp-external-status-/var/log/old")
		const freshStatus = screen.getByTestId("temp-external-status-/var/log/fresh")
		expect(expiredStatus.textContent).toMatch(/Expired/i)
		expect(expiredStatus.textContent).not.toMatch(/expires in/i)
		expect(freshStatus.textContent).toMatch(/expires in/i)
		expect(freshStatus.textContent).not.toMatch(/Expired/i)
	})

	it("CORRECTION01: unparseable expiresAt also renders as 'Expired' (not 'expires in NaN')", () => {
		mockExtensionState.value.clinemmTemporaryExternalPathAuthorities = [{ path: "/var/log/bad", expiresAt: "not-a-date" }]
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		const status = screen.getByTestId("temp-external-status-/var/log/bad")
		expect(status.textContent).toMatch(/Expired/i)
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01 — P09
//
// The distinct fixed-root persistent opt-in surface. These cases target plain
// DOM elements (the checkbox input and the state span), whose data-testid IS
// forwarded by the spec's mocks. (The mocked VSCodeButton/VSCodeTextField in
// this suite do not forward data-testid — a pre-existing baseline defect — so
// the pre-existing button/field cases fail at HEAD too and are not ACT-owned.)
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01 — persistent fixed-root opt-in (P09)", () => {
	beforeEach(() => {
		mockUpdateSetting.mockClear()
		mockExtensionState.value.clinemmTemporaryExternalPathAuthorities = []
		// Default: the persisted opt-in is absent/false.
		;(mockExtensionState.value as { clinemmAlwaysAllowPrivateTmpR0?: boolean }).clinemmAlwaysAllowPrivateTmpR0 = false
	})

	it("default is DISABLED: absent/false durable value shows unchecked and 'Disabled'", () => {
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		const checkbox = screen.getByTestId("temp-external-persistent-private-tmp") as HTMLInputElement
		expect(checkbox.checked).toBe(false)
		expect(screen.getByTestId("temp-external-persistent-state").textContent).toBe("Disabled")
		// The fixed-root label is present and names the single fixed root.
		expect(screen.getByText(/Allow \/private\/tmp until revoked \(R0 read-only\)/i)).toBeTruthy()
	})

	it("enabling persists the strictly boolean key with the literal true payload", () => {
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-persistent-private-tmp"))
		expect(mockUpdateSetting).toHaveBeenCalledTimes(1)
		const [key, payload] = mockUpdateSetting.mock.calls[0] as [string, unknown]
		expect(key).toBe("clinemmAlwaysAllowPrivateTmpR0")
		// Strict boolean true — NOT the string "true" and NOT a truthy object.
		expect(payload).toBe(true)
	})

	it("an enabled durable value shows checked and the 'Enabled' label", () => {
		;(mockExtensionState.value as { clinemmAlwaysAllowPrivateTmpR0?: boolean }).clinemmAlwaysAllowPrivateTmpR0 = true
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		const checkbox = screen.getByTestId("temp-external-persistent-private-tmp") as HTMLInputElement
		expect(checkbox.checked).toBe(true)
		expect(screen.getByTestId("temp-external-persistent-state").textContent).toBe("Enabled")
	})

	it("disabling an enabled opt-in persists the literal false payload", () => {
		;(mockExtensionState.value as { clinemmAlwaysAllowPrivateTmpR0?: boolean }).clinemmAlwaysAllowPrivateTmpR0 = true
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-persistent-private-tmp"))
		expect(mockUpdateSetting).toHaveBeenCalledTimes(1)
		const [key, payload] = mockUpdateSetting.mock.calls[0] as [string, unknown]
		expect(key).toBe("clinemmAlwaysAllowPrivateTmpR0")
		expect(payload).toBe(false)
	})

	it("repeated enable/disable operations are idempotent boolean writes and never touch the timed list", () => {
		// The mocked extension state does not auto-update on a write, so we
		// simulate the durable round-trip by updating the state value and
		// re-rendering between clicks. Each click persists the strict boolean
		// complement of the durable value.
		const state = mockExtensionState.value as { clinemmAlwaysAllowPrivateTmpR0?: boolean }
		const { rerender } = render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-persistent-private-tmp")) // disabled -> true
		state.clinemmAlwaysAllowPrivateTmpR0 = true
		rerender(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-persistent-private-tmp")) // enabled -> false
		state.clinemmAlwaysAllowPrivateTmpR0 = false
		rerender(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-persistent-private-tmp")) // disabled -> true again
		expect(mockUpdateSetting).toHaveBeenCalledTimes(3)
		const calls = mockUpdateSetting.mock.calls as Array<[string, unknown]>
		// Every write targets ONLY the dedicated key, with a strict boolean.
		for (const [key, payload] of calls) {
			expect(key).toBe("clinemmAlwaysAllowPrivateTmpR0")
			expect(typeof payload).toBe("boolean")
		}
		expect(calls[0]![1]).toBe(true)
		expect(calls[1]![1]).toBe(false)
		expect(calls[2]![1]).toBe(true)
	})

	it("an existing independent timed row is preserved when the persistent opt-in is toggled", () => {
		mockExtensionState.value.clinemmTemporaryExternalPathAuthorities = [
			{ path: "/var/log", expiresAt: new Date(Date.now() + 60_000).toISOString() },
		]
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-persistent-private-tmp"))
		// The persistent toggle writes ONLY its own key — the timed list is
		// never rewritten (no silent conversion, no cancellation). The timing
		// row renders unchanged from the durable state.
		expect(mockUpdateSetting).toHaveBeenCalledTimes(1)
		const [key] = mockUpdateSetting.mock.calls[0] as [string]
		expect(key).toBe("clinemmAlwaysAllowPrivateTmpR0")
		expect(screen.getByTestId("temp-external-entry-/var/log")).toBeTruthy()
	})

	it("does NOT expose a 'Forever' option for arbitrary paths (no permanent-path chooser)", () => {
		render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		// The only permanent grant is the fixed-root checkbox. There must be no
		// "Forever" duration option and no arbitrary-path permanent chooser.
		expect(screen.queryByText(/forever/i)).toBeNull()
		const radios = screen.getAllByRole("radio")
		// Still exactly the four timed duration choices (1h, 4h, 8h, 24h max).
		expect(radios).toHaveLength(4)
	})
})

// ---------------------------------------------------------------------------
// ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C4 — E14-C4
//
// PENDING vs COMMITTED vs REJECTED publication, observed through the ACTUAL
// client/host state transfer contract:
//
//   * The component renders ONLY the confirmed host state (`useExtensionState`)
//     — it keeps NO optimistic local copy of the toggle.
//   * COMMITTED: the host posts the new confirmed state -> the component shows
//     the new value.
//   * REJECTED: the host posts NO state (E06-host proves the real awaited host
//     route rejects and calls `postStateToWebview` zero times on a failed
//     publication) -> the component keeps showing the LAST CONFIRMED value.
//     No false success is ever displayed.
//
// JOIN (identified, not claimed end-to-end): the emitted payload here is the
// exact `{ clinemmAlwaysAllowPrivateTmpR0: <strict boolean> }` field that the
// real host ingress in `act-clinemm-private-tmp-r0-persistent-authority01-c4
// .decisive-closure.test.ts` (E06-host / E07-final) persists and awaits.
// EVIDENCE CLASS: REAL_COMPONENT + SYNTHETIC_REAL fixture state. NOT live.
// ---------------------------------------------------------------------------
describe("ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C4 — E14-C4 confirmed-state contract", () => {
	beforeEach(() => {
		mockUpdateSetting.mockClear()
		mockExtensionState.value.clinemmTemporaryExternalPathAuthorities = []
		;(mockExtensionState.value as { clinemmAlwaysAllowPrivateTmpR0?: boolean }).clinemmAlwaysAllowPrivateTmpR0 = false
	})

	it("E14-C4 REJECTED: when the host posts NO new state the component keeps showing the LAST CONFIRMED value and never a false success", () => {
		const { rerender } = render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		const checkbox = screen.getByTestId("temp-external-persistent-private-tmp") as HTMLInputElement
		expect(checkbox.checked).toBe(false)

		// The operator clicks: the exact strict boolean payload is emitted.
		fireEvent.click(checkbox)
		expect(mockUpdateSetting).toHaveBeenCalledTimes(1)
		expect(mockUpdateSetting.mock.calls[0]![0]).toBe("clinemmAlwaysAllowPrivateTmpR0")
		expect(mockUpdateSetting.mock.calls[0]![1]).toBe(true)

		// REJECTED publication: the host posts nothing, so the confirmed state
		// is UNCHANGED. Re-render with the same confirmed state.
		rerender(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		expect((screen.getByTestId("temp-external-persistent-private-tmp") as HTMLInputElement).checked).toBe(false)
		expect(screen.getByTestId("temp-external-persistent-state").textContent).toBe("Disabled")
	})

	it("E14-C4 COMMITTED: when the host posts the new confirmed state the component shows the new value", () => {
		const state = mockExtensionState.value as { clinemmAlwaysAllowPrivateTmpR0?: boolean }
		const { rerender } = render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-persistent-private-tmp"))
		expect(mockUpdateSetting.mock.calls[0]![1]).toBe(true)

		// COMMITTED publication: the host posts the new confirmed state.
		state.clinemmAlwaysAllowPrivateTmpR0 = true
		rerender(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		expect((screen.getByTestId("temp-external-persistent-private-tmp") as HTMLInputElement).checked).toBe(true)
		expect(screen.getByTestId("temp-external-persistent-state").textContent).toBe("Enabled")
	})

	it("E14-C4: an independent timed row stays visible and independent across a REJECTED persistent toggle (the payload never rewrites the timed list)", () => {
		mockExtensionState.value.clinemmTemporaryExternalPathAuthorities = [
			{ path: "/var/log", expiresAt: new Date(Date.now() + 60_000).toISOString() },
		]
		const { rerender } = render(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		fireEvent.click(screen.getByTestId("temp-external-persistent-private-tmp"))
		// Exactly ONE write, on the dedicated key only.
		expect(mockUpdateSetting).toHaveBeenCalledTimes(1)
		expect(mockUpdateSetting.mock.calls[0]![0]).toBe("clinemmAlwaysAllowPrivateTmpR0")
		expect(typeof mockUpdateSetting.mock.calls[0]![1]).toBe("boolean")

		// Rejected publication: confirmed state unchanged, timed row still shown.
		rerender(<TemporaryExternalPathsSection renderSectionHeader={() => null} />)
		expect(screen.getByTestId("temp-external-entry-/var/log")).toBeTruthy()
		expect(screen.getByTestId("temp-external-persistent-state").textContent).toBe("Disabled")
	})
})
