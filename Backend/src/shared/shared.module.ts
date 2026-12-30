import { Global, Module } from '@nestjs/common';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { PrismaService } from './database/prisma.service';
import { RedisService } from './redis/redis.service';
import { LocalEmbeddings } from './local-embeddings';
import { EMBEDDING_PROVIDER } from './interfaces/embedding-provider.interface';

@Global()
@Module({
  imports: [
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
      newListener: false,
      removeListener: false,
      maxListeners: 20,
      verboseMemoryLeak: false,
      ignoreErrors: false,
    }),
  ],
  providers: [
    PrismaService,
    RedisService,
    {
      provide: EMBEDDING_PROVIDER,
      useClass: LocalEmbeddings,
    },
  ],
  exports: [PrismaService, RedisService, EMBEDDING_PROVIDER],
})
export class SharedModule {}
