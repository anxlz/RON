import { Injectable, Logger } from '@nestjs/common';
import { ChatInputCommandInteraction, ButtonInteraction } from 'discord.js';
import { buildErrorEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from './discord-command.exception';

type Interaction = ChatInputCommandInteraction | ButtonInteraction;

/**
 * Central, cross-cutting error handler for all command and button
 * interactions. Ensures every failure path -- expected (DiscordCommandException)
 * or unexpected -- results in a branded embed reply rather than a raw
 * error, an unhandled rejection, or a plain-text message.
 */
@Injectable()
export class DiscordExceptionFilter {
  private readonly logger = new Logger(DiscordExceptionFilter.name);

  async handle(interaction: Interaction, error: unknown): Promise<void> {
    const embed =
      error instanceof DiscordCommandException
        ? buildErrorEmbed(error.title, error.message)
        : buildErrorEmbed(
            'Something Went Wrong',
            'An unexpected error occurred while processing this command. The issue has been logged.',
          );

    if (!(error instanceof DiscordCommandException)) {
      this.logger.error('Unhandled error while processing interaction', error as Error);
    }

    try {
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({ embeds: [embed] });
      } else {
        await interaction.reply({ embeds: [embed], ephemeral: true });
      }
    } catch (replyError) {
      this.logger.error('Failed to send error embed to Discord', replyError as Error);
    }
  }
}
