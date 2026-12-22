import { factories } from '@strapi/strapi'
import { DRAFT_CREATE_ROUTE, PUBLISHED_ONLY_ROUTE } from '../../../utils/published-only'

// `create` exists only here (the Vue admin's quick-create draft, apps/api `CMS_STORY_CREATE_TOKEN`): a token-only, draft-only route.
export default factories.createCoreRouter('api::data-story.data-story', {
  only: ['find', 'findOne', 'create'],
  config: { find: PUBLISHED_ONLY_ROUTE, findOne: PUBLISHED_ONLY_ROUTE, create: DRAFT_CREATE_ROUTE }
})
