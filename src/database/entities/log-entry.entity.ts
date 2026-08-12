import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export enum LogEventType {
  JOIN = 'JOIN',
  LEAVE = 'LEAVE',
  ID_ASSIGNED = 'ID_ASSIGNED',
  ID_RESEQUENCED = 'ID_RESEQUENCED',
  NICKNAME_CHANGED = 'NICKNAME_CHANGED',
  NICKNAME_FAILED = 'NICKNAME_FAILED',
  APPROVAL_APPROVED = 'APPROVAL_APPROVED',
  APPROVAL_EDITED = 'APPROVAL_EDITED',
  APPROVAL_DELETED = 'APPROVAL_DELETED',
  OG_ROLE_GRANTED = 'OG_ROLE_GRANTED',
  OG_ROLE_REVOKED = 'OG_ROLE_REVOKED',
  BACKFILL_COMPLETED = 'BACKFILL_COMPLETED',
  CONFIG_CHANGED = 'CONFIG_CHANGED',
}

/** Immutable audit log entry. Every write is append-only. */
@Entity({ name: 'log_entries' })
export class LogEntryEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text' })
  guildId!: string;

  @Column({ type: 'text' })
  eventType!: LogEventType;

  /** The Discord user ID this log entry is about. */
  @Column({ type: 'text' })
  subjectDiscordUserId!: string;

  /** Discord user ID of whoever triggered the action, if applicable (e.g. a moderator). */
  @Column({ type: 'text', nullable: true })
  actorDiscordUserId!: string | null;

  @Column({ type: 'text', nullable: true })
  beforeValue!: string | null;

  @Column({ type: 'text', nullable: true })
  afterValue!: string | null;

  @Column({ type: 'text', nullable: true })
  detail!: string | null;

  @CreateDateColumn()
  timestamp!: Date;
}
