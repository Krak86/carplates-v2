import { Module } from '@nestjs/common'

import { loadEnv, aiChatEnabled } from '../env.js'
import { CHAT_PROVIDER } from './chat-provider.js'
import { ChatController } from './chat.controller.js'
import { ChatService } from './chat.service.js'
import { FakeChatProvider } from './fake-chat.provider.js'

@Module({
  controllers: [ChatController],
  providers: [
    ChatService,
    // Step 1: only the fake provider exists; null = chat not configured. The Gemini provider is chosen here once its key is set.
    {
      provide: CHAT_PROVIDER,
      useFactory: (): FakeChatProvider | null => (aiChatEnabled(loadEnv()) ? new FakeChatProvider() : null)
    }
  ]
})
export class ChatModule {}
