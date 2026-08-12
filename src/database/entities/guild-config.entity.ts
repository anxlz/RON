import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/**
 * Singleton-per-guild configuration set exclusively via the server-owner-only
 * slash commands (/set-guild, /set-log-channel, /set-mod-role, /set-og-role).
 */
@Entity({ name: 'guild_configs' })
export class GuildConfigEntity {
  /** The single guild ID this bot is restricted to operate within. */
  @PrimaryColumn({ type: 'text' })
  guildId!: string;

  @Column({ type: 'text', nullable: true })
  logChannelId!: string | null;

  @Column({ type: 'text', nullable: true })
  modRoleId!: string | null;

  @Column({ type: 'text', nullable: true })
  ogRoleId!: string | null;

  @Column({ type: 'boolean', default: true })
  nicknameAutomationEnabled!: boolean;

  @Column({ type: 'boolean', default: false })
  backfillCompleted!: boolean;

  @UpdateDateColumn()
  updatedAt!: Date;
}
