import {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
  SlashCommandSubcommandsOnlyBuilder,
} from 'discord.js';

/**
 * Slash command builders narrow their own type as options are added
 * (e.g. `.addStringOption()` returns `SlashCommandOptionsOnlyBuilder`,
 * which can no longer add subcommands). This union covers every shape our
 * commands actually produce.
 */
export type AnySlashCommandBuilder =
  | SlashCommandBuilder
  | SlashCommandOptionsOnlyBuilder
  | SlashCommandSubcommandsOnlyBuilder;

export interface SlashCommand {
  /** Builds the command definition used for registration with Discord. */
  readonly definition: AnySlashCommandBuilder;
  execute(interaction: ChatInputCommandInteraction): Promise<void>;
}

export const SLASH_COMMAND = Symbol('SLASH_COMMAND');
