/**
 * WL-B fixture — an in-memory session store.
 *
 * Entries expire once their age exceeds `ttlMs`. `storedAt` and the age
 * computation both read the single injected clock `now`.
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
