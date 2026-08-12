import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GuildConfigEntity } from '../database/entities/guild-config.entity';

/**
 * Owns the single-guild restriction and owner-configured settings
 * (log channel, mod role, OG role, nickname automation toggle).
 *
 * Per spec, the bot operates within exactly one guild, chosen via
 * /set-guild. Until that command has been run, no guild is "allowed" and
 * every interaction must be refused.
 */
@Injectable()
export class GuildConfigService {
  constructor(
    @InjectRepository(GuildConfigEntity)
    private readonly repo: Repository<GuildConfigEntity>,
  ) {}

  /** The bot only ever tracks a single active guild config row. */
  async getActiveConfig(): Promise<GuildConfigEntity | null> {
    const [first] = await this.repo.find({ take: 1 });
    return first ?? null;
  }

  async isGuildAllowed(guildId: string): Promise<boolean> {
    const config = await this.getActiveConfig();
    return config !== null && config.guildId === guildId;
  }

  /**
   * Sets (or replaces) the single guild the bot is restricted to.
   * Since the bot only ever supports one guild at a time, setting a new
   * guild id resets the row rather than appending a second guild.
   */
  async setGuild(guildId: string): Promise<GuildConfigEntity> {
    const existing = await this.getActiveConfig();
    if (existing && existing.guildId === guildId) {
      return existing;
    }
    if (existing) {
      await this.repo.delete({ guildId: existing.guildId });
    }
    const config = this.repo.create({ guildId, nicknameAutomationEnabled: true });
    return this.repo.save(config);
  }

  async setLogChannel(guildId: string, channelId: string): Promise<GuildConfigEntity> {
    return this.upsertField(guildId, { logChannelId: channelId });
  }

  async setModRole(guildId: string, roleId: string): Promise<GuildConfigEntity> {
    return this.upsertField(guildId, { modRoleId: roleId });
  }

  async setOgRole(guildId: string, roleId: string): Promise<GuildConfigEntity> {
    return this.upsertField(guildId, { ogRoleId: roleId });
  }

  async setNicknameAutomationEnabled(guildId: string, enabled: boolean): Promise<GuildConfigEntity> {
    return this.upsertField(guildId, { nicknameAutomationEnabled: enabled });
  }

  async markBackfillCompleted(guildId: string): Promise<GuildConfigEntity> {
    return this.upsertField(guildId, { backfillCompleted: true });
  }

  private async upsertField(
    guildId: string,
    patch: Partial<GuildConfigEntity>,
  ): Promise<GuildConfigEntity> {
    let config = await this.repo.findOne({ where: { guildId } });
    if (!config) {
      config = this.repo.create({ guildId });
    }
    Object.assign(config, patch);
    return this.repo.save(config);
  }
}
