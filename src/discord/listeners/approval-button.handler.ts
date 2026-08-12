import { Injectable } from '@nestjs/common';
import {
  ActionRowBuilder,
  ButtonInteraction,
  GuildMember,
  ModalBuilder,
  ModalSubmitInteraction,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { ApprovalsService } from '../../approvals/approvals.service';
import { LogEventType } from '../../database/entities/log-entry.entity';
import { LogService } from '../../logging/log.service';
import { MembersService } from '../../members/members.service';
import { buildErrorEmbed, buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { ModRoleGuard } from '../guards/mod-role.guard';
import { MembershipOrchestratorService } from '../membership-orchestrator.service';

const EDIT_ID_MODAL_PREFIX = 'edit-id-modal';
const EDIT_ID_INPUT_ID = 'new-join-id';

@Injectable()
export class ApprovalButtonHandler {
  constructor(
    private readonly modRoleGuard: ModRoleGuard,
    private readonly membersService: MembersService,
    private readonly approvalsService: ApprovalsService,
    private readonly logService: LogService,
    private readonly orchestrator: MembershipOrchestratorService,
  ) {}

  async handleButton(interaction: ButtonInteraction): Promise<void> {
    const [action, memberId] = interaction.customId.split(':');
    const guildId = interaction.guildId as string;

    await this.modRoleGuard.assertIsModerator(guildId, interaction.member as GuildMember);

    const member = await this.membersService.findById(memberId);
    if (!member) {
      throw new DiscordCommandException('Not Found', 'This member record no longer exists.');
    }

    switch (action) {
      case 'approve':
        await this.approve(interaction, member.id);
        return;
      case 'deny':
        await this.deny(interaction, member.id);
        return;
      case 'edit-id':
        await this.promptEditIdModal(interaction, member.id);
        return;
      case 'remove-id':
        await this.removeId(interaction, member.id);
        return;
      default:
        throw new DiscordCommandException('Unknown Action', `Unrecognized button action "${action}".`);
    }
  }

  async handleModalSubmit(interaction: ModalSubmitInteraction): Promise<void> {
    const [prefix, memberId] = interaction.customId.split(':');
    if (prefix !== EDIT_ID_MODAL_PREFIX) return;

    const guildId = interaction.guildId as string;
    await this.modRoleGuard.assertIsModerator(guildId, interaction.member as GuildMember);

    const raw = interaction.fields.getTextInputValue(EDIT_ID_INPUT_ID);
    const newId = Number(raw);
    if (!Number.isInteger(newId) || newId < 1) {
      throw new DiscordCommandException('Invalid ID', 'The new join ID must be a positive integer.');
    }

    const member = await this.membersService.findById(memberId);
    if (!member) {
      throw new DiscordCommandException('Not Found', 'This member record no longer exists.');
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
          `${member.displayName} is now join ID #${newId}. ${changes.length - 1} other member(s) were re-sequenced.`,
        ),
      ],
    });
  }

  private async approve(interaction: ButtonInteraction, memberId: string): Promise<void> {
    const member = await this.membersService.findById(memberId);
    if (!member) {
      throw new DiscordCommandException('Not Found', 'This member record no longer exists.');
    }
    const approval = await this.approvalsService.findByMemberId(memberId);
    if (!approval) {
      throw new DiscordCommandException('Nothing To Approve', 'No pending approval for this member.');
    }

    await this.approvalsService.approve(approval.id, interaction.user.id);
    member.isPendingApproval = false;
    await this.membersService.save(member);

    await this.logService.record({
      guildId: interaction.guildId as string,
      eventType: LogEventType.APPROVAL_APPROVED,
      subjectDiscordUserId: member.discordUserId,
      actorDiscordUserId: interaction.user.id,
      afterValue: String(member.joinId),
    });

    await interaction.reply({
      embeds: [buildSuccessEmbed('Approved', `Join ID #${member.joinId} approved by <@${interaction.user.id}>.`)],
    });
  }

  private async deny(interaction: ButtonInteraction, memberId: string): Promise<void> {
    const member = await this.membersService.findById(memberId);
    if (!member || member.joinId === null) {
      throw new DiscordCommandException('Nothing To Deny', 'This member has no active join ID.');
    }
    const approval = await this.approvalsService.findByMemberId(memberId);
    if (approval) {
      await this.approvalsService.delete(approval.id, interaction.user.id);
    }

    await interaction.deferReply();
    const deniedJoinId = member.joinId;
    await this.orchestrator.removeMemberId(interaction.guild!, member.id, interaction.user.id);

    await interaction.editReply({
      embeds: [
        buildErrorEmbed('Denied', `Join ID #${deniedJoinId} for ${member.displayName} was denied and removed.`),
      ],
    });
  }

  private async removeId(interaction: ButtonInteraction, memberId: string): Promise<void> {
    const member = await this.membersService.findById(memberId);
    if (!member || member.joinId === null) {
      throw new DiscordCommandException('No Join ID', 'This member does not have a join ID.');
    }

    await interaction.deferReply();
    const removedJoinId = member.joinId;
    const changes = await this.orchestrator.removeMemberId(interaction.guild!, member.id, interaction.user.id);

    await interaction.editReply({
      embeds: [
        buildSuccessEmbed(
          'Join ID Removed',
          `Removed join ID #${removedJoinId} from ${member.displayName}. ${changes.length - 1} member(s) re-sequenced.`,
        ),
      ],
    });
  }

  private async promptEditIdModal(interaction: ButtonInteraction, memberId: string): Promise<void> {
    const modal = new ModalBuilder()
      .setCustomId(`${EDIT_ID_MODAL_PREFIX}:${memberId}`)
      .setTitle('Edit Join ID');

    const input = new TextInputBuilder()
      .setCustomId(EDIT_ID_INPUT_ID)
      .setLabel('New join ID')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
    await interaction.showModal(modal);
  }
}
