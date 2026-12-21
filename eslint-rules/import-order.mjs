/**
 * no-external-after-internal
 * Keeps every file's import block in the order: external → blank line → internal → styles.
 *  - warns when an external package import appears after an internal one
 *    (`@/…` alias or a relative path; `@carplates/*` workspace packages count as external);
 *  - warns (autofixable) when the first internal import does not follow the external block
 *    after exactly one blank line.
 */
// "internal" = this package's own source (the @/ alias or a relative path).
// Workspace packages (@carplates/*) group with third-party deps.
const isInternal = source => source.startsWith('@/') || source.startsWith('.')

const isStyle = source => /\.(css|scss|sass|less)$/.test(source)

/** @type {import('eslint').Rule.RuleModule} */
export const noExternalAfterInternal = {
  meta: {
    type: 'suggestion',
    fixable: 'whitespace',
    docs: { description: 'external imports must precede internal (@/, relative) imports, separated by a blank line' },
    schema: [],
    messages: {
      order: 'External import "{{source}}" appears after an internal import — move external packages first.',
      blankLine: 'Separate external imports from internal ones with exactly one blank line.'
    }
  },
  create(context) {
    let seenInternal = false
    /** The import declaration directly before the current one (any kind), or null. */
    let previous = null
    return {
      ImportDeclaration(node) {
        const source = node.source.value
        const prev = previous
        previous = node
        // side-effect imports (import './x') are often position-sensitive — skip
        if (typeof source !== 'string' || isStyle(source) || node.specifiers.length === 0) return
        if (isInternal(source)) {
          if (!seenInternal && prev && isExternalImport(prev)) {
            // gap = lines between the end of the external block and this import (comments count as content, so skip them)
            const gap = node.loc.start.line - prev.loc.end.line - 1
            const between = context.sourceCode.getCommentsBefore(node).length
            if (gap === 0 && between === 0) {
              context.report({
                node,
                messageId: 'blankLine',
                fix: fixer => fixer.insertTextAfter(prev, '\n')
              })
            }
          }
          seenInternal = true
          return
        }
        if (seenInternal) {
          context.report({ node, messageId: 'order', data: { source } })
        }
      }
    }
  }
}

function isExternalImport(node) {
  const source = node.source.value
  return typeof source === 'string' && !isInternal(source) && !isStyle(source) && node.specifiers.length > 0
}
