import { Injectable, Logger } from '@nestjs/common';
import { GuildMember } from 'discord.js';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { MembershipOrchestratorService } from '../membership-orchestrator.service';

@Injectable()
export class GuildMemberAddListener {
  private readonly logger = new Logger(GuildMemberAddListener.name);

  constructor(
    private readonly guildConfigService: GuildConfigService,
    private readonly orchestrator: MembershipOrchestratorService,
  ) {}

  async handle(member: GuildMember): Promise<void> {
    const allowed = await this.guildConfigService.isGuildAllowed(member.guild.id);
    if (!allowed) {
      return; // Bot is not configured for this guild; silently ignore events.
    }
    try {
      await this.orchestrator.handleMemberJoin(member);
    } catch (err) {
      this.logger.error(
        `Failed to process guildMemberAdd for ${member.id}: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }
}
