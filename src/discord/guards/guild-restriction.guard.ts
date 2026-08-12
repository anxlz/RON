import { Injectable } from '@nestjs/common';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { DiscordCommandException } from '../filters/discord-command.exception';

/**
 * Enforces that the bot only ever acts within the single guild configured
 * via /set-guild. Any interaction originating from a different (or not yet
 * configured) guild is refused with an embed error rather than executed --
 * this must be checked before every command and every event handler runs.
 */
@Injectable()
export class GuildRestrictionGuard {
  constructor(private readonly guildConfigService: GuildConfigService) {}

  /**
   * Throws a DiscordCommandException if this guild isn't the configured
   * one. The /set-guild command itself is exempt from this check (it's how
   * the guild gets configured in the first place) -- callers must special-
   * case that command before invoking this guard.
   */
  async assertAllowed(guildId: string | null): Promise<void> {
    if (!guildId) {
      throw new DiscordCommandException(
        'Guild Required',
        'This bot only operates inside a configured Discord server, not in DMs.',
      );
    }
    const allowed = await this.guildConfigService.isGuildAllowed(guildId);
    if (!allowed) {
      throw new DiscordCommandException(
        'Unauthorized Guild',
        'This bot is not configured to operate in this server. Ask the server owner to run /set-guild.',
      );
    }
  }
}
