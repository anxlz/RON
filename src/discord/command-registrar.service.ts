import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { REST, Routes } from 'discord.js';
import { AppConfig } from '../config/configuration';
import { CommandRegistryService } from './commands/command-registry.service';

/**
 * Registers the bot's slash commands with Discord automatically on every
 * boot -- this used to require manually running a separate script
 * (`npm run register:commands`), which meant a fresh deploy had no
 * commands at all until someone remembered that extra step (and worse,
 * /set-guild itself couldn't be run to unlock everything else). Now the
 * running bot process registers its own commands as soon as it logs in.
 *
 * If `DISCORD_GUILD_ID` is configured, registration is scoped to that guild,
 * which propagates near-instantly. Otherwise it falls back to global
 * registration, which can take up to an hour to show up everywhere -- so
 * setting DISCORD_GUILD_ID is strongly recommended, especially for a bot
 * that (per its own design) only ever operates in a single guild anyway.
 */
@Injectable()
export class CommandRegistrarService {
  private readonly logger = new Logger(CommandRegistrarService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly commandRegistry: CommandRegistryService,
  ) {}

  async registerCommands(): Promise<void> {
    const appConfig = this.configService.get<AppConfig>('app')!;

    if (!appConfig.discordBotToken || !appConfig.discordClientId) {
      this.logger.warn(
        'Skipping slash command registration: DISCORD_BOT_TOKEN or DISCORD_CLIENT_ID is not set.',
      );
      return;
    }

    const body = this.commandRegistry.getAllDefinitions().map((definition) => definition.toJSON());
    const rest = new REST({ version: '10' }).setToken(appConfig.discordBotToken);

    try {
      if (appConfig.discordDevGuildId) {
        await rest.put(
          Routes.applicationGuildCommands(appConfig.discordClientId, appConfig.discordDevGuildId),
          { body },
        );
        this.logger.log(
          `Registered ${body.length} slash command(s) for guild ${appConfig.discordDevGuildId} (instant propagation).`,
        );
      } else {
        await rest.put(Routes.applicationCommands(appConfig.discordClientId), { body });
        this.logger.log(
          `Registered ${body.length} slash command(s) globally. This can take up to an hour to ` +
            'propagate to all servers -- set DISCORD_GUILD_ID for instant registration during setup.',
        );
      }
    } catch (err) {
      // Never crash the bot over registration failing -- log loudly and
      // keep running so existing (already-registered) commands still work.
      this.logger.error('Failed to register slash commands with Discord', err as Error);
    }
  }
}
