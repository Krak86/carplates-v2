import { Logger, Module } from '@nestjs/common'

import { AuctionsModule } from '@/auctions/auctions.module.js'
import { aiChatModeWarning, aiChatProvider, loadEnv } from '@/env.js'
import { FuelModule } from '@/fuel/fuel.module.js'
import { PlateModule } from '@/plate/plate.module.js'
import { SemanticSearchModule } from '@/semantic-search/semantic-search.module.js'
import { SemanticSearchService } from '@/semantic-search/semantic-search.service.js'
import { StatsModule } from '@/stats/stats.module.js'
import { VinModule } from '@/vin/vin.module.js'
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
import { LocalChatProvider } from './local-chat.provider.js'
import { createLocalLlmPort } from './local-llm-client.js'
import { RoutedChatProvider } from './routed-chat.provider.js'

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
      // null = chat not configured (status says `disabled`, POST answers 503). Who answers: see `aiChatProvider`.
      provide: CHAT_PROVIDER,
      useFactory: (search: SemanticSearchService, tools: ChatTools, budget: ChatBudgetService): ChatProvider | null => {
        const env = loadEnv()
        const mode = aiChatProvider(env)
        if (mode === 'fake') return new FakeChatProvider()
        const warning = aiChatModeWarning(env)
        if (warning) new Logger(ChatModule.name).warn(warning)
        if (!mode) return null
        const cloud = (key: string): GeminiChatProvider =>
          new GeminiChatProvider(createGeminiPort(key), search, tools, budget, { model: env.GEMINI_CHAT_MODEL })
        const local = (): LocalChatProvider => new LocalChatProvider(createLocalLlmPort(env.LOCAL_LLM_URL), search)
        // Without a key `aiChatProvider` only ever answers `local`, so the other modes have one.
        if (mode === 'local' || !env.GEMINI_API_KEY) return new RoutedChatProvider({ mode: 'local', local: local() })
        const gemini = { provider: cloud(env.GEMINI_API_KEY), name: env.GEMINI_CHAT_MODEL }
        if (mode === 'gemini') return new RoutedChatProvider({ mode, cloud: gemini })
        return new RoutedChatProvider({
          mode,
          cloud: gemini,
          local: local(),
          localTimeoutMs: env.AI_CHAT_LOCAL_TIMEOUT_MS
        })
      },
      inject: [SemanticSearchService, ChatTools, ChatBudgetService]
    }
  ]
})
export class ChatModule {}
