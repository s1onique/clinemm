const noop = () => undefined

/**
 * The TEST-CONTROL surface of this stub.
 *
 * The Quick Pick and the notification surfaces are EXERCISED by the
 * diagnostics witnesses, so the stub records what the production code
 * did instead of discarding it. Nothing here changes the stub's
 * DEFAULT behavior: an unanswered Quick Pick still returns
 * `undefined`, and a command still resolves to `undefined`.
 */
export const __testQuickPick = {
	/** The queued Quick Pick answers, consumed in order. */
	answers: [] as unknown[],
	/** How many times a Quick Pick was presented. */
	quickPickCalls: 0,
	/** The item lists that were presented, in order. */
	presentedItems: [] as unknown[][],
	/** The answer the next modal warning returns. */
	warningAnswer: undefined as string | undefined,
	/** The commands the production code executed. */
	executedCommands: [] as string[],
	/** The documents the production code opened. */
	openedDocuments: [] as string[],
	/** The URIs the production code opened externally. */
	openedExternal: [] as string[],
	/** The text the production code copied to the clipboard. */
	clipboardWrites: [] as string[],
	/** The information messages the production code showed. */
	infoMessages: [] as string[],
	/**
	 * ACT-CLINEMM-HAA-02-P2 — the operator FILE SELECTION seam.
	 *
	 * `showOpenDialog` is the incumbent operator-controlled local file picker.
	 * The default answer is `undefined` (the operator cancelled), so no
	 * existing seam changes behavior. A witness may set `openDialogAnswer` to
	 * the selected resource list to drive the operator selection path.
	 */
	/**
	 * ACT-CLINEMM-HAA-02-P2-C1 (D2) — the option objects the Quick Pick was
	 * presented with, in order. The scope picker states a truncation notice in
	 * its `placeHolder`; recording the options lets a witness observe the notice
	 * the operator would actually see. Test-only seam; no production logic.
	 */
	presentedQuickPickOptions: [] as unknown[],
	openDialogAnswer: undefined as unknown,
	/** How many times the file-open dialog was presented. */
	openDialogCalls: 0,
	/** The option objects the file-open dialog was presented with. */
	presentedOpenDialogOptions: [] as unknown[],
	/**
	 * ACT-CLINEMM-TDP-04-UI — the editor/progress surface.
	 *
	 * The native report display is the incumbent `window.showTextDocument`.
	 * Recording the shown document lets a witness observe WHICH document (and
	 * which literal text) the host actually displayed. `withProgress` runs the
	 * task inline with a non-cancellable token, exactly as the production
	 * code expects.
	 */
	shownDocuments: [] as unknown[],
	/** How many times `window.withProgress` ran a task. */
	withProgressCalls: 0,
	reset(): void {
		this.answers = []
		this.quickPickCalls = 0
		this.presentedItems = []
		this.presentedQuickPickOptions = []
		this.warningAnswer = undefined
		this.executedCommands = []
		this.openedDocuments = []
		this.openedExternal = []
		this.clipboardWrites = []
		this.infoMessages = []
		this.openDialogAnswer = undefined
		this.openDialogCalls = 0
		this.presentedOpenDialogOptions = []
		this.shownDocuments = []
		this.withProgressCalls = 0
	},
}

export const version = "test"
export const commands = {
	executeCommand: async (command: string) => {
		__testQuickPick.executedCommands.push(command)
		return undefined
	},
}
export const env = {
	clipboard: {
		readText: async () => "",
		writeText: async (value: string) => {
			__testQuickPick.clipboardWrites.push(value)
		},
	},
	openExternal: async (uri: { fsPath: string }) => {
		__testQuickPick.openedExternal.push(uri.fsPath)
		return true
	},
}
export const workspace = {
	workspaceFolders: [],
	getConfiguration: () => ({ get: noop, update: async () => undefined }),
	onDidChangeConfiguration: () => ({ dispose: noop }),
	openTextDocument: async (options: { content: string }) => {
		__testQuickPick.openedDocuments.push(options.content)
		return { content: options.content }
	},
}
export const window = {
	activeTextEditor: undefined,
	visibleTextEditors: [],
	tabGroups: {
		all: [] as unknown[],
		activeTabGroup: { tabs: [] as unknown[] },
		onDidChangeTabs: () => ({ dispose: noop }),
		close: async () => true,
	},
	showQuickPick: async (items?: unknown, options?: unknown) => {
		__testQuickPick.quickPickCalls++
		if (Array.isArray(items)) {
			__testQuickPick.presentedItems.push(items)
		}
		if (options !== undefined) {
			__testQuickPick.presentedQuickPickOptions.push(options)
		}
		const answer = __testQuickPick.answers.shift()
		if (answer === undefined) {
			return undefined
		}
		// A STRING answer selects the PRESENTED item that carries it,
		// so the witness drives the REAL item list the production code
		// built (by its `action` / `label` / `description` / `detail`),
		// not a hand-made stand-in.
		if (typeof answer === "string" && Array.isArray(items)) {
			const match = items.find((item) => {
				const candidate = item as {
					action?: string
					label?: string
					description?: string
					detail?: string
				}
				// The label may carry a VS Code ICON prefix
				// (`$(pulse) Something`); the answer names the entry by
				// its VISIBLE text.
				const visibleLabel = candidate.label?.replace(/^\$\([^)]*\)\s*/, "")
				return (
					candidate.action === answer ||
					candidate.label === answer ||
					visibleLabel === answer ||
					(candidate.description?.includes(answer) ?? false) ||
					(candidate.detail?.includes(answer) ?? false)
				)
			})
			return match ?? undefined
		}
		return answer
	},
	showSaveDialog: async () => undefined,
	showOpenDialog: async (options?: unknown) => {
		__testQuickPick.openDialogCalls++
		if (options !== undefined) {
			__testQuickPick.presentedOpenDialogOptions.push(options)
		}
		return __testQuickPick.openDialogAnswer
	},
	showInformationMessage: async (message: string) => {
		__testQuickPick.infoMessages.push(message)
		return undefined
	},
	showWarningMessage: async (message: string) => {
		__testQuickPick.infoMessages.push(message)
		return __testQuickPick.warningAnswer
	},
	showErrorMessage: async (message: string) => {
		__testQuickPick.infoMessages.push(message)
		return undefined
	},
	showTextDocument: async (document?: unknown) => {
		__testQuickPick.shownDocuments.push(document)
		return undefined
	},
	withProgress: async (
		_options: unknown,
		task: (
			progress: { report: (value: unknown) => void },
			token: { isCancellationRequested: boolean; onCancellationRequested: () => { dispose: () => void } },
		) => Promise<unknown>,
	) => {
		__testQuickPick.withProgressCalls++
		return task({ report: noop }, { isCancellationRequested: false, onCancellationRequested: () => ({ dispose: noop }) })
	},
	createOutputChannel: () => ({
		appendLine: noop,
		append: noop,
		clear: noop,
		show: noop,
		hide: noop,
		dispose: noop,
	}),
	createTextEditorDecorationType: (_options?: unknown) => ({ key: "mock-decoration-type", dispose: noop }),
	onDidChangeActiveTextEditor: () => ({ dispose: noop }),
	onDidChangeVisibleTextEditors: () => ({ dispose: noop }),
}

export class Position {
	constructor(
		public line = 0,
		public character = 0,
	) {}
}

export class Range {
	constructor(
		public start: Position = new Position(),
		public end: Position = new Position(),
	) {}
}

export class Selection extends Range {}
export class ThemeColor {
	constructor(public id: string) {}
}
export class ThemeIcon {
	constructor(public id: string) {}
}
export class Uri {
	static file(fsPath: string): Uri {
		return new Uri(fsPath)
	}
	static parse(value: string): Uri {
		const schemeSeparator = value.indexOf(":")
		return new Uri(value, schemeSeparator === -1 ? "" : value.slice(0, schemeSeparator))
	}
	constructor(
		public fsPath: string,
		public scheme = "file",
		public query = "",
	) {}
	with(change: { query?: string }): Uri {
		return new Uri(this.fsPath, this.scheme, change.query ?? this.query)
	}
	toString(): string {
		return this.query ? `${this.fsPath}?${this.query}` : this.fsPath
	}
}
export class CancellationTokenSource {
	dispose(): void {}
}
export class CancellationError extends Error {}
export class Disposable {
	constructor(public dispose: () => void = noop) {}
}
export class EventEmitter<T = unknown> {
	event = (_listener: (event: T) => void) => ({ dispose: noop })
	fire(_event: T): void {}
	dispose(): void {}
}
export class RelativePattern {
	constructor(
		public base: string,
		public pattern: string,
	) {}
}
export class MarkdownString {
	constructor(public value = "") {}
}

export const ProgressLocation = { SourceControl: 1, Window: 10, Notification: 15 }
export const ViewColumn = { Active: -1, Beside: -2, One: 1, Two: 2, Three: 3 }
export const ExtensionKind = { UI: 1, Workspace: 2 }
export const ExtensionMode = { Production: 1, Development: 2, Test: 3 }
export const ColorThemeKind = { Light: 1, Dark: 2, HighContrast: 3, HighContrastLight: 4 }
export const TaskRevealKind = { Always: 1, Silent: 2, Never: 3 }
export const TextEditorSelectionChangeKind = { Keyboard: 1, Mouse: 2, Command: 3 }
export const TextEditorCursorStyle = { Line: 1, Block: 2, Underline: 3, LineThin: 4, BlockOutline: 5, UnderlineThin: 6 }
export const TextEditorLineNumbersStyle = { Off: 0, On: 1, Relative: 2 }
export const TextEditorRevealType = { Default: 0, InCenter: 1, InCenterIfOutsideViewport: 2, AtTop: 3 }
export const OverviewRulerLane = { Left: 1, Center: 2, Right: 4, Full: 7 }
export const DecorationRangeBehavior = { OpenOpen: 0, ClosedClosed: 1, OpenClosed: 2, ClosedOpen: 3 }
export const EndOfLine = { LF: 1, CRLF: 2 }
export const QuickPickItemKind = { Separator: -1, Default: 0 }
export const InputBoxValidationSeverity = { Info: 1, Warning: 2, Error: 3 }
export const CodeActionKind = { QuickFix: { value: "quickfix" } }
export const CodeActionTriggerKind = { Invoke: 1, Automatic: 2 }
export const DocumentHighlightKind = { Text: 0, Read: 1, Write: 2 }

export default {
	version,
	commands,
	env,
	workspace,
	window,
	Position,
	Range,
	Selection,
	ThemeColor,
	ThemeIcon,
	Uri,
	CancellationTokenSource,
	CancellationError,
	Disposable,
	EventEmitter,
	RelativePattern,
	MarkdownString,
	ExtensionKind,
	ExtensionMode,
	ColorThemeKind,
	TaskRevealKind,
	TextEditorSelectionChangeKind,
	TextEditorCursorStyle,
	TextEditorLineNumbersStyle,
	TextEditorRevealType,
	OverviewRulerLane,
	DecorationRangeBehavior,
	EndOfLine,
	QuickPickItemKind,
	InputBoxValidationSeverity,
	CodeActionKind,
	CodeActionTriggerKind,
	DocumentHighlightKind,
}
