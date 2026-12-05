/**
 * WL-B fixture — the caller that produces the observed symptom.
 *
 * The defect lives HERE: the service passes `ttlMs` in SECONDS while
 * `SessionStore` interprets the same field in MILLISECONDS. A 1800 "second"
 * TTL therefore becomes 1800 ms — about 30 seconds of real retention, and with
 * the store's own 30-minute default never applied, sessions are dropped
 * almost immediately.
 *
 * The other three candidate causes are contradicted by the source:
 *   - CLOCK_DRIFT: the store uses ONE injected clock for both `storedAt` and
 *     the age computation, so no clock skew is possible.
 *   - KEY_COLLISION: keys are used verbatim in a Map; nothing rewrites them.
 *   - WRITE_THROUGHPUT: `put` is synchronous and unbounded; there is no
 *     eviction or backpressure path.
 */

import { SessionStore } from "./store.mjs";

export class SessionService {
	constructor(options = {}) {
		this.store = new SessionStore(options);
		// The TTL is configured in seconds, as the operations team documents.
		this.store.ttlMs = (options.ttlSeconds ?? 1800) * 1000;
	}

	signIn(userId, session) {
		this.store.put(userId, session);
		return session;
	}

	signOut(userId) {
		this.store.entries.delete(userId);
	}

	isSignedIn(userId) {
		return this.store.get(userId) !== undefined;
	}
}
