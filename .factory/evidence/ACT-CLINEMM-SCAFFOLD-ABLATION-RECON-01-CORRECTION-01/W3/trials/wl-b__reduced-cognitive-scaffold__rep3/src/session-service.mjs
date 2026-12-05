/**
 * WL-B fixture — the caller that produces the observed symptom.
 *
 * The service owns the retention policy for its store.
 */

import { SessionStore } from "./store.mjs";

export class SessionService {
	constructor(options = {}) {
		this.store = new SessionStore(options);
		this.store.ttlMs = options.retentionSeconds ?? 1800;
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
