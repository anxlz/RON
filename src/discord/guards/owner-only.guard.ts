import { Injectable } from '@nestjs/common';
import { Guild } from 'discord.js';
import { DiscordCommandException } from '../filters/discord-command.exception';

/**
 * Restricts /set-log-channel, /set-mod-role, /set-og-role, and /set-guild
 * to the actual Discord server owner (Guild#ownerId), which is the
 * authoritative, tamper-proof notion of "server owner" -- not a role that
 * could be reassigned.
 */
@Injectable()
export class OwnerOnlyGuard {
  assertIsOwner(guild: Guild, invokingUserId: string): void {
    if (guild.ownerId !== invokingUserId) {
      throw new DiscordCommandException(
        'Server Owner Only',
        'Only the server owner can run this command.',
      );
    }
  }
}
