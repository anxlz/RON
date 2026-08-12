import { Inject, Injectable, Logger } from '@nestjs/common';

/**
 * Port that abstracts the actual Discord API call to rename a guild
 * member's nickname. Implemented by the Discord layer
 * (DiscordNicknameRenamer) and injected here so this service stays
 * unit-testable without a live discord.js client.
 */
export const NICKNAME_RENAMER = Symbol('NICKNAME_RENAMER');

export interface INicknameRenamer {
  /** Returns true on success, false on failure (e.g. missing permissions). */
  renameMember(guildId: string, discordUserId: string, newNickname: string): Promise<boolean>;
}

export interface NicknameSyncResult {
  discordUserId: string;
  newNickname: string;
  success: boolean;
}

/**
 * Formats and applies the "Name #ID" nickname convention. Never zero-pads
 * the ID. Automatically re-applied whenever a member's join ID changes
 * (e.g. due to a re-sequencing event) as long as the automation toggle is
 * enabled for the guild.
 */
@Injectable()
export class NicknameSyncService {
  private readonly logger = new Logger(NicknameSyncService.name);

  constructor(
    @Inject(NICKNAME_RENAMER)
    private readonly renamer: INicknameRenamer,
  ) {}

  static formatNickname(baseName: string, joinId: number): string {
    return `${baseName} #${joinId}`;
  }

  async syncOne(
    guildId: string,
    discordUserId: string,
    baseName: string,
    joinId: number,
  ): Promise<NicknameSyncResult> {
    const newNickname = NicknameSyncService.formatNickname(baseName, joinId);
    const success = await this.renamer.renameMember(guildId, discordUserId, newNickname);
    if (!success) {
      // Per spec: never silently fail. Log and continue -- the caller
      // (orchestrator) is responsible for writing this to the audit log
      // and moving on to the next member rather than aborting the batch.
      this.logger.warn(
        `Failed to rename nickname for ${discordUserId} in guild ${guildId} (likely missing permissions)`,
      );
    }
    return { discordUserId, newNickname, success };
  }

  async syncMany(
    guildId: string,
    members: { discordUserId: string; baseName: string; joinId: number }[],
  ): Promise<NicknameSyncResult[]> {
    const results: NicknameSyncResult[] = [];
    for (const member of members) {
      // Sequential on purpose: avoids hammering the Discord rate limit when
      // a large re-sequencing event affects many members at once.
      results.push(await this.syncOne(guildId, member.discordUserId, member.baseName, member.joinId));
    }
    return results;
  }
}
