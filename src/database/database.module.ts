import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfig } from '../config/configuration';
import { ApprovalRecordEntity } from './entities/approval-record.entity';
import { GuildConfigEntity } from './entities/guild-config.entity';
import { LogEntryEntity } from './entities/log-entry.entity';
import { MemberEntity } from './entities/member.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const appConfig = configService.get<AppConfig>('app')!;
        return {
          type: 'better-sqlite3' as const,
          database: appConfig.databasePath,
          entities: [MemberEntity, ApprovalRecordEntity, LogEntryEntity, GuildConfigEntity],
          synchronize: true,
        };
      },
    }),
    TypeOrmModule.forFeature([
      MemberEntity,
      ApprovalRecordEntity,
      LogEntryEntity,
      GuildConfigEntity,
    ]),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
