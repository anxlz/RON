import { Injectable, Logger } from '@nestjs/common';
import { GuildMember, PartialGuildMember } from 'discord.js';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { MembershipOrchestratorService } from '../membership-orchestrator.service';

@Injectable()
export class GuildMemberRemoveListener {
  private readonly logger = new Logger(GuildMemberRemoveListener.name);

  constructor(
    private readonly guildConfigService: GuildConfigService,
    private readonly orchestrator: MembershipOrchestratorService,
  ) {}

  async handle(member: GuildMember | PartialGuildMember): Promise<void> {
    const allowed = await this.guildConfigService.isGuildAllowed(member.guild.id);
    if (!allowed) {
      return;
    }
    try {
      await this.orchestrator.handleMemberLeave(member.guild, member.id);
    } catch (err) {
      this.logger.error(
        `Failed to process guildMemberRemove for ${member.id}: ${(err as Error).message}`,
        (err as Error).stack,
      );
    }
  }
}
