import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GuildConfigEntity } from '../database/entities/guild-config.entity';
import { GuildConfigService } from './guild-config.service';

@Module({
  imports: [TypeOrmModule.forFeature([GuildConfigEntity])],
  providers: [GuildConfigService],
  exports: [GuildConfigService],
})
export class GuildConfigModule {}
