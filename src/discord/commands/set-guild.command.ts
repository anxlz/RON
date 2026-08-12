import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { LogEventType } from '../../database/entities/log-entry.entity';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { LogService } from '../../logging/log.service';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { OwnerOnlyGuard } from '../guards/owner-only.guard';
import { SlashCommand } from '../interfaces/slash-command.interface';

@Injectable()
export class SetGuildCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('set-guild')
    .setDescription('(Server owner only) Restrict this bot to operate only within this server')
    .addStringOption((option) =>
      option
        .setName('guild-id')
        .setDescription('The Discord server (guild) ID to restrict operation to')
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

    const requestedGuildId = interaction.options.getString('guild-id', true).trim();
    if (!/^\d{15,25}$/.test(requestedGuildId)) {
      throw new DiscordCommandException('Invalid Guild ID', 'Provide a valid Discord guild ID.');
    }
    if (requestedGuildId !== interaction.guild.id) {
      throw new DiscordCommandException(
        'Guild Mismatch',
        'You can only set the guild ID to the server you are currently running this command in.',
      );
    }

    await this.guildConfigService.setGuild(requestedGuildId);

    await this.logService.record({
      guildId: requestedGuildId,
      eventType: LogEventType.CONFIG_CHANGED,
      subjectDiscordUserId: interaction.user.id,
      actorDiscordUserId: interaction.user.id,
      afterValue: requestedGuildId,
      detail: 'Bot restricted to this guild via /set-guild.',
    });

    await interaction.reply({
      embeds: [
        buildSuccessEmbed(
          'Guild Configured',
          `This bot will now only operate within this server (${requestedGuildId}).`,
        ),
      ],
    });
  }
}
