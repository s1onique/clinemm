/**
 * ACT-CLINEMM-HRE-02-C1 — measurement primitives shared by the derivation and the verifier.
 *
 * Nothing here states a count by hand: aggregates are computed from the joined
 * per-commit records. Every metric envelope carries its numerator, denominator,
 * population, filter definition, time convention and input digests.
 */

import {
	type Corpus,
	type DayBucket,
} from "./dataset.ts";

export const ACT_ID = "ACT-CLINEMM-HRE-02-C1";
export const TIME_CONVENTION =
	"Europe/Amsterdam calendar day from the census author_day_local field over author timestamps";
export const PARTIAL_DAY = "2026-12-16";
export const LAST_COMPLETE_DAY = "2026-12-15";
export const WINDOW_LENGTHS = [7, 14, 30] as const;

/** Days between two ISO days (b - a). */
export function dayDiff(a: string, b: string): number {
	return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function addDays(day: string, n: number): string {
	return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

export function round(value: number, places = 4): number {
	return Number(value.toFixed(places));
}

export function share(numerator: number, denominator: number, places = 6): number {
	if (denominator === 0) return Number.NaN;
	return round(numerator / denominator, places);
}

export function sum(values: number[]): number {
	return values.reduce((a, b) => a + b, 0);
}

export function countBy<T>(items: T[], key: (item: T) => string): Record<string, number> {
	const out: Record<string, number> = {};
	for (const item of items) {
		const k = key(item);
		out[k] = (out[k] ?? 0) + 1;
	}
	return out;
}

export function sortedEntries(record: Record<string, number>, direction: "asc" | "desc" = "desc"): [string, number][] {
	const entries = Object.entries(record);
	entries.sort((a, b) => (direction === "desc" ? b[1] - a[1] : a[1] - b[1]) || a[0].localeCompare(b[0]));
	return entries;
}

/** Day index over the joined population, built from the authoritative local-day field. */
export function buildDayIndex(corpus: Corpus): Map<string, DayBucket> {
	const index = new Map<string, DayBucket>();
	for (const record of corpus.census) {
		const day = corpus.classificationBySha.get(record.sha)?.author_day_local;
		if (!day) throw new Error(`census record ${record.sha} has no author_day_local in 02-commit-classification.csv`);
		const bucket = index.get(day) ?? { all: 0, fork: 0, shared: 0, production: 0 };
		bucket.all += 1;
		if (record.origin === "FORK_EXCLUSIVE") {
			bucket.fork += 1;
			if (record.production_changed) bucket.production += 1;
		} else {
			bucket.shared += 1;
		}
		index.set(day, bucket);
	}
	return index;
}

/** Inclusive [start, end] window totals. */
export function windowTotals(index: Map<string, DayBucket>, start: string, end: string): DayBucket {
	const out: DayBucket = { all: 0, fork: 0, shared: 0, production: 0 };
	for (let day = start; day <= end; day = addDays(day, 1)) {
		const bucket = index.get(day);
		if (!bucket) continue;
		out.all += bucket.all;
		out.fork += bucket.fork;
		out.shared += bucket.shared;
		out.production += bucket.production;
	}
	return out;
}

export interface EpochBoundary {
	id: string;
	label: string;
	milestone: string;
	startDay: string;
	endDayExclusive: string;
	inclusivity: string;
	days: number;
}

/**
 * Epoch boundaries recovered from 41-architectural-epochs.json. The declared epochs form
 * a half-open partition [start, next milestone start); the final epoch is closed by the
 * census capture day, not by a milestone, so its end is capture+1 and it is truncated by
 * the capture boundary. This is the one calendar repair (D09): the predecessor's EPOCH-6
 * day count was inclusive while EPOCH-1..5 were half-open, so the day column mixed two
 * conventions.
 */
export function epochBoundaries(corpus: Corpus): EpochBoundary[] {
	const declared = corpus.epochsDeclared;
	const captureEnd = addDays(PARTIAL_DAY, 1);
	return declared.map((epoch, i) => {
		const next = declared[i + 1];
		const endDayExclusive = next ? next.startDay : captureEnd;
		return {
			id: epoch.id,
			label: epoch.label,
			milestone: epoch.milestone,
			startDay: epoch.startDay,
			endDayExclusive,
			inclusivity: next ? "HALF_OPEN_[start,next_milestone_start)" : "HALF_OPEN_[start,capture_day+1)",
			days: dayDiff(epoch.startDay, endDayExclusive),
		};
	});
}

/** ISO-8601 week label (weeks start Monday), matching the HRE-01 weekly series. */
export function isoWeekLabel(day: string): string {
	const date = new Date(`${day}T00:00:00Z`);
	const target = new Date(date);
	const dayNumber = (date.getUTCDay() + 6) % 7;
	target.setUTCDate(target.getUTCDate() - dayNumber + 3);
	const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
	const firstDayNumber = (firstThursday.getUTCDay() + 6) % 7;
	firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNumber + 3);
	const week = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
	return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Metric envelope: every published number states how it was produced. */
export interface MetricEnvelope {
	METRIC_ID: string;
	NUMERATOR: number | null;
	DENOMINATOR: number | null;
	VALUE: number | string | null;
	POPULATION_ID: string;
	FILTER_DEFINITION: string;
	TIME_CONVENTION: string;
	INPUT_DATASET_DIGEST: Record<string, string>;
	NOTE?: string;
}

export function metric(
	corpus: Corpus,
	id: string,
	options: {
		numerator?: number | null;
		denominator?: number | null;
		value?: number | string | null;
		population: string;
		filter: string;
		inputs: string[];
		note?: string;
	},
): MetricEnvelope {
	const digests: Record<string, string> = {};
	for (const key of options.inputs) {
		const digest = corpus.digests[key];
		if (!digest) throw new Error(`metric ${id} references unknown input digest ${key}`);
		digests[key] = digest;
	}
	return {
		METRIC_ID: id,
		NUMERATOR: options.numerator ?? null,
		DENOMINATOR: options.denominator ?? null,
		VALUE: options.value ?? null,
		POPULATION_ID: options.population,
		FILTER_DEFINITION: options.filter,
		TIME_CONVENTION: TIME_CONVENTION,
		INPUT_DATASET_DIGEST: digests,
		...(options.note ? { NOTE: options.note } : {}),
	};
}

