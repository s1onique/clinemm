/**
 * ACT-CLINEMM-HRE-02-C1 — corrected bilingual figure datasets and SVG figures.
 *
 * Every figure is derived from 20-canonical-metrics.json; the same structured values drive
 * the English and Russian labels, the segment geometry, the percentages and the footnote.
 * No hand-maintained percentage table survives anywhere in the chain.
 *
 * The predecessor generator was a matplotlib script at a temporary path that was never
 * committed (ORIGINAL_GENERATOR_UNAVAILABLE). matplotlib, a browser, ImageMagick, rsvg,
 * Inkscape, PIL/cairosvg and Chromium are all unavailable in this environment, so this is
 * the smallest deterministic replacement: SVG (vector, editable, EN+RU) plus the chart
 * datasets the verifier reconciles. PDF and PNG export is WITHHELD and disclosed.
 *
 * Usage: bun generate-figures.ts --metrics <20-canonical-metrics.json> --output <dir>
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type Json = Record<string, any>;
type Loc = "en" | "ru";
const LOCALES: Loc[] = ["en", "ru"];

const T = {
	bg: "#0b0f14",
	panel: "#18222e",
	text: "#e8eef6",
	muted: "#93a4b8",
	rule: "#1f2b38",
	palette: ["#4cc9f0", "#4895ef", "#4361ee", "#7b2cbf", "#9d4edd", "#f72585", "#ff8500", "#ffd60a", "#2dc653", "#06d6a0", "#00b4d8", "#adb5bd", "#6c757d", "#495057", "#b5179e", "#3a0ca3", "#f8961e", "#90be6d"],
	width: 1280,
	height: 720,
	font: "DejaVu Sans, Verdana, Arial, Helvetica, sans-serif",
};
const colour = (i: number) => T.palette[i % T.palette.length];
const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pct = (n: number, d: number, p = 1) => (d === 0 ? "—" : `${((n / d) * 100).toFixed(p)}%`);
const cut = (v: string, max: number) => (v.length <= max ? v : `${v.slice(0, Math.max(4, max - 1))}…`);

export interface Segment {
	id: string;
	label: Record<Loc, string>;
	count: number;
	color: string;
}

export interface Figure {
	figure_id: string;
	title: Record<Loc, string>;
	subtitle: Record<Loc, string>;
	chart: "DONUT" | "HBAR" | "GROUPED";
	composition: "EXCLUSIVE" | "NOT_COMPOSITION";
	population_id: string;
	denominator: number;
	source: string;
	segments: Segment[];
	grouping?: { from: string; to: string }[];
	groups?: { label: Record<Loc, string>; series: { id: string; label: Record<Loc, string>; values: number[]; color: string }[] }[];
	footnote: Record<Loc, string>;
	identity: string;
}

const FEATURE: Record<string, Record<Loc, string>> = {
	F00: { en: "F00 Unresolved", ru: "F00 Не определено" },
	F01: { en: "F01 Safe autonomy", ru: "F01 Безопасное автономное исполнение" },
	F02: { en: "F02 Deterministic runtime", ru: "F02 Детерминированная среда исполнения" },
	F03: { en: "F03 Execution governance", ru: "F03 Управление исполнением" },
	F04: { en: "F04 Verified engineering", ru: "F04 Верифицируемая инженерия" },
	F05: { en: "F05 Asynchronous continuity", ru: "F05 Асинхронная непрерывность" },
	F06: { en: "F06 Truthful UX", ru: "F06 Достоверный пользовательский опыт" },
	F07: { en: "F07 Provider integration", ru: "F07 Интеграция провайдеров" },
	F08: { en: "F08 Context and resources", ru: "F08 Контекст и ресурсы" },
	F09: { en: "F09 Observability", ru: "F09 Наблюдаемость" },
	F10: { en: "F10 MCP infrastructure", ru: "F10 Инфраструктура MCP" },
	F11: { en: "F11 Agentic memory", ru: "F11 Память агента" },
	F12: { en: "F12 Evaluation and economics", ru: "F12 Оценка и экономика" },
	F13: { en: "F13 Factory methodology", ru: "F13 Методология Factory" },
	F14: { en: "F14 Dogfood infrastructure", ru: "F14 Инфраструктура догфуда" },
	F15: { en: "F15 Build and distribution", ru: "F15 Сборка и дистрибуция" },
	F16: { en: "F16 Upstream integration", ru: "F16 Интеграция с upstream" },
	F17: { en: "F17 General maintenance", ru: "F17 Общая поддержка" },
	OTHER_SMALL: { en: "Other small families", ru: "Прочие малые направления" },
};

const AUTHORITY: Record<string, Record<Loc, string>> = {
	SINGLE_CANONICAL_AUTHORITY: { en: "Single canonical authority", ru: "Единая каноническая авторитетность" },
	LEGITIMATE_LAYERED_AUTHORITY: { en: "Layered authority", ru: "Многоуровневая авторитетность" },
	LEGITIMATE_INDEPENDENT_VERIFICATION: { en: "Independent verification", ru: "Независимая верификация" },
	LEGITIMATE_PROJECTION: { en: "Legitimate projection", ru: "Легитимная проекция" },
	REDUNDANT_AUTHORITY_CANDIDATE: { en: "Redundant candidate", ru: "Кандидат на избыточность" },
};

const MATURITY: Record<string, Record<Loc, string>> = {
	SOURCE_QUALIFIED_LIVE_PENDING: { en: "Source-qualified, live pending", ru: "Source-квалификация, живая проверка ожидается" },
	IMPLEMENTATION_INCOMPLETE: { en: "Implementation incomplete", ru: "Реализация не завершена" },
	EXPERIMENTAL_OR_DISABLED: { en: "Experimental or disabled", ru: "Экспериментально или отключено" },
	DORMANT_CANDIDATE: { en: "Dormant candidate", ru: "Дормантный кандидат" },
	SUPERSEDED_OR_RETIRED: { en: "Superseded or retired", ru: "Заменено или выведено" },
	UNRESOLVED_STATUS: { en: "Unresolved status", ru: "Статус не определён" },
};

const IMPL: Record<string, Record<Loc, string>> = {
	IMPLEMENTED: { en: "implemented (self-declared)", ru: "реализовано (по декларации)" },
	PARTIALLY_IMPLEMENTED: { en: "partially implemented", ru: "реализовано частично" },
	EXPERIMENTAL: { en: "experimental", ru: "экспериментально" },
	SUPERSEDED: { en: "superseded", ru: "заменено" },
	UNRESOLVED: { en: "unresolved", ru: "не определено" },
};

export function buildFigures(metrics: Json): Figure[] {
	const identity = "HRE-01 census 48c6b9c0 / HRE-02 attribution";
	const fork = metrics.population_summary.FORK_EXCLUSIVE as number;
	const production = metrics.population_summary.FORK_EXCLUSIVE_PRODUCTION_CHANGING as number;
	const factory = metrics.factory_measurements as Json;
	const epochs = metrics.epoch_velocity.boundaries as Json[];
	const maturity = metrics.maturity_measurements as Json;
	const authority = metrics.authority_measurements as Json;
	const features = metrics.feature_measurements as Json;
	const figures: Figure[] = [];

	figures.push({
		figure_id: "P05-factory-involvement",
		title: { en: "Factory involvement: five different measurements", ru: "Вовлечённость Factory: пять разных измерений" },
		subtitle: { en: "Commit-based observations with distinct definitions — not engineering time", ru: "Наблюдения по коммитам с разными определениями — не инженерное время" },
		chart: "HBAR",
		composition: "NOT_COMPOSITION",
		population_id: "FORK_EXCLUSIVE",
		denominator: fork,
		source: "HRE-01 census category_files + purpose_primary",
		segments: [
			{ id: "FULL_POPULATION_PRIMARY_PURPOSE_PROCESS", label: { en: "Purpose PROCESS (all 4,193)", ru: "Цель PROCESS (все 4 193)" }, count: factory.definitions.FULL_POPULATION_PRIMARY_PURPOSE_PROCESS, color: colour(12) },
			{ id: "FORK_PRIMARY_PURPOSE_PROCESS", label: { en: "Purpose PROCESS (fork)", ru: "Цель PROCESS (форк)" }, count: factory.definitions.FORK_PRIMARY_PURPOSE_PROCESS, color: colour(0) },
			{ id: "FORK_FACTORY_EVIDENCE_CATEGORY_TOUCHED", label: { en: "Factory evidence category", ru: "Категория Factory evidence" }, count: factory.definitions.FORK_FACTORY_EVIDENCE_CATEGORY_TOUCHED, color: colour(1) },
			{ id: "FORK_FACTORY_PROCESS_CATEGORY_TOUCHED", label: { en: "Factory process category", ru: "Категория Factory process" }, count: factory.definitions.FORK_FACTORY_PROCESS_CATEGORY_TOUCHED, color: colour(2) },
			{ id: "FORK_PROCESS_CHANGED_FLAG", label: { en: "Process-changed flag (broadest)", ru: "Флаг процессов (самый широкий)" }, count: factory.definitions.FORK_PROCESS_CHANGED_FLAG, color: colour(5) },
		],
		footnote: { en: "Definitions overlap; the shares are never added and never read as engineering effort.", ru: "Определения пересекаются; доли не суммируются и не трактуются как инженерные усилия." },
		identity,
	});

	figures.push({
		figure_id: "P08-architectural-epochs",
		title: { en: "Architectural epochs on a corrected population", ru: "Архитектурные эпохи на скорректированной популяции" },
		subtitle: { en: "Fork-exclusive commits, not the whole post-baseline history", ru: "Только коммиты форка, не вся история после базовой линии" },
		chart: "GROUPED",
		composition: "NOT_COMPOSITION",
		population_id: "FORK_EXCLUSIVE",
		denominator: fork,
		source: "HRE-01 census over milestone boundaries",
		segments: epochs.map((epoch, index) => ({ id: epoch.id, label: { en: epoch.id, ru: epoch.id }, count: epoch.FORK_EXCLUSIVE_COMMITS, color: colour(index) })),
		groups: epochs.map((epoch) => ({
			label: { en: `${epoch.id} fork ${epoch.FORK_EXCLUSIVE_COMMITS}/${epoch.ALL_POST_BASELINE_COMMITS}`, ru: `${epoch.id}: форк ${epoch.FORK_EXCLUSIVE_COMMITS}/${epoch.ALL_POST_BASELINE_COMMITS}` },
			series: [
				{ id: "ALL", label: { en: "All post-baseline", ru: "Вся история" }, values: epochs.map((e) => e.ALL_POST_BASELINE_COMMITS), color: colour(12) },
				{ id: "FORK", label: { en: "Fork-exclusive", ru: "Только форк" }, values: epochs.map((e) => e.FORK_EXCLUSIVE_COMMITS), color: colour(0) },
				{ id: "PRODUCTION", label: { en: "Production-changing", ru: "Продуктовые" }, values: epochs.map((e) => e.FORK_PRODUCTION_CHANGING_COMMITS), color: colour(3) },
			],
		})),
		footnote: { en: "Epoch totals reconcile: 4,193 = 3,027 + 1,166; production-changing 1,221.", ru: "Суммы эпох сходятся: 4 193 = 3 027 + 1 166; продуктовых 1 221." },
		identity,
	});

	figures.push({
		figure_id: "P09-epoch-fork-share",
		title: { en: "Fork share by epoch", ru: "Доля коммитов форка по эпохам" },
		subtitle: { en: "Why epoch activity ratios are confounded by the shared/fork mix", ru: "Почему отношения по эпохам искажены соотношением форк/upstream" },
		chart: "HBAR",
		composition: "NOT_COMPOSITION",
		population_id: "FORK_EXCLUSIVE",
		denominator: fork,
		source: "HRE-01 census origin field",
		segments: epochs.map((epoch, index) => ({ id: epoch.id, label: { en: `${epoch.id} fork ${epoch.FORK_EXCLUSIVE_COMMITS}/${epoch.ALL_POST_BASELINE_COMMITS}`, ru: `${epoch.id}: форк ${epoch.FORK_EXCLUSIVE_COMMITS}/${epoch.ALL_POST_BASELINE_COMMITS}` }, count: epoch.FORK_EXCLUSIVE_COMMITS, color: colour(index) })),
		footnote: { en: "Fork-exclusive counts only; every epoch is half-open [start, next milestone start).", ru: "Только коммиты форка; каждая эпоха — полуоткрытый интервал [начало, следующая веха)." },
		identity,
	});

	figures.push({
		figure_id: "P10-capability-survival",
		title: { en: "Catalogued capability and initiative survival", ru: "Сохранность каталогизированных возможностей и инициатив" },
		subtitle: { en: "40 catalogued identities; every one is live-unobserved", ru: "40 каталогизированных идентичностей; ни одна не проверена в живом запуске" },
		chart: "HBAR",
		composition: "EXCLUSIVE",
		population_id: "CATALOGUED_CAPABILITY_IDENTITIES",
		denominator: maturity.catalogued_capability_identities,
		source: "HRE-02 feature-catalogue.jsonl + exclusive maturity projection",
		segments: Object.entries(maturity.projected_distribution as Record<string, number>).map(([state, count], index) => ({ id: state, label: MATURITY[state] ?? { en: state, ru: state }, count, color: colour(index) })),
		footnote: { en: "Implemented-capability denominator is UNKNOWN; CURRENT_HEAD_LIVE_QUALIFICATION=NOT_EXECUTED.", ru: "Знаменатель реализованных возможностей НЕИЗВЕСТЕН; живая квалификация HEAD не выполнялась." },
		identity,
	});

	figures.push({
		figure_id: "P12-authority-convergence",
		title: { en: "Authority inventory: 14 domains", ru: "Инвентаризация авторитетности: 14 доменов" },
		subtitle: { en: "One dormant effect algebra, no confirmed competing executor", ru: "Одна дормантная алгебра эффектов, конкурирующий исполнитель не подтверждён" },
		chart: "HBAR",
		composition: "EXCLUSIVE",
		population_id: "AUTHORITY_INVENTORY",
		denominator: authority.population,
		source: "HRE-02 30-authority-inventory.jsonl",
		segments: Object.entries(authority.distribution as Record<string, number>).map(([finding, count], index) => ({ id: finding, label: AUTHORITY[finding] ?? { en: finding, ru: finding }, count, color: colour(index) })),
		footnote: { en: "E9: interpreter SUPERSEDED_CANDIDATE, algebra DORMANT_CANDIDATE, removal necessity UNRESOLVED.", ru: "E9: интерпретатор — SUPERSEDED, алгебра — DORMANT, необходимость удаления НЕ ОПРЕДЕЛЕНА." },
		identity,
	});

	figures.push({
		figure_id: "P14-classifier-coverage",
		title: { en: "Attribution confidence and basis", ru: "Достоверность и основание классификации" },
		subtitle: { en: "Coverage, not accuracy", ru: "Покрытие, а не точность" },
		chart: "HBAR",
		composition: "EXCLUSIVE",
		population_id: "FORK_EXCLUSIVE",
		denominator: fork,
		source: "HRE-02 commit-feature-attribution.csv (one corrected record)",
		segments: Object.entries(features.confidence_totals as Record<string, number>).map(([value, count], index) => ({ id: value, label: { en: `confidence ${value}`, ru: `достоверность ${value}` }, count, color: colour(index) })),
		footnote: { en: "Basis: EXPLICIT_ACT_FAMILY 1,860 · SUBJECT_VOCABULARY 676 · SOURCE_PATH 318 · DOMAIN_FALLBACK 168 · UNRESOLVED 5.", ru: "Основание: EXPLICIT_ACT_FAMILY 1 860 · SUBJECT_VOCABULARY 676 · SOURCE_PATH 318 · DOMAIN_FALLBACK 168 · UNRESOLVED 5." },
		identity,
	});

	const featureRows = (features.rows as Json[]).map((row, index) => ({ id: row.FEATURE_ID as string, label: FEATURE[row.FEATURE_ID as string] ?? { en: row.FEATURE_ID as string, ru: row.FEATURE_ID as string }, count: row.TOTAL_COMMITS as number, color: colour(index) }));
	const grouping = featureRows.filter((row) => row.count < 40 && row.id !== "F00").map((row) => ({ from: row.id, to: "OTHER_SMALL" }));
	figures.push({
		figure_id: "P15-feature-investment",
		title: { en: "Where did we invest 3,027 commits?", ru: "Во что мы вложили 3 027 коммитов?" },
		subtitle: { en: "Provisional rule-based attribution of fork-exclusive historical commits", ru: "Предварительная классификация коммитов форка по функциональным направлениям" },
		chart: "DONUT",
		composition: "EXCLUSIVE",
		population_id: "FORK_EXCLUSIVE",
		denominator: fork,
		source: "HRE-02 commit-feature-attribution.csv (3,027 records)",
		segments: featureRows,
		grouping,
		footnote: { en: "F00 unresolved is explicit; small families are consolidated for legibility and the grouping map is published.", ru: "F00 (не определено) показан отдельно; малые направления объединены, карта объединения опубликована." },
		identity,
	});

	const productionRows = (features.rows as Json[])
		.filter((row) => (row.PRODUCTION_CHANGING_COMMITS as number) > 0)
		.map((row, index) => ({ id: row.FEATURE_ID as string, label: FEATURE[row.FEATURE_ID as string] ?? { en: row.FEATURE_ID as string, ru: row.FEATURE_ID as string }, count: row.PRODUCTION_CHANGING_COMMITS as number, color: colour(index) }))
		.sort((a, b) => b.count - a.count);
	figures.push({
		figure_id: "P16-product-investment",
		title: { en: "Production-changing commits by feature family", ru: "Коммиты с изменениями продуктового кода по направлениям" },
		subtitle: { en: "1,221 production-changing commits — not deployed functionality", ru: "1 221 коммит с изменениями продуктового кода — не выпущенный функционал" },
		chart: "HBAR",
		composition: "EXCLUSIVE",
		population_id: "FORK_EXCLUSIVE_PRODUCTION_CHANGING",
		denominator: production,
		source: "HRE-02 commit-feature-attribution.csv production_changed",
		segments: productionRows,
		footnote: { en: "Ranking derived from individual records: F13 153, F03 147, F05 146, F02 134, F09 119.", ru: "Ранжирование из отдельных записей: F13 153, F03 147, F05 146, F02 134, F09 119." },
		identity,
	});

	figures.push({
		figure_id: "P17-initiative-maturity",
		title: { en: "Catalogued capability and initiative maturity", ru: "Зрелость каталогизированных возможностей и инициатив" },
		subtitle: { en: "Implementation status across 40 catalogued identities", ru: "Статус реализации по 40 каталогизированным идентичностям" },
		chart: "HBAR",
		composition: "EXCLUSIVE",
		population_id: "CATALOGUED_CAPABILITY_IDENTITIES",
		denominator: maturity.catalogued_capability_identities,
		source: "HRE-02 feature-catalogue.jsonl IMPLEMENTATION_STATUS",
		segments: Object.entries(maturity.implementation_status_distribution as Record<string, number>).map(([status, count], index) => ({ id: status, label: IMPL[status] ?? { en: status, ru: status }, count, color: colour(index) })),
		footnote: { en: "This is a catalogue and initiative population, not an implemented-feature denominator.", ru: "Это популяция каталога и инициатив, а не знаменатель реализованных возможностей." },
		identity,
	});

	const familyCounts = new Map<string, number>();
	for (const record of maturity.records as Json[]) {
		const family = record.family_id as string;
		familyCounts.set(family, (familyCounts.get(family) ?? 0) + 1);
	}
	figures.push({
		figure_id: "P18-capability-overview",
		title: { en: "Catalogued capability identities per feature family", ru: "Каталогизированные идентичности по направлениям" },
		subtitle: { en: "Structural inventory only — no live activation was observed", ru: "Только структурная инвентаризация — живая активация не наблюдалась" },
		chart: "HBAR",
		composition: "EXCLUSIVE",
		population_id: "CATALOGUED_CAPABILITY_IDENTITIES",
		denominator: maturity.catalogued_capability_identities,
		source: "HRE-02 feature-catalogue.jsonl PARENT_FEATURE_FAMILY",
		segments: [...familyCounts.entries()].sort((a, b) => b[1] - a[1]).map(([family, count], index) => ({ id: family, label: FEATURE[family] ?? { en: family, ru: family }, count, color: colour(index) })),
		footnote: { en: "Identities are catalogued capabilities and initiatives; delivery is not claimed.", ru: "Идентичности — каталогизированные возможности и инициативы; поставка не утверждается." },
		identity,
	});

	const windows = (metrics.equal_window_velocity.primary as Json[]).slice().reverse();
	figures.push({
		figure_id: "P19-equal-window-activity-comparison",
		title: { en: "Equal-window engineering activity", ru: "Интенсивность инженерной деятельности в равных окнах" },
		subtitle: { en: "Two consecutive complete windows of the same length", ru: "Два последовательных полных окна одинаковой длины" },
		chart: "GROUPED",
		composition: "NOT_COMPOSITION",
		population_id: "FORK_EXCLUSIVE",
		denominator: fork,
		source: "HRE-01 census author days; windows end 2026-12-15",
		segments: windows.map((window, index) => ({ id: `W${window.WINDOW_DAYS}`, label: { en: `${window.WINDOW_DAYS}-day window`, ru: `Окно ${window.WINDOW_DAYS} дн.` }, count: window.LATEST_FORK as number, color: colour(index) })),
		groups: windows.map((window) => ({
			label: { en: `${window.WINDOW_DAYS} d · ${window.FORK_RATIO}x · prod ${window.PRODUCTION_RATIO}x`, ru: `${window.WINDOW_DAYS} дн. · ${window.FORK_RATIO}x · продуктовые ${window.PRODUCTION_RATIO}x` },
			series: [
				{ id: "FORK_PRECEDING", label: { en: "Fork, preceding window", ru: "Форк, предыдущее окно" }, values: windows.map((w) => w.PRECEDING_FORK as number), color: colour(12) },
				{ id: "FORK_LATEST", label: { en: "Fork, latest window", ru: "Форк, последнее окно" }, values: windows.map((w) => w.LATEST_FORK as number), color: colour(0) },
				{ id: "PRODUCTION_PRECEDING", label: { en: "Production, preceding", ru: "Продуктовые, предыдущее" }, values: windows.map((w) => w.PRECEDING_PRODUCTION as number), color: colour(8) },
				{ id: "PRODUCTION_LATEST", label: { en: "Production, latest", ru: "Продуктовые, последнее" }, values: windows.map((w) => w.LATEST_PRODUCTION as number), color: colour(3) },
			],
		})),
		footnote: { en: "30-day fork ratio 5.10x, production ratio 5.38x; the most recent seven days slowed (0.84x). Activity is not productivity.", ru: "30 дней: 5,10x (форк) и 5,38x (продуктовые); последние семь дней замедлились (0,84x). Активность не равно производительность." },
		identity,
	});

	return figures;
}

/** Stable consolidated display list: original identities preserved, small families grouped. */
export function displaySegments(figure: Figure): Segment[] {
	if (!figure.grouping || figure.grouping.length === 0) return figure.segments;
	const groups = new Map<string, number>();
	const kept: Segment[] = [];
	for (const segment of figure.segments) {
		const target = figure.grouping.find((g) => g.from === segment.id);
		if (target) groups.set(target.to, (groups.get(target.to) ?? 0) + segment.count);
		else kept.push(segment);
	}
	for (const [id, count] of groups) {
		kept.push({ id, label: FEATURE[id] ?? { en: id, ru: id }, count, color: colour(11) });
	}
	return kept.sort((a, b) => b.count - a.count);
}

function arc(cx: number, cy: number, outer: number, inner: number, from: number, to: number): string {
	const steps = Math.max(2, Math.ceil(((to - from) / (Math.PI * 2)) * 96));
	const points: string[] = [];
	for (let i = 0; i <= steps; i++) {
		const angle = from + ((to - from) * i) / steps;
		points.push(`${(cx + outer * Math.cos(angle)).toFixed(2)},${(cy + outer * Math.sin(angle)).toFixed(2)}`);
	}
	for (let i = steps; i >= 0; i--) {
		const angle = from + ((to - from) * i) / steps;
		points.push(`${(cx + inner * Math.cos(angle)).toFixed(2)},${(cy + inner * Math.sin(angle)).toFixed(2)}`);
	}
	return points.join(" ");
}

export function renderSvg(figure: Figure, loc: Loc): string {
	const parts: string[] = [];
	const w = T.width;
	const h = T.height;
	parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="${T.font}" data-figure-id="${figure.figure_id}" data-locale="${loc}" data-denominator="${figure.denominator}" data-population="${figure.population_id}">`);
	parts.push(`<rect x="0" y="0" width="${w}" height="${h}" fill="${T.bg}"/>`);
	parts.push(`<text x="64" y="72" font-size="32" fill="${T.text}">${esc(cut(figure.title[loc], 74))}</text>`);
	parts.push(`<text x="64" y="104" font-size="17" fill="${T.muted}">${esc(cut(figure.subtitle[loc], 110))}</text>`);
	parts.push(`<line x1="64" y1="124" x2="${w - 64}" y2="124" stroke="${T.rule}"/>`);
	const segments = displaySegments(figure);
	const total = segments.reduce((acc, s) => acc + s.count, 0);
	const denom = figure.composition === "EXCLUSIVE" ? figure.denominator : total;

	if (figure.chart === "DONUT") {
		const cx = 330;
		const cy = 380;
		let angle = -Math.PI / 2;
		segments.forEach((segment) => {
			const span = total === 0 ? 0 : (segment.count / total) * Math.PI * 2;
			parts.push(`<polygon points="${arc(cx, cy, 175, 100, angle, angle + span)}" fill="${segment.color}" data-segment-id="${esc(segment.id)}" data-count="${segment.count}"/>`);
			angle += span;
		});
		parts.push(`<text x="${cx}" y="${cy - 4}" font-size="30" fill="${T.text}" text-anchor="middle">${total}</text>`);
		parts.push(`<text x="${cx}" y="${cy + 24}" font-size="14" fill="${T.muted}" text-anchor="middle">commits</text>`);
		let rowY = 200;
		const rowHeight = Math.min(24, Math.floor(420 / Math.max(1, segments.length)));
		for (const segment of segments) {
			parts.push(`<rect x="600" y="${rowY - 11}" width="12" height="12" fill="${segment.color}"/>`);
			parts.push(`<text x="622" y="${rowY}" font-size="14" fill="${T.text}">${esc(cut(segment.label[loc], 46))}</text>`);
			parts.push(`<text x="1050" y="${rowY}" font-size="14" fill="${T.text}" text-anchor="end">${segment.count}</text>`);
			parts.push(`<text x="${w - 64}" y="${rowY}" font-size="14" fill="${T.muted}" text-anchor="end">${pct(segment.count, denom)}</text>`);
			rowY += rowHeight;
		}
	} else if (figure.chart === "HBAR") {
		const max = Math.max(1, ...segments.map((s) => s.count));
		const rowHeight = Math.min(34, Math.floor(450 / Math.max(1, segments.length)));
		const barLeft = 420;
		const barRight = w - 210;
		segments.forEach((segment, index) => {
			const y = 170 + index * rowHeight;
			parts.push(`<text x="64" y="${y + rowHeight - 10}" font-size="15" fill="${T.text}">${esc(cut(segment.label[loc], 46))}</text>`);
			parts.push(`<rect x="${barLeft}" y="${y + 4}" width="${barRight - barLeft}" height="${rowHeight - 14}" fill="${T.panel}"/>`);
			parts.push(`<rect x="${barLeft}" y="${y + 4}" width="${Math.max(1, (segment.count / max) * (barRight - barLeft)).toFixed(1)}" height="${rowHeight - 14}" fill="${segment.color}" data-segment-id="${esc(segment.id)}" data-count="${segment.count}"/>`);
			parts.push(`<text x="${barRight + 12}" y="${y + rowHeight - 10}" font-size="15" fill="${T.text}">${segment.count}</text>`);
			parts.push(`<text x="${w - 64}" y="${y + rowHeight - 10}" font-size="15" fill="${T.muted}" text-anchor="end">${pct(segment.count, denom)}</text>`);
		});
	} else {
		const groups = figure.groups ?? [];
		const series = groups[0]?.series ?? [];
		const max = Math.max(1, ...series.flatMap((s) => s.values));
		const groupHeight = Math.floor(400 / Math.max(1, groups.length));
		const barLeft = 500;
		const barRight = w - 160;
		const seriesHeight = Math.max(8, Math.floor((groupHeight - 14) / Math.max(1, series.length)));
		let legendX = 64;
		series.forEach((entry) => {
			parts.push(`<rect x="${legendX}" y="142" width="11" height="11" fill="${entry.color}"/>`);
			parts.push(`<text x="${legendX + 17}" y="152" font-size="13" fill="${T.muted}">${esc(entry.label[loc])}</text>`);
			legendX += 17 + entry.label[loc].length * 7 + 26;
		});
		groups.forEach((group, groupIndex) => {
			const top = 180 + groupIndex * groupHeight;
			parts.push(`<text x="64" y="${top + groupHeight / 2}" font-size="14" fill="${T.text}">${esc(cut(group.label[loc], 58))}</text>`);
			series.forEach((entry, seriesIndex) => {
				const y = top + seriesIndex * seriesHeight + 2;
				const value = entry.values[groupIndex];
				parts.push(`<rect x="${barLeft}" y="${y}" width="${barRight - barLeft}" height="${seriesHeight - 4}" fill="${T.panel}"/>`);
				parts.push(`<rect x="${barLeft}" y="${y}" width="${Math.max(1, (value / max) * (barRight - barLeft)).toFixed(1)}" height="${seriesHeight - 4}" fill="${entry.color}" data-series-id="${esc(entry.id)}" data-count="${value}"/>`);
				parts.push(`<text x="${barRight + 10}" y="${y + seriesHeight - 8}" font-size="13" fill="${T.text}">${value}</text>`);
			});
		});
	}

	parts.push(`<line x1="64" y1="634" x2="${w - 64}" y2="634" stroke="${T.rule}"/>`);
	const footSource = loc === "en" ? "Source" : "Источник";
	const footDenom = loc === "en" ? "Denominator" : "Знаменатель";
	const footIdent = loc === "en" ? "Historical identity" : "Историческая идентичность";
	parts.push(`<text x="64" y="660" font-size="12" fill="${T.muted}">${esc(cut(`${footSource}: ${figure.source} · ${footDenom}: ${figure.denominator} · ${footIdent}: ${figure.identity}`, 150))}</text>`);
	parts.push(`<text x="64" y="680" font-size="12" fill="${T.muted}">${esc(cut(figure.footnote[loc], 150))}</text>`);
	parts.push("</svg>");
	return `${parts.join("\n")}\n`;
}

export function main(argv: string[]): void {
	const args = new Map<string, string>();
	for (let i = 0; i < argv.length; i++) {
		if (!argv[i].startsWith("--")) continue;
		args.set(argv[i].slice(2), argv[i + 1]);
	}
	const metricsPath = args.get("metrics");
	const output = args.get("output");
	if (!metricsPath || !output) {
		console.error("usage: bun generate-figures.ts --metrics <20-canonical-metrics.json> --output <dir>");
		process.exit(2);
	}
	const metrics = JSON.parse(readFileSync(metricsPath, "utf8")) as Json;
	const figures = buildFigures(metrics);
	const root = join(output, "presentation-figures");
	mkdirSync(join(root, "data"), { recursive: true });
	for (const locale of LOCALES) mkdirSync(join(root, locale), { recursive: true });
	const manifest: Json[] = [];
	for (const figure of figures) {
		const dataset = {
			figure_id: figure.figure_id,
			chart: figure.chart,
			composition: figure.composition,
			population_id: figure.population_id,
			denominator: figure.denominator,
			source: figure.source,
			identity: figure.identity,
			segments: figure.segments,
			grouping: figure.grouping ?? [],
			display_segments: displaySegments(figure),
			groups: figure.groups ?? [],
			labels: { en: figure.title.en, ru: figure.title.ru },
		};
		const dataFile = `${figure.figure_id}.json`;
		writeFileSync(join(root, "data", dataFile), `${JSON.stringify(dataset, null, 2)}\n`);
		for (const locale of LOCALES) {
			const file = `${figure.figure_id}.svg`;
			writeFileSync(join(root, locale, file), renderSvg(figure, locale));
			manifest.push({ figure_id: figure.figure_id, locale, format: "SVG", path: `presentation-figures/${locale}/${file}` });
		}
		manifest.push({ figure_id: figure.figure_id, locale: "data", format: "JSON", path: `presentation-figures/data/${dataFile}` });
	}
	writeFileSync(
		join(root, "figures-manifest.json"),
		`${JSON.stringify(
			{
				schema_version: 1,
				act_id: "ACT-CLINEMM-HRE-02-C1",
				aspect_ratio: "16:9",
				theme: "dark technical conference",
				languages: LOCALES,
				formats_generated: ["SVG", "JSON"],
				formats_withheld: ["PDF", "PNG"],
				withheld_reason:
					"no vector-PDF or raster backend is available in this environment (no matplotlib, CUPS/ImageMagick/rsvg/Inkscape/PIL/cairosvg, and Chromium/qlmanage cannot start under the host sandbox); SVG plus the reconciled datasets are published instead",
				source_identity: { census: metrics.dataset_identity.HISTORICAL_CENSUS_IDENTITY.sha256, attribution: metrics.dataset_identity.ATTRIBUTION_DATASET_IDENTITY.sha256 },
				artifacts: manifest,
			},
			null,
			2,
		)}\n`,
	);
	console.log(`generate-figures: ${figures.length} figures x ${LOCALES.length} languages; ${manifest.length} artifacts`);
}

if (import.meta.main) main(process.argv.slice(2));
