import { Module } from '@nestjs/common'

import { AuctionsModule } from '../auctions/auctions.module.js'
import { FuelModule } from '../fuel/fuel.module.js'
import { loadEnv, aiChatProvider } from '../env.js'
import { PlateModule } from '../plate/plate.module.js'
import { SemanticSearchModule } from '../semantic-search/semantic-search.module.js'
import { SemanticSearchService } from '../semantic-search/semantic-search.service.js'
import { StatsModule } from '../stats/stats.module.js'
import { VinModule } from '../vin/vin.module.js'
import { ChatBudgetService } from './chat-budget.service.js'
import { CHAT_PROVIDER } from './chat-provider.js'
import type { ChatProvider } from './chat-provider.js'
import { ChatQualityController } from './chat-quality.controller.js'
import { ChatQualityService } from './chat-quality.service.js'
import { ChatUsageController } from './chat-usage.controller.js'
import { ChatUsageService } from './chat-usage.service.js'
import { ChatTools } from './chat-tools.js'
import { ChatTraceService } from './chat-trace.service.js'
import { ChatController } from './chat.controller.js'
import { ChatService } from './chat.service.js'
import { FakeChatProvider } from './fake-chat.provider.js'
import { createGeminiPort } from './gemini-client.js'
import { GeminiChatProvider } from './gemini.provider.js'

@Module({
  imports: [PlateModule, VinModule, StatsModule, AuctionsModule, FuelModule, SemanticSearchModule],
  controllers: [ChatController, ChatQualityController, ChatUsageController],
  providers: [
    ChatService,
    ChatBudgetService,
    ChatTraceService,
    ChatQualityService,
    ChatUsageService,
    ChatTools,
    {
      // null = chat not configured (status says `disabled`, POST answers 503). The dev fake wins over a key (see `aiChatProvider`).
      provide: CHAT_PROVIDER,
      useFactory: (search: SemanticSearchService, tools: ChatTools, budget: ChatBudgetService): ChatProvider | null => {
        const env = loadEnv()
        const kind = aiChatProvider(env)
        if (kind === 'fake') return new FakeChatProvider()
        if (kind !== 'gemini' || !env.GEMINI_API_KEY) return null
        return new GeminiChatProvider(createGeminiPort(env.GEMINI_API_KEY), search, tools, budget, {
          model: env.GEMINI_CHAT_MODEL
        })
      },
      inject: [SemanticSearchService, ChatTools, ChatBudgetService]
    }
  ]
})
export class ChatModule {}
