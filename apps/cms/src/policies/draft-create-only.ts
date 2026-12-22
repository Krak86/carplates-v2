import { allowsCreateRequest, type PolicyRequest } from '../utils/published-only'

// Global policy `global::draft-create-only`, see src/utils/published-only.ts
export default (policyContext: PolicyRequest): boolean => allowsCreateRequest(policyContext)
