import { Module } from '@nestjs/common'
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core'
import { ThrottlerModule } from '@nestjs/throttler'
import { SentryModule } from '@sentry/nestjs/setup'
import { ZodValidationPipe } from 'nestjs-zod'

import { AuthModule } from './auth/auth.module.js'
import { AllExceptionsFilter } from './common/all-exceptions.filter.js'
import { OriginGuard } from './common/origin.guard.js'
import { GLOBAL_THROTTLE, throttleStorage } from './common/throttle.js'
import { DbModule } from './db/db.module.js'
import { ContactModule } from './contact/contact.module.js'
import { CspModule } from './csp/csp.module.js'
import { DigestModule } from './digest/digest.module.js'
import { MailModule } from './mail/mail.module.js'
import { MissedModule } from './missed/missed.module.js'
import { FeaturesModule } from './features/features.module.js'
import { SettingsModule } from './settings/settings.module.js'
import { SharesModule, SharesStorageModule } from './shares/shares.module.js'
import { SyncModule } from './sync/sync.module.js'
import { FiStatsModule } from './fi-stats/fi-stats.module.js'
import { FuelModule } from './fuel/fuel.module.js'
import { FxModule } from './fx/fx.module.js'
import { ChatModule } from './chat/chat.module.js'
import { CardModule } from './card/card.module.js'
import { EvModule } from './ev/ev.module.js'
import { MotModule } from './mot/mot.module.js'
import { CaRecallsModule } from './ca-recalls/ca-recalls.module.js'
import { AlarmModule } from './alarm/alarm.module.js'
import { DreamModule } from './dream/dream.module.js'
import { LossesModule } from './losses/losses.module.js'
import { MarketModule } from './market/market.module.js'
import { RiaModule } from './ria/ria.module.js'
import { WantedModule } from './wanted/wanted.module.js'
import { AuctionsModule } from './auctions/auctions.module.js'
import { GenerationsModule } from './generations/generations.module.js'
import { NhtsaModule } from './nhtsa/nhtsa.module.js'
import { RdwModule } from './rdw/rdw.module.js'
import { VdbModule } from './vdb/vdb.module.js'
import { HealthController } from './health/health.controller.js'
import { PartnerThrottlerGuard } from './partners/partner-throttler.guard.js'
import { PartnersModule } from './partners/partners.module.js'
import { PhotosModule } from './photos/photos.module.js'
import { RaceModule } from './race/race.module.js'
import { PlateModule } from './plate/plate.module.js'
import { RecognizeModule } from './recognize/recognize.module.js'
import { SpeechModule } from './speech/speech.module.js'
import { Models3dModule } from './models3d/models3d.module.js'
import { Models360Module } from './models360/models360.module.js'
import { NewsModule } from './news/news.module.js'
import { StocksModule } from './stocks/stocks.module.js'
import { SocialModule } from './social/social.module.js'
import { ReviewsModule } from './reviews/reviews.module.js'
import { RoadSafetyModule } from './road-safety/road-safety.module.js'
import { McpModule } from './mcp/mcp.module.js'
import { SafetyModule } from './safety/safety.module.js'
import { SearchModule } from './search/search.module.js'
import { SemanticSearchModule } from './semantic-search/semantic-search.module.js'
import { SpaModule } from './spa/spa.module.js'
import { StatsModule } from './stats/stats.module.js'
import { LogsModule } from './logs/logs.module.js'
import { CmsModule } from './cms/cms.module.js'
import { UsageModule } from './usage/usage.module.js'
import { BrandsModule } from './brands/brands.module.js'
import { CatalogModule } from './catalog/catalog.module.js'
import { GraphqlModule } from './graphql/graphql.module.js'
import { DataStatusModule } from './data-status/data-status.module.js'
import { OriginModule } from './origin/origin.module.js'
import { ShowroomModule } from './showroom/showroom.module.js'
import { TuningModule } from './tuning/tuning.module.js'
import { VinModule } from './vin/vin.module.js'
import { WikiModule } from './wiki/wiki.module.js'
import { WikispecsModule } from './wikispecs/wikispecs.module.js'

@Module({
  imports: [
    SentryModule.forRoot(),
    ThrottlerModule.forRoot({ ...GLOBAL_THROTTLE, storage: throttleStorage() }),
    DbModule,
    MissedModule,
    MailModule,
    AuthModule,
    ContactModule,
    CspModule,
    DigestModule,
    FeaturesModule,
    SharesStorageModule,
    SharesModule,
    SyncModule,
    SettingsModule,
    PartnersModule,
    LogsModule,
    CmsModule,
    UsageModule,
    PlateModule,
    RaceModule,
    CardModule,
    BrandsModule,
    CatalogModule,
    GraphqlModule,
    OriginModule,
    ShowroomModule,
    TuningModule,
    DataStatusModule,
    RoadSafetyModule,
    VinModule,
    RecognizeModule,
    SpeechModule,
    NewsModule,
    SocialModule,
    StocksModule,
    ReviewsModule,
    Models3dModule,
    Models360Module,
    StatsModule,
    PhotosModule,
    SafetyModule,
    NhtsaModule,
    CaRecallsModule,
    WantedModule,
    AuctionsModule,
    AlarmModule,
    LossesModule,
    DreamModule,
    MarketModule,
    ChatModule,
    RiaModule,
    GenerationsModule,
    WikispecsModule,
    FiStatsModule,
    FuelModule,
    FxModule,
    EvModule,
    MotModule,
    RdwModule,
    VdbModule,
    SearchModule,
    SemanticSearchModule,
    McpModule,
    WikiModule,
    SpaModule
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: PartnerThrottlerGuard },
    { provide: APP_PIPE, useClass: ZodValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter }
  ]
})
export class AppModule {}
