import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { MembersService } from '../../members/members.service';
import { buildErrorEmbed, buildInfoEmbed } from '../embeds/embed-builder.util';
import { SlashCommand } from '../interfaces/slash-command.interface';

@Injectable()
export class LookupCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('lookup')
    .setDescription('Look up a member by username, Discord ID, or join ID')
    .addStringOption((option) =>
      option
        .setName('query')
        .setDescription('A username, Discord user ID, or sequential join ID')
        .setRequired(true),
    );

  constructor(private readonly membersService: MembersService) {}

  async execute(interaction: ChatInputCommandInteraction): Promise<void> {
    const query = interaction.options.getString('query', true);
    const guildId = interaction.guildId as string;

    const member = await this.membersService.resolve(guildId, query);

    if (!member) {
      await interaction.reply({
        embeds: [buildErrorEmbed('No Match Found', `No member matches "${query}".`)],
        ephemeral: true,
      });
      return;
    }

    await interaction.reply({
      embeds: [
        buildInfoEmbed('Member Lookup', `Results for "${query}"`, [
          { name: 'Display Name', value: member.displayName, inline: true },
          { name: 'Username', value: member.username, inline: true },
          { name: 'Discord ID', value: member.discordUserId, inline: false },
          {
            name: 'Join ID',
            value: member.joinId !== null ? `#${member.joinId}` : 'Not assigned',
            inline: true,
          },
          { name: 'Pending Approval', value: member.isPendingApproval ? 'Yes' : 'No', inline: true },
          { name: 'OG Role', value: member.hasOgRole ? 'Yes' : 'No', inline: true },
          {
            name: 'Server Join Date',
            value: member.guildJoinedAt.toISOString(),
            inline: false,
          },
          {
            name: 'Account Created',
            value: member.accountCreatedAt.toISOString(),
            inline: false,
          },
        ]),
      ],
    });
  }
}
