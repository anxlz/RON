import { Injectable } from '@nestjs/common';
import {
  ButtonInteraction,
  ChatInputCommandInteraction,
  Interaction,
  ModalSubmitInteraction,
} from 'discord.js';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { CommandRegistryService, GUILD_RESTRICTION_EXEMPT_COMMANDS } from '../commands/command-registry.service';
import { buildErrorEmbed } from '../embeds/embed-builder.util';
import { DiscordExceptionFilter } from '../filters/discord-exception.filter';
import { GuildRestrictionGuard } from '../guards/guild-restriction.guard';
import { ApprovalButtonHandler } from './approval-button.handler';

@Injectable()
export class InteractionCreateListener {
  constructor(
    private readonly commandRegistry: CommandRegistryService,
    private readonly guildRestrictionGuard: GuildRestrictionGuard,
    private readonly guildConfigService: GuildConfigService,
    private readonly exceptionFilter: DiscordExceptionFilter,
    private readonly approvalButtonHandler: ApprovalButtonHandler,
  ) {}

  async handle(interaction: Interaction): Promise<void> {
    if (interaction.isChatInputCommand()) {
      await this.handleChatInputCommand(interaction);
      return;
    }
    if (interaction.isButton()) {
      await this.handleButton(interaction);
      return;
    }
    if (interaction.isModalSubmit()) {
      await this.handleModalSubmit(interaction);
      return;
    }
  }

  private async handleChatInputCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    const command = this.commandRegistry.get(interaction.commandName);
    if (!command) return;

    try {
      if (!GUILD_RESTRICTION_EXEMPT_COMMANDS.has(interaction.commandName)) {
        await this.guildRestrictionGuard.assertAllowed(interaction.guildId);
      } else if (!interaction.guildId) {
        await interaction.reply({
          embeds: [buildErrorEmbed('Guild Required', 'This command must be run inside a server.')],
          ephemeral: true,
        });
        return;
      }
      await command.execute(interaction);
    } catch (err) {
      await this.exceptionFilter.handle(interaction, err);
    }
  }

  private async handleButton(interaction: ButtonInteraction): Promise<void> {
    try {
      await this.guildRestrictionGuard.assertAllowed(interaction.guildId);
      await this.approvalButtonHandler.handleButton(interaction);
    } catch (err) {
      await this.exceptionFilter.handle(interaction, err);
    }
  }

  private async handleModalSubmit(interaction: ModalSubmitInteraction): Promise<void> {
    try {
      await this.guildRestrictionGuard.assertAllowed(interaction.guildId);
      await this.approvalButtonHandler.handleModalSubmit(interaction);
    } catch (err) {
      // Modal submissions don't share the same reply surface as buttons in
      // all client versions; fall back to a plain ephemeral error reply.
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({
          embeds: [buildErrorEmbed('Something Went Wrong', (err as Error).message)],
        });
      } else {
        await interaction.reply({
          embeds: [buildErrorEmbed('Something Went Wrong', (err as Error).message)],
          ephemeral: true,
        });
      }
    }
  }
}
