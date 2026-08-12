import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LogEntryEntity, LogEventType } from '../database/entities/log-entry.entity';

export interface RecordLogEntryInput {
  guildId: string;
  eventType: LogEventType;
  subjectDiscordUserId: string;
  actorDiscordUserId?: string | null;
  beforeValue?: string | null;
  afterValue?: string | null;
  detail?: string | null;
}

/**
 * Persists the append-only audit trail. Actually *posting* the embed to the
 * configured log channel is done by DiscordLogPublisherService in the
 * discord module, which subscribes to this service's writes -- this keeps
 * the persistence layer decoupled from discord.js (per architecture notes).
 */
@Injectable()
export class LogService {
  private readonly logger = new Logger(LogService.name);
  private readonly subscribers: Array<(entry: LogEntryEntity) => void> = [];

  constructor(
    @InjectRepository(LogEntryEntity)
    private readonly repo: Repository<LogEntryEntity>,
  ) {}

  /** Allows the Discord layer to react to new log entries (e.g. post embeds). */
  onEntryRecorded(callback: (entry: LogEntryEntity) => void): void {
    this.subscribers.push(callback);
  }

  async record(input: RecordLogEntryInput): Promise<LogEntryEntity> {
    const entry = this.repo.create({
      guildId: input.guildId,
      eventType: input.eventType,
      subjectDiscordUserId: input.subjectDiscordUserId,
      actorDiscordUserId: input.actorDiscordUserId ?? null,
      beforeValue: input.beforeValue ?? null,
      afterValue: input.afterValue ?? null,
      detail: input.detail ?? null,
    });
    const saved = await this.repo.save(entry);
    this.logger.debug(`Logged ${saved.eventType} for ${saved.subjectDiscordUserId}`);
    for (const subscriber of this.subscribers) {
      try {
        subscriber(saved);
      } catch (err) {
        this.logger.error('Log subscriber threw an error', err as Error);
      }
    }
    return saved;
  }

  async findByGuild(guildId: string, limit = 100): Promise<LogEntryEntity[]> {
    return this.repo.find({
      where: { guildId },
      order: { timestamp: 'DESC' },
      take: limit,
    });
  }
}
