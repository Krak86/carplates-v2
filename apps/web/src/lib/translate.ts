/**
 * The `t` shape the pure helpers depend on. i18next 27's `TFunction` is a heavily overloaded type
 * whose return for a non-literal key is `string | object | detailed-result`, so it no longer assigns
 * to a plain `(key, options?) => string`. Helpers only pass literal-ish keys and read strings back;
 * the actual call is still type-checked by `t` at the component.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type Translate = (...args: any) => any
