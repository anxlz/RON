import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, GuildMember, SlashCommandBuilder } from 'discord.js';
import { MembersService } from '../../members/members.service';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { ModRoleGuard } from '../guards/mod-role.guard';
import { SlashCommand } from '../interfaces/slash-command.interface';
import { MembershipOrchestratorService } from '../membership-orchestrator.service';

@Injectable()
export class IdRemoveCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('id-remove')
    .setDescription("Manually remove a member's join ID (re-sequences remaining members automatically)")
    .addUserOption((option) =>
      option.setName('user').setDescription('The member whose join ID to remove').setRequired(true),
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
    const member = await this.membersService.findByDiscordUserId(guildId, targetUser.id);
    if (!member || member.joinId === null) {
      throw new DiscordCommandException(
        'No Join ID',
        `${targetUser.tag} does not currently have a join ID.`,
      );
    }

    await interaction.deferReply();

    const removedJoinId = member.joinId;
    const changes = await this.orchestrator.removeMemberId(
      interaction.guild!,
      member.id,
      interaction.user.id,
    );

    await interaction.editReply({
      embeds: [
        buildSuccessEmbed(
          'Join ID Removed',
          `Removed join ID #${removedJoinId} from ${member.displayName}. ${changes.length - 1} other member(s) shifted down to stay contiguous.`,
        ),
      ],
    });
  }
}
