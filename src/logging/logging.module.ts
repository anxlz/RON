import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LogEntryEntity } from '../database/entities/log-entry.entity';
import { LogService } from './log.service';

@Module({
  imports: [TypeOrmModule.forFeature([LogEntryEntity])],
  providers: [LogService],
  exports: [LogService],
})
export class LoggingModule {}
