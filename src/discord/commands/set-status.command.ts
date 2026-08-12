import { Injectable } from '@nestjs/common';
import { ActivityType, ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { OwnerOnlyGuard } from '../guards/owner-only.guard';
import { SlashCommand } from '../interfaces/slash-command.interface';
import { DiscordClientService } from '../discord-client.service';

const ACTIVITY_TYPE_CHOICES = [
  { name: 'Playing', value: 'playing' },
  { name: 'Listening to', value: 'listening' },
  { name: 'Streaming', value: 'streaming' },
  { name: 'Watching', value: 'watching' },
  { name: 'Competing in', value: 'competing' },
] as const;

type ActivityChoiceValue = (typeof ACTIVITY_TYPE_CHOICES)[number]['value'];

const ACTIVITY_TYPE_MAP: Record<ActivityChoiceValue, ActivityType> = {
  playing: ActivityType.Playing,
  listening: ActivityType.Listening,
  streaming: ActivityType.Streaming,
  watching: ActivityType.Watching,
  competing: ActivityType.Competing,
};

function toTwitchUrl(rawUsername: string): string {
  const username = rawUsername.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?twitch\.tv\//i, '');
  if (!/^[a-zA-Z0-9_]{4,25}$/.test(username)) {
    throw new DiscordCommandException(
      'Invalid Twitch Username',
      'Provide a plain Twitch username (letters, numbers, underscores only), not a full URL.',
    );
  }
  return `https://twitch.tv/${username}`;
}

/**
 * Sets the bot's global Discord presence/activity (e.g. "Playing Chess",
 * "Listening to Spotify", "Streaming Valorant"). This is a bot-wide
 * identity setting (not scoped to a single guild), so it's restricted to
 * the server owner, same as the other bot-configuration commands.
 *
 * Discord requires a Twitch (or YouTube) URL for the "Streaming" activity
 * type specifically -- Discord will otherwise silently reject/ignore it --
 * so the "twitch-username" option is required only when type=streaming,
 * validated at runtime since slash-command options can't be conditionally
 * required based on another option's value.
 */
@Injectable()
export class SetStatusCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('set-status')
    .setDescription("(Server owner only) Set the bot's Discord status/activity")
    .addStringOption((option) =>
      option
        .setName('type')
        .setDescription('The activity type to display')
        .setRequired(true)
        .addChoices(...ACTIVITY_TYPE_CHOICES),
    )
    .addStringOption((option) =>
      option
        .setName('description')
        .setDescription('The status text, e.g. "with the join queue" or "to lo-fi beats"')
        .setRequired(true)
        .setMaxLength(128),
    )
    .addStringOption((option) =>
      option
        .setName('twitch-username')
        .setDescription('Required only for Streaming: your Twitch username (no URL, just the name)')
        .setRequired(false),
    );

  constructor(
    private readonly ownerOnlyGuard: OwnerOnlyGuard,
    private readonly discordClientService: DiscordClientService,
  ) {}

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    if (!interaction.guild) {
      throw new DiscordCommandException('Guild Required', 'This command must be run inside a server.');
    }
    this.ownerOnlyGuard.assertIsOwner(interaction.guild, interaction.user.id);

    const typeValue = interaction.options.getString('type', true) as ActivityChoiceValue;
    const description = interaction.options.getString('description', true);
    const twitchUsernameInput = interaction.options.getString('twitch-username');

    let url: string | undefined;
    if (typeValue === 'streaming') {
      if (!twitchUsernameInput) {
        throw new DiscordCommandException(
          'Twitch Username Required',
          'Streaming status requires a Twitch username -- provide the "twitch-username" option.',
        );
      }
      url = toTwitchUrl(twitchUsernameInput);
    } else if (twitchUsernameInput) {
      throw new DiscordCommandException(
        'Twitch Username Not Applicable',
        'The "twitch-username" option is only used with the Streaming activity type.',
      );
    }

    const client = this.discordClientService.client;
    if (!client.user) {
      throw new DiscordCommandException(
        'Bot Not Ready',
        'The bot is not fully connected to Discord yet. Try again in a moment.',
      );
    }

    client.user.setPresence({
      status: 'online',
      activities: [
        {
          name: description,
          type: ACTIVITY_TYPE_MAP[typeValue],
          ...(url ? { url } : {}),
        },
      ],
    });

    const label = ACTIVITY_TYPE_CHOICES.find((choice) => choice.value === typeValue)!.name;
    await interaction.reply({
      embeds: [
        buildSuccessEmbed(
          'Status Updated',
          `Bot status set to: **${label} ${description}**${url ? ` (${url})` : ''}`,
        ),
      ],
    });
  }
}
