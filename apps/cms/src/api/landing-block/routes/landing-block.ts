import { factories } from '@strapi/strapi'
import { PUBLISHED_ONLY_ROUTE } from '../../../utils/published-only'

export default factories.createCoreRouter('api::landing-block.landing-block', {
  only: ['find', 'findOne'],
  config: { find: PUBLISHED_ONLY_ROUTE, findOne: PUBLISHED_ONLY_ROUTE }
})
