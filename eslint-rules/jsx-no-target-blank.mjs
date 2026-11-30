/**
 * jsx-no-target-blank
 * `<a target="_blank">` without `rel="noopener"` (or `noreferrer`) lets the opened page reach `window.opener`
 * (reverse tabnabbing, CWE-1022). A dynamic `rel={expr}` is trusted (e.g. `ExternalLink` defaults it).
 * Local rule because eslint-plugin-react does not support ESLint 10.
 */

/** @param {any} attr */
function literalValue(attr) {
  const v = attr.value
  if (!v) return null
  if (v.type === 'Literal') return String(v.value)
  if (v.type === 'JSXExpressionContainer' && v.expression.type === 'Literal') return String(v.expression.value)
  if (
    v.type === 'JSXExpressionContainer' &&
    v.expression.type === 'TemplateLiteral' &&
    v.expression.expressions.length === 0
  ) {
    return v.expression.quasis.map(q => q.value.cooked).join('')
  }
  return undefined // dynamic
}

/** @param {any} node @param {string} name */
function findAttr(node, name) {
  return node.attributes.find(a => a.type === 'JSXAttribute' && a.name.type === 'JSXIdentifier' && a.name.name === name)
}

/** @type {import('eslint').Rule.RuleModule} */
export const jsxNoTargetBlank = {
  meta: {
    type: 'problem',
    docs: { description: 'target="_blank" links need rel="noopener noreferrer"' },
    schema: [],
    messages: {
      missing: 'target="_blank" needs rel="noopener noreferrer" (reverse tabnabbing).'
    }
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== 'JSXIdentifier' || (node.name.name !== 'a' && node.name.name !== 'area')) return
        const target = findAttr(node, 'target')
        if (!target || literalValue(target)?.toLowerCase() !== '_blank') return
        const rel = findAttr(node, 'rel')
        if (rel) {
          const value = literalValue(rel)
          if (value === undefined) return
          if (value && /\b(noopener|noreferrer)\b/i.test(value)) return
        }
        context.report({ node, messageId: 'missing' })
      }
    }
  }
}
