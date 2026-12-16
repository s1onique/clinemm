/**
 * Scene model plus the SVG and PDF backends.
 *
 * Both backends consume the same primitive list, so the vector PDF and the editable SVG
 * always carry identical labels, segment geometry and footnote text.
 */

import { deflateSync } from "node:zlib";
import { type Font, textWidth } from "./fonts.ts";

export type Prim =
	| { kind: "rect"; x: number; y: number; w: number; h: number; fill: string; opacity?: number }
	| { kind: "poly"; points: [number, number][]; fill: string; opacity?: number }
	| { kind: "line"; x1: number; y1: number; x2: number; y2: number; stroke: string; width: number; opacity?: number }
	| {
			kind: "text";
			x: number;
			y: number;
			size: number;
			text: string;
			fill: string;
			anchor?: "start" | "middle" | "end";
			opacity?: number;
	  };

export interface Scene {
	width: number;
	height: number;
	background: string;
	prims: Prim[];
}

const escapeXml = (value: string) =>
	value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function svgScene(scene: Scene, fontFamily: string): string {
	const parts: string[] = [];
	parts.push(
		`<svg xmlns="http://www.w3.org/2000/svg" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}" font-family="${escapeXml(fontFamily)}">`,
	);
	parts.push(`<rect x="0" y="0" width="${scene.width}" height="${scene.height}" fill="${scene.background}"/>`);
	for (const prim of scene.prims) {
		const opacity = prim.opacity === undefined ? "" : ` opacity="${prim.opacity}"`;
		if (prim.kind === "rect") {
			parts.push(
				`<rect x="${round(prim.x)}" y="${round(prim.y)}" width="${round(prim.w)}" height="${round(prim.h)}" fill="${prim.fill}"${opacity}/>`,
			);
		} else if (prim.kind === "poly") {
			const points = prim.points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ");
			parts.push(`<polygon points="${points}" fill="${prim.fill}"${opacity}/>`);
		} else if (prim.kind === "line") {
			parts.push(
				`<line x1="${round(prim.x1)}" y1="${round(prim.y1)}" x2="${round(prim.x2)}" y2="${round(prim.y2)}" stroke="${prim.stroke}" stroke-width="${prim.width}"${opacity}/>`,
			);
		} else {
			const anchor = prim.anchor ?? "start";
			const textAnchor = anchor === "middle" ? "middle" : anchor === "end" ? "end" : "start";
			parts.push(
				`<text x="${round(prim.x)}" y="${round(prim.y)}" font-size="${prim.size}" fill="${prim.fill}" text-anchor="${textAnchor}"${opacity}>${escapeXml(prim.text)}</text>`,
			);
		}
	}
	parts.push("</svg>");
	return `${parts.join("\n")}\n`;
}

const round = (value: number) => Math.round(value * 100) / 100;

export function hexToRgb(hex: string): [number, number, number] {
	const clean = hex.replace("#", "");
	const value = Number.parseInt(clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean, 16);
	return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

interface PdfObject {
	id: number;
	body: Buffer;
}

export function pdfScene(scene: Scene, font: Font, info: { title: string; subject: string; producer: string }): Buffer {
	const alphas = new Set<number>();
	for (const prim of scene.prims) if (prim.opacity !== undefined && prim.opacity < 1) alphas.add(prim.opacity);
	const alphaList = [...alphas].sort((a, b) => a - b);
	const alphaName = (alpha: number) => `GS${alphaList.indexOf(alpha)}`;

	const usedGlyphs = new Map<number, number>();
	const encode = (text: string): string => {
		let out = "";
		for (const char of text) {
			const gid = font.glyphId(char.codePointAt(0) ?? 32);
			usedGlyphs.set(gid, font.advance(gid));
			out += gid.toString(16).padStart(4, "0");
		}
		return out;
	};

	const ops: string[] = [];
	const fill = ([r, g, b]: [number, number, number]) => `${round(r)} ${round(g)} ${round(b)} rg`;
	const stroke = ([r, g, b]: [number, number, number]) => `${round(r)} ${round(g)} ${round(b)} RG`;
	const y = (value: number) => round(scene.height - value);
	const setAlpha = (alpha: number | undefined) => {
		if (alpha === undefined || alpha >= 1) return "";
		return `/${alphaName(alpha)} gs\n`;
	};

	ops.push(fill(hexToRgb(scene.background)));
	ops.push(`0 0 ${scene.width} ${scene.height} re f`);

	for (const prim of scene.prims) {
		if (prim.kind === "rect") {
			ops.push(`${setAlpha(prim.opacity)}${fill(hexToRgb(prim.fill))}`);
			ops.push(`${round(prim.x)} ${y(prim.y + prim.h)} ${round(prim.w)} ${round(prim.h)} re f`);
		} else if (prim.kind === "poly") {
			ops.push(`${setAlpha(prim.opacity)}${fill(hexToRgb(prim.fill))}`);
			const [first, ...rest] = prim.points;
			ops.push(`${round(first[0])} ${y(first[1])} m`);
			for (const [px, py] of rest) ops.push(`${round(px)} ${y(py)} l`);
			ops.push("h f");
		} else if (prim.kind === "line") {
			ops.push(`${setAlpha(prim.opacity)}${stroke(hexToRgb(prim.stroke))}`);
			ops.push(`${prim.width} w`);
			ops.push(`${round(prim.x1)} ${y(prim.y1)} m ${round(prim.x2)} ${y(prim.y2)} l S`);
		} else {
			const width = textWidth(font, prim.text, prim.size);
			const anchor = prim.anchor ?? "start";
			const x = anchor === "middle" ? prim.x - width / 2 : anchor === "end" ? prim.x - width : prim.x;
			ops.push(`${setAlpha(prim.opacity)}${fill(hexToRgb(prim.fill))}`);
			ops.push(`BT /F1 ${prim.size} Tf ${round(x)} ${y(prim.y)} Td <${encode(prim.text)}> Tj ET`);
		}
	}

function buildPdf(
	scene: Scene,
	font: Font,
	content: Buffer,
	usedGlyphs: Map<number, number>,
	alphaList: number[],
	info: { title: string; subject: string; producer: string },
): Buffer {
	const scale = 1000 / font.unitsPerEm;
	const widths = [...usedGlyphs.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([gid, advance]) => `${gid} [${Math.round(advance * scale)}]`)
		.join(" ");
	const objects: PdfObject[] = [];
	const add = (body: string | Buffer): number => {
		objects.push({ id: objects.length + 1, body: typeof body === "string" ? Buffer.from(body, "latin1") : body });
		return objects.length;
	};
	const stream = (dict: string, data: Buffer): Buffer =>
		Buffer.concat([Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`, "latin1"), data, Buffer.from("\nendstream", "latin1")]);

	const catalogId = 1;
	const pagesId = 2;
	const pageId = 3;
	const contentId = 4;
	const fontId = 5;
	const cidFontId = 6;
	const descriptorId = 7;
	const fontFileId = 8;
	const alphaStart = 9;

	add("<< /Type /Catalog /Pages 2 0 R >>");
	add("<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
	add(
		`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${scene.width} ${scene.height}] /Resources << /Font << /F1 ${fontId} 0 R >> /ExtGState << ${alphaList
			.map((alpha, index) => `/GS${index} ${alphaStart + index} 0 R`)
			.join(" ")} >> >> /Contents ${contentId} 0 R >>`,
	);
	add(stream(`/Filter /FlateDecode`, deflateSync(content)));
	add("<< /Type /Font /Subtype /Type0 /BaseFont /" + font.family.replace(/\s+/g, "") + " /Encoding /Identity-H /DescendantFonts [" + cidFontId + " 0 R] >>");
	add(
		`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${font.family.replace(/\s+/g, "")} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptorId} 0 R /DW 1000 /W [${widths}] /CIDToGIDMap /Identity >>`,
	);
	add(
		`<< /Type /FontDescriptor /FontName /${font.family.replace(/\s+/g, "")} /Flags 32 /FontBBox [0 ${Math.round((font.descent * scale) | 0)} 1000 ${Math.round(font.ascent * scale)}] /ItalicAngle 0 /Ascent ${Math.round(font.ascent * scale)} /Descent ${Math.round(font.descent * scale)} /CapHeight ${Math.round(font.ascent * scale)} /StemV 80 /FontFile2 ${fontFileId} 0 R >>`,
	);
	add(stream(`/Filter /FlateDecode /Length1 ${font.bytes.length}`, deflateSync(font.bytes)));
	for (const alpha of alphaList) {
		add(`<< /Type /ExtGState /ca ${alpha} /CA ${alpha} >>`);
	}

	const header = Buffer.from("%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n", "latin1");
	const chunks: Buffer[] = [header];
	const offsets: number[] = [];
	let position = header.length;
	for (const object of objects) {
		const head = Buffer.from(`${object.id} 0 obj\n`, "latin1");
		offsets.push(position);
		chunks.push(head, object.body, Buffer.from("\nendobj\n", "latin1"));
		position += head.length + object.body.length + 9;
	}
	const xrefPosition = position;
	const xrefLines = [`xref\n0 ${objects.length + 1}`, "0000000000 65535 f "];
	for (const offset of offsets) xrefLines.push(`${String(offset).padStart(10, "0")} 00000 n `);
	const trailer = [
		xrefLines.join("\n"),
		"trailer",
		`<< /Size ${objects.length + 1} /Root ${catalogId} 0 R /Info ${objects.length + 1} 0 R >>`,
		"startxref",
		String(xrefPosition),
		"%%EOF",
		"",
	].join("\n");
	chunks.push(Buffer.from(trailer, "latin1"));
	const infoBody = `<< /Title (${info.title.replace(/[()\\]/g, " ")}) /Subject (${info.subject.replace(/[()\\]/g, " ")}) /Producer (${info.producer.replace(/[()\\]/g, " ")}) >>`;
	const infoId = objects.length + 1;
	const infoHead = Buffer.from(`${infoId} 0 obj\n${infoBody}\nendobj\n`, "latin1");
	chunks.push(infoHead);
	return Buffer.concat(chunks);
}

/** Arc sampled polygon, used for doughnut segments. */
export function arcPolygon(
	cx: number,
	cy: number,
	outerRadius: number,
	innerRadius: number,
	startAngle: number,
	endAngle: number,
	steps = 96,
): [number, number][] {
	const points: [number, number][] = [];
	const span = endAngle - startAngle;
	const count = Math.max(2, Math.ceil((Math.abs(span) / (Math.PI * 2)) * steps));
	for (let i = 0; i <= count; i++) {
		const angle = startAngle + (span * i) / count;
		points.push([cx + outerRadius * Math.cos(angle), cy + outerRadius * Math.sin(angle)]);
	}
	if (innerRadius <= 0) return points;
	for (let i = count; i >= 0; i--) {
		const angle = startAngle + (span * i) / count;
		points.push([cx + innerRadius * Math.cos(angle), cy + innerRadius * Math.sin(angle)]);
	}
	return points;
}

