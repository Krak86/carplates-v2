import { Module } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'

import { AuthModule } from '../auth/auth.module.js'
import { CaRecallsModule } from '../ca-recalls/ca-recalls.module.js'
import { DataStatusModule } from '../data-status/data-status.module.js'
import { DbModule } from '../db/db.module.js'
import { MailModule } from '../mail/mail.module.js'
import { CatalogModule } from '../catalog/catalog.module.js'
import { PlateModule } from '../plate/plate.module.js'
import { StatsModule } from '../stats/stats.module.js'
import { throttleStorage } from '../common/throttle.js'
import { GraphqlService } from './graphql.service.js'

@Module({
  imports: [
    AuthModule,
    CatalogModule,
    PlateModule,
    StatsModule,
    CaRecallsModule,
    DataStatusModule,
    MailModule,
    DbModule,
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 60 }], storage: throttleStorage() })
  ],
  providers: [GraphqlService]
})
export class GraphqlModule {}
