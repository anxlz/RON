import { Injectable } from '@nestjs/common';
import { ChannelType, ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { LogEventType } from '../../database/entities/log-entry.entity';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { LogService } from '../../logging/log.service';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { OwnerOnlyGuard } from '../guards/owner-only.guard';
import { SlashCommand } from '../interfaces/slash-command.interface';

@Injectable()
export class SetLogChannelCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('set-log-channel')
    .setDescription('(Server owner only) Set the channel where the bot posts its event log')
    .addChannelOption((option) =>
      option
        .setName('channel')
        .setDescription('The channel to post log entries and approval embeds to')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(true),
    );

  constructor(
    private readonly ownerOnlyGuard: OwnerOnlyGuard,
    private readonly guildConfigService: GuildConfigService,
    private readonly logService: LogService,
  ) {}

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    if (!interaction.guild) {
      throw new DiscordCommandException('Guild Required', 'This command must be run inside a server.');
    }
    this.ownerOnlyGuard.assertIsOwner(interaction.guild, interaction.user.id);

    const channel = interaction.options.getChannel('channel', true);

    await this.guildConfigService.setLogChannel(interaction.guild.id, channel.id);

    await this.logService.record({
      guildId: interaction.guild.id,
      eventType: LogEventType.CONFIG_CHANGED,
      subjectDiscordUserId: interaction.user.id,
      actorDiscordUserId: interaction.user.id,
      afterValue: channel.id,
      detail: 'Log channel configured.',
    });

    await interaction.reply({
      embeds: [buildSuccessEmbed('Log Channel Set', `Event logs will now be posted to <#${channel.id}>.`)],
    });
  }
}
