/**
 * Minimal RFC4180-ish CSV reader used by the HRE-02-C1 measurement tooling.
 * Handles quoted cells (embedded commas) and CRLF line endings. No dependency.
 */

export type CsvRow = Record<string, string>;

export function parseCsv(text: string): CsvRow[] {
	const rows: string[][] = [];
	let cells: string[] = [];
	let cur = "";
	let quoted = false;
	let sawAny = false;

	const pushCell = () => {
		cells.push(cur);
		cur = "";
	};
	const pushRow = () => {
		pushCell();
		rows.push(cells);
		cells = [];
		sawAny = false;
	};

	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (quoted) {
			if (ch === '"') {
				if (text[i + 1] === '"') {
					cur += '"';
					i++;
				} else {
					quoted = false;
				}
			} else {
				cur += ch;
			}
			continue;
		}
		if (ch === '"') {
			quoted = true;
			sawAny = true;
			continue;
		}
		if (ch === ",") {
			pushCell();
			sawAny = true;
			continue;
		}
		if (ch === "\r") continue;
		if (ch === "\n") {
			if (sawAny || cur.length > 0 || cells.length > 0) pushRow();
			continue;
		}
		cur += ch;
		sawAny = true;
	}
	if (sawAny || cur.length > 0 || cells.length > 0) pushRow();

	if (rows.length === 0) return [];
	const header = rows[0].map((h) => h.trim());
	const out: CsvRow[] = [];
	for (const row of rows.slice(1)) {
		if (row.length === 1 && row[0].trim() === "") continue;
		const rec: CsvRow = {};
		for (let i = 0; i < header.length; i++) rec[header[i]] = row[i] ?? "";
		out.push(rec);
	}
	return out;
}

/** Reads the CSV booleans the predecessor used (`True`/`False`). */
export function csvBool(value: string | undefined): boolean {
	return (value ?? "").trim().toLowerCase() === "true";
}
