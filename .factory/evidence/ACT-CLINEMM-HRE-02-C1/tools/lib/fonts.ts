/**
 * Minimal TrueType reader: just enough for text metrics, PDF font embedding and
 * (optionally) glyph outlines. No third-party dependency is available in this
 * environment, so the tables needed by the figure backends are read directly.
 */

import { readFileSync } from "node:fs";

export interface Font {
	bytes: Buffer;
	family: string;
	unitsPerEm: number;
	numGlyphs: number;
	ascent: number;
	descent: number;
	glyphId(codePoint: number): number;
	advance(gid: number): number;
	/** contours of [x, y, onCurve] points in font units, y-up */
	path(gid: number): number[][][];
}

const u16 = (b: Buffer, o: number) => b.readUInt16BE(o);
const i16 = (b: Buffer, o: number) => b.readInt16BE(o);
const u32 = (b: Buffer, o: number) => b.readUInt32BE(o);

export function loadFont(path: string, family: string): Font {
	const bytes = readFileSync(path);
	const numTables = u16(bytes, 4);
	const tables = new Map<string, number>();
	for (let i = 0; i < numTables; i++) {
		const base = 12 + i * 16;
		tables.set(bytes.toString("ascii", base, base + 4), u32(bytes, base + 8));
	}
	const need = (tag: string): number => {
		const offset = tables.get(tag);
		if (offset === undefined) throw new Error(`font ${family} is missing table ${tag}`);
		return offset;
	};

	const head = need("head");
	const unitsPerEm = u16(bytes, head + 18);
	const indexToLocFormat = i16(bytes, head + 50);
	const numGlyphs = u16(bytes, need("maxp") + 4);
	const hhea = need("hhea");
	const numberOfHMetrics = u16(bytes, hhea + 34);
	const ascent = i16(bytes, hhea + 4);
	const descent = i16(bytes, hhea + 6);
	const hmtx = need("hmtx");
	const loca = need("loca");
	const glyf = need("glyf");

	const advance = (gid: number): number => {
		const index = Math.min(gid, numberOfHMetrics - 1);
		return u16(bytes, hmtx + index * 4);
	};
	const locaOffset = (gid: number): number =>
		indexToLocFormat === 0 ? u16(bytes, loca + gid * 2) * 2 : u32(bytes, loca + gid * 4);

	const cmap = need("cmap");
	const subtableCount = u16(bytes, cmap + 2);
	let subtable = -1;
	for (let i = 0; i < subtableCount; i++) {
		const base = cmap + 4 + i * 8;
		const platform = u16(bytes, base);
		const encoding = u16(bytes, base + 2);
		const offset = u32(bytes, base + 4);
		if (u16(bytes, cmap + offset) !== 4) continue;
		if ((platform === 3 && encoding === 1) || platform === 0) {
			subtable = cmap + offset;
			break;
		}
	}
	if (subtable < 0) throw new Error(`font ${family} has no cmap format 4 subtable`);

	const segX2 = u16(bytes, subtable + 6);
	const segments = segX2 / 2;
	const endOffset = subtable + 14;
	const startOffset = endOffset + segX2 + 2;
	const deltaOffset = startOffset + segX2;
	const rangeOffset = deltaOffset + segX2;

	const glyphId = (codePoint: number): number => {
		for (let i = 0; i < segments; i++) {
			const end = u16(bytes, endOffset + i * 2);
			if (codePoint > end) continue;
			const start = u16(bytes, startOffset + i * 2);
			if (codePoint < start) return 0;
			const delta = i16(bytes, deltaOffset + i * 2);
			const range = u16(bytes, rangeOffset + i * 2);
			if (range === 0) return (codePoint + delta) & 0xffff;
			const index = rangeOffset + i * 2 + range + (codePoint - start) * 2;
			const glyph = u16(bytes, index);
			return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
		}
		return 0;
	};

	const cache = new Map<number, number[][][]>();
	const glyphPath = (gid: number, depth = 0): number[][][] => {
		const cached = cache.get(gid);
		if (cached) return cached;
		if (depth > 4) return [];
		const start = locaOffset(gid);
		const end = locaOffset(gid + 1);
		if (end <= start) {
			cache.set(gid, []);
			return [];
		}
		const base = glyf + start;
		const contours: number[][][] = [];
		const numberOfContours = i16(bytes, base);
		if (numberOfContours >= 0) {
			const endPts: number[] = [];
			for (let i = 0; i < numberOfContours; i++) endPts.push(u16(bytes, base + 10 + i * 2));
			const pointCount = numberOfContours === 0 ? 0 : endPts[endPts.length - 1] + 1;
			const instructionLength = u16(bytes, base + 10 + numberOfContours * 2);
			let cursor = base + 12 + numberOfContours * 2 + instructionLength;
			const flags: number[] = [];
			while (flags.length < pointCount) {
				const flag = bytes[cursor++];
				flags.push(flag);
				if (flag & 8) {
					const repeat = bytes[cursor++];
					for (let r = 0; r < repeat; r++) flags.push(flag);
				}
			}
			const xs: number[] = [];
			let x = 0;
			for (const flag of flags) {
				if (flag & 2) {
					const delta = bytes[cursor++];
					x += flag & 16 ? delta : -delta;
				} else if (!(flag & 16)) {
					x += i16(bytes, cursor);
					cursor += 2;
				}
				xs.push(x);
			}
			const ys: number[] = [];
			let y = 0;
			for (const flag of flags) {
				if (flag & 4) {
					const delta = bytes[cursor++];
					y += flag & 32 ? delta : -delta;
				} else if (!(flag & 32)) {
					y += i16(bytes, cursor);
					cursor += 2;
				}
				ys.push(y);
			}
			let pointIndex = 0;
			for (const endPoint of endPts) {
				const contour: number[][] = [];
				for (; pointIndex <= endPoint; pointIndex++) {
					contour.push([xs[pointIndex], ys[pointIndex], flags[pointIndex] & 1 ? 1 : 0]);
				}
				contours.push(contour);
			}
		}
		cache.set(gid, contours);
		return contours;
	};

	return {
		bytes,
		family,
		unitsPerEm,
		numGlyphs,
		ascent,
		descent,
		glyphId,
		advance,
		path: glyphPath,
	};
}

export function textWidth(font: Font, text: string, size: number): number {
	let width = 0;
	for (const char of text) width += font.advance(font.glyphId(char.codePointAt(0) ?? 32));
	return (width / font.unitsPerEm) * size;
}
