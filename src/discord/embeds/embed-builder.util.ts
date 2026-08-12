import { APIEmbedField, EmbedBuilder } from 'discord.js';

/**
 * Brand palette for TeamStarMagic. Every embed the bot sends must use this
 * palette -- primary accent cyan/turquoise, navy background/side accent,
 * white for contrast text. No images are ever attached anywhere (no
 * thumbnails, no icons), per the visual style spec. Emojis are fine and
 * encouraged.
 */
export const BRAND_COLOR_PRIMARY = 0x22e5f0; // cyan / turquoise accent
export const BRAND_COLOR_NAVY = 0x0b1a33; // deep navy
export const BRAND_COLOR_ERROR = 0xe0245e; // kept within the same dark palette family
export const BRAND_COLOR_WHITE_TEXT = 0xffffff;

/** Wraps any embed text content in Discord bold markdown, per the visual style spec. */
export function bold(text: string): string {
  return `**${text}**`;
}

export interface BuildEmbedOptions {
  title?: string;
  description?: string;
  fields?: { name: string; value: string; inline?: boolean }[];
  color?: number;
  footer?: string;
}

/**
 * Central factory for every embed the bot sends. Bolds all field values and
 * the description automatically so individual call sites can't forget the
 * "everything must be bolded" rule. Never attaches thumbnails or images.
 */
export function buildBrandedEmbed(options: BuildEmbedOptions): EmbedBuilder {
  const embed = new EmbedBuilder().setColor(options.color ?? BRAND_COLOR_PRIMARY);

  if (options.title) {
    embed.setTitle(bold(options.title));
  }
  if (options.description) {
    embed.setDescription(bold(options.description));
  }
  if (options.fields?.length) {
    const fields: APIEmbedField[] = options.fields.map((field) => ({
      name: bold(field.name),
      value: bold(field.value),
      inline: field.inline ?? false,
    }));
    embed.addFields(fields);
  }
  if (options.footer) {
    embed.setFooter({ text: options.footer });
  }
  return embed;
}

export function buildErrorEmbed(title: string, description: string): EmbedBuilder {
  return buildBrandedEmbed({ title, description, color: BRAND_COLOR_ERROR });
}

export function buildSuccessEmbed(title: string, description: string): EmbedBuilder {
  return buildBrandedEmbed({ title, description, color: BRAND_COLOR_PRIMARY });
}

export function buildInfoEmbed(
  title: string,
  description: string,
  fields?: BuildEmbedOptions['fields'],
): EmbedBuilder {
  return buildBrandedEmbed({ title, description, fields, color: BRAND_COLOR_NAVY });
}
