import { Module } from '@nestjs/common'

import { CmsAdminController } from './cms-admin.controller.js'
import { CmsDraftsService } from './cms-drafts.service.js'

@Module({ controllers: [CmsAdminController], providers: [CmsDraftsService] })
export class CmsModule {}
