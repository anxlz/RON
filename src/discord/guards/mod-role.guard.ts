import { Injectable } from '@nestjs/common';
import { GuildMember } from 'discord.js';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { DiscordCommandException } from '../filters/discord-command.exception';

/**
 * Restricts moderator-only actions (/approve, /approval-edit,
 * /approval-delete, /id-edit, /id-remove, and the log-channel Approve /
 * Deny / Edit ID / Remove ID buttons) to members holding the
 * owner-configured mod role.
 */
@Injectable()
export class ModRoleGuard {
  constructor(private readonly guildConfigService: GuildConfigService) {}

  async assertIsModerator(guildId: string, member: GuildMember): Promise<void> {
    const config = await this.guildConfigService.getActiveConfig();
    if (!config?.modRoleId) {
      throw new DiscordCommandException(
        'Moderator Role Not Configured',
        'The server owner has not set a moderator role yet. Run /set-mod-role first.',
      );
    }
    if (!member.roles.cache.has(config.modRoleId)) {
      throw new DiscordCommandException(
        'Moderator Only',
        'You need the configured moderator role to use this command or button.',
      );
    }
  }
}
