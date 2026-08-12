import { Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, TextChannel } from 'discord.js';
import { LogEntryEntity, LogEventType } from '../database/entities/log-entry.entity';
import { GuildConfigService } from '../guild-config/guild-config.service';
import { LogService } from '../logging/log.service';
import { MembersService } from '../members/members.service';
import { buildInfoEmbed } from './embeds/embed-builder.util';
import { DiscordClientService } from './discord-client.service';

/**
 * Subscribes to LogService writes and mirrors relevant events to the
 * owner-configured log channel as branded embeds. Pending ID assignments
 * additionally get interactive Approve / Deny / Edit ID / Remove ID
 * buttons, usable only by members holding the configured mod role (enforced
 * in the button-interaction handler, not here).
 */
@Injectable()
export class DiscordLogPublisherService {
  private readonly logger = new Logger(DiscordLogPublisherService.name);

  constructor(
    @Inject(forwardRef(() => DiscordClientService))
    private readonly discordClientService: DiscordClientService,
    private readonly guildConfigService: GuildConfigService,
    private readonly logService: LogService,
    private readonly membersService: MembersService,
  ) {
    this.logService.onEntryRecorded((entry) => {
      this.publish(entry).catch((err) =>
        this.logger.error('Failed to publish log entry to log channel', err as Error),
      );
    });
  }

  private async publish(entry: LogEntryEntity): Promise<void> {
    const config = await this.guildConfigService.getActiveConfig();
    if (!config?.logChannelId || config.guildId !== entry.guildId) {
      return;
    }

    const channel = await this.discordClientService.client.channels
      .fetch(config.logChannelId)
      .catch(() => null);
    if (!channel || !(channel instanceof TextChannel)) {
      this.logger.warn(`Configured log channel ${config.logChannelId} is not a text channel.`);
      return;
    }

    const embed = buildInfoEmbed(this.titleFor(entry.eventType), this.descriptionFor(entry), [
      { name: 'Event', value: entry.eventType, inline: true },
      { name: 'Member', value: `<@${entry.subjectDiscordUserId}>`, inline: true },
      ...(entry.actorDiscordUserId
        ? [{ name: 'Actor', value: `<@${entry.actorDiscordUserId}>`, inline: true }]
        : []),
      ...(entry.beforeValue !== null ? [{ name: 'Before', value: entry.beforeValue, inline: true }] : []),
      ...(entry.afterValue !== null ? [{ name: 'After', value: entry.afterValue, inline: true }] : []),
      { name: 'Timestamp', value: entry.timestamp.toISOString(), inline: false },
    ]);

    let components: ActionRowBuilder<ButtonBuilder>[] = [];
    if (entry.eventType === LogEventType.ID_ASSIGNED) {
      const member = await this.membersService.findByDiscordUserId(
        entry.guildId,
        entry.subjectDiscordUserId,
      );
      if (member) {
        components = [this.buildApprovalButtons(member.id)];
      }
    }

    await channel.send({ embeds: [embed], components });
  }

  private buildApprovalButtons(memberId: string): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`approve:${memberId}`)
        .setLabel('Approve')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`deny:${memberId}`).setLabel('Deny').setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId(`edit-id:${memberId}`)
        .setLabel('Edit ID')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId(`remove-id:${memberId}`)
        .setLabel('Remove ID')
        .setStyle(ButtonStyle.Secondary),
    );
  }

  private titleFor(eventType: LogEventType): string {
    return eventType
      .split('_')
      .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
      .join(' ');
  }

  private descriptionFor(entry: LogEntryEntity): string {
    return entry.detail ?? `${this.titleFor(entry.eventType)} recorded.`;
  }
}
