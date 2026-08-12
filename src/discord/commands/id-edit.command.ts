import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, GuildMember, SlashCommandBuilder } from 'discord.js';
import { MembersService } from '../../members/members.service';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { ModRoleGuard } from '../guards/mod-role.guard';
import { SlashCommand } from '../interfaces/slash-command.interface';
import { MembershipOrchestratorService } from '../membership-orchestrator.service';

@Injectable()
export class IdEditCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('id-edit')
    .setDescription("Manually edit a member's join ID (re-sequences other members automatically)")
    .addUserOption((option) =>
      option.setName('user').setDescription('The member to re-assign').setRequired(true),
    )
    .addIntegerOption((option) =>
      option
        .setName('new-id')
        .setDescription('The new join ID for this member')
        .setRequired(true)
        .setMinValue(1),
    );

  constructor(
    private readonly modRoleGuard: ModRoleGuard,
    private readonly membersService: MembersService,
    private readonly orchestrator: MembershipOrchestratorService,
  ) {}

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const guildId = interaction.guildId as string;
    await this.modRoleGuard.assertIsModerator(guildId, interaction.member as GuildMember);

    const targetUser = interaction.options.getUser('user', true);
    const newId = interaction.options.getInteger('new-id', true);

    const member = await this.membersService.findByDiscordUserId(guildId, targetUser.id);
    if (!member) {
      throw new DiscordCommandException(
        'Member Not Tracked',
        `${targetUser.tag} has no member record. They may need to rejoin or be included in a future backfill.`,
      );
    }
    if (member.isBot) {
      throw new DiscordCommandException('Invalid Target', 'Bot accounts never receive a join ID.');
    }

    await interaction.deferReply();

    const changes = await this.orchestrator.editMemberId(
      interaction.guild!,
      member.id,
      newId,
      interaction.user.id,
    );

    await interaction.editReply({
      embeds: [
        buildSuccessEmbed(
          'Join ID Updated',
          `${member.displayName} is now join ID #${newId}. ${changes.length - 1} other member(s) were re-sequenced to stay contiguous.`,
        ),
      ],
    });
  }
}
