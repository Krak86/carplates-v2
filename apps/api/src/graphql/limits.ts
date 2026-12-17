import { GraphQLError } from 'graphql'
import type {
  DocumentNode,
  FragmentDefinitionNode,
  GraphQLNamedType,
  GraphQLSchema,
  SelectionSetNode,
  ValidationContext,
  ValidationRule
} from 'graphql'

/** Query limits (a public, unauthenticated graph): deep, alias-heavy or fan-out-heavy queries are refused before execution. */
export const MAX_DEPTH = 8
export const MAX_ALIASES = 15
/** A field costs 1; a list field multiplies what is under it by `LIST_FACTOR`. `makes { models { recalls } }` (~1100) is refused, `make(id) { models { recalls } }` (~110) is not. */
export const MAX_COST = 1000
export const LIST_FACTOR = 10

export type QueryStats = { depth: number; aliases: number; cost: number }

// Types are read structurally (`getFields`, the printed `[T!]!` form), never with `instanceof`/`isListType`: graphql 17 ships an
// ESM and a CJS build, and a schema built by one must not be inspected with the helpers of the other.
type Composite = GraphQLNamedType & { getFields: () => Record<string, { type: { toString: () => string } }> }
const isComposite = (t: GraphQLNamedType | null | undefined): t is Composite => !!t && 'getFields' in t

type Walk = { schema: GraphQLSchema; fragments: Map<string, FragmentDefinitionNode>; stats: QueryStats }

/** Cost of a selection set under `parent`; records depth and aliases on the way. Fragments are inlined, cycles are cut. */
function walk(w: Walk, set: SelectionSetNode, parent: Composite | null, depth: number, seen: Set<string>): number {
  let cost = 0
  for (const sel of set.selections) {
    if (sel.kind === 'InlineFragment') {
      const on = sel.typeCondition ? w.schema.getType(sel.typeCondition.name.value) : parent
      cost += walk(w, sel.selectionSet, isComposite(on) ? on : parent, depth, seen)
    } else if (sel.kind === 'FragmentSpread') {
      const name = sel.name.value
      const frag = w.fragments.get(name)
      if (!frag || seen.has(name)) continue
      const on = w.schema.getType(frag.typeCondition.name.value)
      cost += walk(w, frag.selectionSet, isComposite(on) ? on : parent, depth, new Set(seen).add(name))
    } else {
      // Introspection (`__typename`, `__schema`) is free and uncounted; it is off in production anyway.
      if (sel.name.value.startsWith('__')) continue
      if (sel.alias) w.stats.aliases++
      w.stats.depth = Math.max(w.stats.depth, depth)
      let own = 1
      if (sel.selectionSet) {
        const printed = parent?.getFields()[sel.name.value]?.type.toString() ?? ''
        const inner = w.schema.getType(printed.replace(/[[\]!]/g, ''))
        const sub = walk(w, sel.selectionSet, isComposite(inner) ? inner : null, depth + 1, seen)
        own += printed.replace(/!$/, '').startsWith('[') ? sub * LIST_FACTOR : sub
      }
      cost += own
    }
  }
  return cost
}

/** Depth, alias count and cost of a document (the worst operation for depth/cost, the whole document for aliases). */
export function analyzeQuery(schema: GraphQLSchema, doc: DocumentNode): QueryStats {
  const fragments = new Map<string, FragmentDefinitionNode>()
  for (const d of doc.definitions) if (d.kind === 'FragmentDefinition') fragments.set(d.name.value, d)
  const stats: QueryStats = { depth: 0, aliases: 0, cost: 0 }
  for (const d of doc.definitions) {
    if (d.kind !== 'OperationDefinition') continue
    const root =
      d.operation === 'query' ? schema.getQueryType() : d.operation === 'mutation' ? schema.getMutationType() : null
    stats.cost = Math.max(
      stats.cost,
      walk({ schema, fragments, stats }, d.selectionSet, isComposite(root) ? root : null, 1, new Set())
    )
  }
  return stats
}

/** One validation rule for all three limits. */
export const queryLimitsRule: ValidationRule = (context: ValidationContext) => ({
  Document(doc): void {
    const schema = context.getSchema()
    if (!schema) return
    const s = analyzeQuery(schema, doc)
    if (s.depth > MAX_DEPTH)
      context.reportError(new GraphQLError(`Query is too deep: ${s.depth} levels, the limit is ${MAX_DEPTH}.`))
    if (s.aliases > MAX_ALIASES)
      context.reportError(new GraphQLError(`Too many aliases: ${s.aliases}, the limit is ${MAX_ALIASES}.`))
    if (s.cost > MAX_COST)
      context.reportError(
        new GraphQLError(
          `Query is too expensive: cost ${s.cost}, the limit is ${MAX_COST}. Ask for fewer nested lists.`
        )
      )
  }
})
