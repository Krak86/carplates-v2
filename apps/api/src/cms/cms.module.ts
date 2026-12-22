import { Module } from '@nestjs/common'

import { CmsAdminController } from './cms-admin.controller.js'
import { CmsDraftsService } from './cms-drafts.service.js'
import { CmsStoryCreateController } from './cms-story-create.controller.js'
import { CmsStoryCreateService } from './cms-story-create.service.js'

@Module({
  controllers: [CmsAdminController, CmsStoryCreateController],
  providers: [CmsDraftsService, CmsStoryCreateService]
})
export class CmsModule {}
