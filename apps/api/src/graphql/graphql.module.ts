import { Module } from '@nestjs/common'

import { AuthModule } from '../auth/auth.module.js'
import { CatalogModule } from '../catalog/catalog.module.js'
import { GraphqlService } from './graphql.service.js'

@Module({ imports: [AuthModule, CatalogModule], providers: [GraphqlService] })
export class GraphqlModule {}
