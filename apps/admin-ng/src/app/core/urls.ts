/** Every URL the admin talks to lives here (same origin; dev proxy in `proxy.conf.json`). */
export const API_BASE = '/api'
export const SESSION_URL = `${API_BASE}/auth/me`
export const GRAPHQL_URL = `${API_BASE}/graphql`
/** The public site, where sign-in happens (the session cookie is shared on the same origin). */
export const SIGN_IN_URL = '/'
