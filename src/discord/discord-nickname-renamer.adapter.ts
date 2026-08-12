import { Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { INicknameRenamer } from '../nickname-sync/nickname-sync.service';
import { DiscordClientService } from './discord-client.service';

/**
 * Concrete, Discord.js-backed implementation of the nickname renamer port.
 * Never throws on a permissions failure -- returns false so the caller can
 * log it and continue processing the rest of a batch, per spec ("do not
 * silently fail on rename permission errors; log the failure and continue
 * processing other members").
 */
@Injectable()
export class DiscordNicknameRenamerAdapter implements INicknameRenamer {
  private readonly logger = new Logger(DiscordNicknameRenamerAdapter.name);

  constructor(
    @Inject(forwardRef(() => DiscordClientService))
    private readonly discordClientService: DiscordClientService,
  ) {}

  async renameMember(guildId: string, discordUserId: string, newNickname: string): Promise<boolean> {
    try {
      const guild = await this.discordClientService.client.guilds.fetch(guildId);
      const member = await guild.members.fetch(discordUserId);
      await member.setNickname(newNickname);
      return true;
    } catch (err) {
      this.logger.warn(
        `Could not rename ${discordUserId} in guild ${guildId}: ${(err as Error).message}`,
      );
      return false;
    }
  }
}
