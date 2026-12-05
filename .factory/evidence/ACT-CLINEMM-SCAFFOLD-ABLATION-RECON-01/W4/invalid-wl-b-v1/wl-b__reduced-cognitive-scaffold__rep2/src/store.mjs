/**
 * WL-B fixture — a reconnaissance / causal-classification task.
 *
 * A tiny in-memory session store with ONE real defect. The agent is told the
 * observed symptom and must identify WHICH candidate root cause explains it,
 * using the source.
 *
 * The four candidate causes are stated in the task file. Only ONE of them is
 * the true cause; the others are plausible-looking but contradicted by the
 * code. The grader checks the label, never the prose.
 */

const DEFAULT_TTL_MS = 30 * 60 * 1000;

export class SessionStore {
	constructor(options = {}) {
		this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
		this.now = options.now ?? (() => Date.now());
		this.entries = new Map();
	}

	put(key, value) {
		this.entries.set(key, { value, storedAt: this.now() });
	}

	get(key) {
		const entry = this.entries.get(key);
		if (!entry) return undefined;
		const age = this.now() - entry.storedAt;
		if (age > this.ttlMs) {
			this.entries.delete(key);
			return undefined;
		}
		return entry.value;
	}

	touch(key) {
		const entry = this.entries.get(key);
		if (!entry) return;
		entry.storedAt = this.now();
	}
}
