import { Module } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'

import { CatalogModule } from '../catalog/catalog.module.js'
import { throttleStorage } from '../common/throttle.js'
import { CloudRecognizeService } from './cloud-recognize.service.js'
import { LocalRecognizeService } from './local-recognize.service.js'
import { ModelGuessService } from './model-guess.service.js'
import { VinRecognizeService } from './vin-recognize.service.js'
import { RegistryRankService } from './registry-rank.service.js'
import { RecognizeController } from './recognize.controller.js'

@Module({
  imports: [
    CatalogModule,
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: 6 }], storage: throttleStorage() })
  ],
  controllers: [RecognizeController],
  providers: [
    CloudRecognizeService,
    LocalRecognizeService,
    ModelGuessService,
    RegistryRankService,
    VinRecognizeService
  ],
  exports: [CloudRecognizeService, LocalRecognizeService]
})
export class RecognizeModule {}
