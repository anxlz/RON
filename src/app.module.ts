import { Module } from '@nestjs/common';
import { ApprovalsModule } from './approvals/approvals.module';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { DiscordModule } from './discord/discord.module';
import { GuildConfigModule } from './guild-config/guild-config.module';
import { IdSequencerModule } from './id-sequencer/id-sequencer.module';
import { LoggingModule } from './logging/logging.module';
import { MembersModule } from './members/members.module';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    MembersModule,
    IdSequencerModule,
    ApprovalsModule,
    LoggingModule,
    GuildConfigModule,
    DiscordModule,
  ],
})
export class AppModule {}
