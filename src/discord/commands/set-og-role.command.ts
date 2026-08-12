import { Injectable } from '@nestjs/common';
import { ChatInputCommandInteraction, SlashCommandBuilder } from 'discord.js';
import { LogEventType } from '../../database/entities/log-entry.entity';
import { GuildConfigService } from '../../guild-config/guild-config.service';
import { OG_ROLE_MAX_ID } from '../../id-sequencer/id-sequencer.service';
import { LogService } from '../../logging/log.service';
import { buildSuccessEmbed } from '../embeds/embed-builder.util';
import { DiscordCommandException } from '../filters/discord-command.exception';
import { OwnerOnlyGuard } from '../guards/owner-only.guard';
import { resolveRole } from '../guards/role-resolver.util';
import { SlashCommand } from '../interfaces/slash-command.interface';

@Injectable()
export class SetOgRoleCommand implements SlashCommand {
  readonly definition = new SlashCommandBuilder()
    .setName('set-og-role')
    .setDescription(`(Server owner only) Choose the role auto-granted to the first ${OG_ROLE_MAX_ID} members`)
    .addStringOption((option) =>
      option
        .setName('role')
        .setDescription('A role ID, role name, or @mention')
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

    const roleInput = interaction.options.getString('role', true);
    const role = await resolveRole(interaction.guild, roleInput);

    await this.guildConfigService.setOgRole(interaction.guild.id, role.id);

    await this.logService.record({
      guildId: interaction.guild.id,
      eventType: LogEventType.CONFIG_CHANGED,
      subjectDiscordUserId: interaction.user.id,
      actorDiscordUserId: interaction.user.id,
      afterValue: role.id,
      detail: 'OG role configured.',
    });

    await interaction.reply({
      embeds: [
        buildSuccessEmbed(
          'OG Role Set',
          `${role.name} will now be automatically granted to members with join IDs 1-${OG_ROLE_MAX_ID}.`,
        ),
      ],
    });
  }
}
