import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, GuildMember, SlashCommandBuilder } from 'discord.js';
import { MembersService } from '../../members/members.service';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { ModRoleGuard } from '../guards/mod-role.guard';
import { SlashCommand } from '../interfaces/slash-command.interface';
import { MembershipOrchestratorService } from '../membership-orchestrator.service';

@Injectable()
export class IdBackfillCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('id-backfill')
    .setDescription(
      'One-time: assign join IDs to all existing members, ordered by server join date (oldest first)',
    );

  constructor(
    private readonly modRoleGuard: ModRoleGuard,
    private readonly membersService: MembersService,
    private readonly orchestrator: MembershipOrchestratorService,
  ) {}

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const guildId = interaction.guildId as string;
    await this.modRoleGuard.assertIsModerator(guildId, interaction.member as GuildMember);

    await interaction.deferReply();

    const guild = interaction.guild!;
    const discordMembers = await guild.members.fetch();

    // Ensure every current (non-bot) guild member has a member record before
    // we compute the backfill ordering, so nobody present at deploy time is
    // skipped just because they haven't triggered a guildMemberAdd event.
    for (const discordMember of discordMembers.values()) {
      const existing = await this.membersService.findByDiscordUserId(guildId, discordMember.id);
      if (!existing) {
        await this.membersService.recordJoin({
          guildId,
          discordUserId: discordMember.id,
          username: discordMember.user.username,
          displayName: discordMember.displayName,
          accountCreatedAt: discordMember.user.createdAt,
          guildJoinedAt: discordMember.joinedAt ?? new Date(),
          isBot: discordMember.user.bot,
        });
      }
    }

    const withoutJoinId = (await this.membersService.listAllWithoutJoinId(guildId)).filter(
      (member) => !member.isBot,
    );
    withoutJoinId.sort((a, b) => a.guildJoinedAt.getTime() - b.guildJoinedAt.getTime());

    if (withoutJoinId.length === 0) {
      throw new DiscordCommandException(
        'Nothing To Backfill',
        'Every tracked member already has a join ID, or backfill has already been run.',
      );
    }

    let assigned;
    try {
      assigned = await this.orchestrator.runBackfill(guild, withoutJoinId);
    } catch (err) {
      throw new DiscordCommandException('Backfill Already Run', (err as Error).message);
    }

    await interaction.editReply({
      embeds: [
        buildSuccessEmbed(
          'Backfill Complete',
          `Assigned join IDs #1 through #${assigned.length > 0 ? Math.max(...assigned.map((m) => m.joinId as number)) : 0} to ${assigned.length} existing member(s), ordered by server join date.`,
        ),
      ],
    });
  }
}
