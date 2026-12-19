import { factories } from '@strapi/strapi';

export default factories.createCoreRouter('api::landing-block.landing-block', { only: ['find', 'findOne'] });
