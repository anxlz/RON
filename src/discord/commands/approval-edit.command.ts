import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, GuildMember, SlashCommandBuilder } from 'discord.js';
import { ApprovalsService } from '../../approvals/approvals.service';
import { LogEventType } from '../../database/entities/log-entry.entity';
import { LogService } from '../../logging/log.service';
import { MembersService } from '../../members/members.service';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { ModRoleGuard } from '../guards/mod-role.guard';
import { SlashCommand } from '../interfaces/slash-command.interface';

@Injectable()
export class ApprovalEditCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('approval-edit')
    .setDescription('Edit an existing approval record')
    .addStringOption((option) =>
      option
        .setName('id')
        .setDescription('The join ID whose approval record to edit')
        .setRequired(true),
    )
    .addIntegerOption((option) =>
      option
        .setName('new-join-id')
        .setDescription('The corrected join ID to record on the approval')
        .setRequired(true)
        .setMinValue(1),
    );

  constructor(
    private readonly modRoleGuard: ModRoleGuard,
    private readonly membersService: MembersService,
    private readonly approvalsService: ApprovalsService,
    private readonly logService: LogService,
  ) {}

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const guildId = interaction.guildId as string;
    await this.modRoleGuard.assertIsModerator(guildId, interaction.member as GuildMember);

    const query = interaction.options.getString('id', true);
    const newJoinId = interaction.options.getInteger('new-join-id', true);

    const member = await this.membersService.resolve(guildId, query);
    if (!member) {
      throw new DiscordCommandException('Not Found', `No member matches "${query}".`);
    }

    const approval = await this.approvalsService.findByMemberId(member.id);
    if (!approval) {
      throw new DiscordCommandException(
        'No Approval Record',
        `Member ${member.displayName} has no approval record to edit.`,
      );
    }

    const before = approval.joinId;
    await this.approvalsService.edit(approval.id, newJoinId, interaction.user.id);

    await this.logService.record({
      guildId,
      eventType: LogEventType.APPROVAL_EDITED,
      subjectDiscordUserId: member.discordUserId,
      actorDiscordUserId: interaction.user.id,
      beforeValue: String(before),
      afterValue: String(newJoinId),
      detail:
        'Approval record edited. Note: this does not itself move the member in the join-ID sequence -- use /id-edit for that.',
    });

    await interaction.reply({
      embeds: [
        buildSuccessEmbed(
          'Approval Record Edited',
          `Updated the approval record for ${member.displayName} from #${before} to #${newJoinId}.`,
        ),
      ],
    });
  }
}
