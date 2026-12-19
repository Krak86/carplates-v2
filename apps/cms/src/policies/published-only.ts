import { allowsRequest, type PolicyRequest } from '../utils/published-only'

// Global policy `global::published-only`, see src/utils/published-only.ts
export default (policyContext: PolicyRequest): boolean => allowsRequest(policyContext)
