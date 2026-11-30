/**
 * Shared iframe hardening for third-party embeds (YouTube, Google Maps, Sketchfab, carshow360, ...), CWE-1021.
 * Embeds need scripts + their own origin (storage, cookies) to run. Popups let their "open in ..." links work, and
 * `allow-popups-to-escape-sandbox` keeps the opened tab unsandboxed. Top navigation, forms and modals stay blocked.
 * Fullscreen and autoplay come from the `allow` attribute, not from `sandbox`.
 */
export const EMBED_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox'

export const EMBED_REFERRER_POLICY = 'strict-origin-when-cross-origin'
