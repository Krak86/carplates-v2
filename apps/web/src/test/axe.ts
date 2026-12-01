import { configureAxe } from 'vitest-axe'

/**
 * axe for component tests (docs/accessibility-plan.md Step 2). jsdom has no layout engine, so the rules that need
 * rendering are off here and covered by the real-browser audit instead: `color-contrast` (no computed colors) and
 * `region` / `landmark-*` / `page-has-heading-one` (a component is a fragment, not a page; Layout's own test owns those).
 * Everything else (names, roles, ARIA validity, labels, tables, focus order hints) runs at WCAG 2.2 AA + best practice.
 *
 * Asserts on a readable list of `rule: node count` instead of vitest-axe's `toHaveNoViolations`, whose types still
 * augment the removed `Vi` namespace (vitest-axe 0.1.0) and whose diff is a wall of JSON.
 */
const axe = configureAxe({
  runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  rules: {
    'color-contrast': { enabled: false },
    region: { enabled: false },
    'landmark-one-main': { enabled: false },
    'page-has-heading-one': { enabled: false }
  }
})

export async function expectNoA11yViolations(container: Element): Promise<void> {
  const results = await axe(container).catch((e: unknown) => {
    // Surface what axe itself threw (CI once showed an empty message here), instead of a bare rejection.
    const err = e as { name?: string; message?: string; stack?: string } | undefined
    throw new Error(`axe failed to run: ${err?.name ?? typeof e} ${err?.message ?? String(e)}\n${err?.stack ?? ''}`)
  })
  const lines = results.violations.map(v => `${v.id}: ${v.nodes.length} node(s) - ${v.help}`)
  if (lines.length > 0) throw new Error(`axe violations:\n${lines.join('\n')}`)
}
