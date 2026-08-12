import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, GuildMember, SlashCommandBuilder } from 'discord.js';
import { ApprovalsService } from '../../approvals/approvals.service';
import { LogEventType } from '../../database/entities/log-entry.entity';
import { LogService } from '../../logging/log.service';
import { MembersService } from '../../members/members.service';
import { buildErrorEmbed, buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { ModRoleGuard } from '../guards/mod-role.guard';
import { SlashCommand } from '../interfaces/slash-command.interface';

@Injectable()
export class ApproveCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('approve')
    .setDescription('Approve a pending join ID assignment')
    .addStringOption((option) =>
      option.setName('id').setDescription('The join ID to approve').setRequired(true),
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

    const joinIdRaw = interaction.options.getString('id', true);
    const joinId = Number(joinIdRaw);
    if (!Number.isInteger(joinId) || joinId < 1) {
      throw new DiscordCommandException('Invalid Join ID', 'Provide a positive integer join ID.');
    }

    const member = await this.membersService.resolve(guildId, joinIdRaw);
    if (!member) {
      await interaction.reply({
        embeds: [buildErrorEmbed('Not Found', `No member with join ID #${joinId}.`)],
        ephemeral: true,
      });
      return;
    }

    const approval = await this.approvalsService.findByMemberId(member.id);
    if (!approval) {
      throw new DiscordCommandException(
        'Nothing To Approve',
        `Member #${joinId} has no pending approval record.`,
      );
    }

    await this.approvalsService.approve(approval.id, interaction.user.id);
    member.isPendingApproval = false;
    await this.membersService.save(member);

    await this.logService.record({
      guildId,
      eventType: LogEventType.APPROVAL_APPROVED,
      subjectDiscordUserId: member.discordUserId,
      actorDiscordUserId: interaction.user.id,
      afterValue: String(member.joinId),
    });

    // Verification-only display: name, username, and Discord ID as plain
    // text (no avatar image is attached, per the bot's no-images policy).
    await interaction.reply({
      embeds: [
        buildSuccessEmbed('Join ID Approved', `Join ID #${joinId} has been approved.`).addFields(
          [
            { name: '**Name**', value: `**${member.displayName}**`, inline: true },
            { name: '**Username**', value: `**${member.username}**`, inline: true },
            { name: '**Discord ID**', value: `**${member.discordUserId}**`, inline: false },
          ],
        ),
      ],
    });
  }
}
