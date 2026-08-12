import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { LogEventType } from '../../database/entities/log-entry.entity';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { LogService } from '../../logging/log.service';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { SlashCommand } from '../interfaces/slash-command.interface';

@Injectable()
export class NicknameAutomationCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('nickname-automation')
    .setDescription('Enable or disable automatic "Name #ID" nickname syncing')
    .addStringOption((option) =>
      option
        .setName('state')
        .setDescription('Enable or disable')
        .setRequired(true)
        .addChoices({ name: 'enable', value: 'enable' }, { name: 'disable', value: 'disable' }),
    );

  constructor(
    private readonly guildConfigService: GuildConfigService,
    private readonly logService: LogService,
  ) {}

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const guildId = interaction.guildId as string;
    const state = interaction.options.getString('state', true) as 'enable' | 'disable';
    const enabled = state === 'enable';

    await this.guildConfigService.setNicknameAutomationEnabled(guildId, enabled);

    await this.logService.record({
      guildId,
      eventType: LogEventType.CONFIG_CHANGED,
      subjectDiscordUserId: interaction.user.id,
      actorDiscordUserId: interaction.user.id,
      afterValue: enabled ? 'enabled' : 'disabled',
      detail: 'Nickname automation toggled.',
    });

    await interaction.reply({
      embeds: [
        buildSuccessEmbed(
          'Nickname Automation Updated',
          `Nickname automation is now ${enabled ? 'enabled' : 'disabled'}.`,
        ),
      ],
    });
  }
}
