import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { AppConfig } from '../config/configuration';

/**
 * Owns the discord.js Client instance and its lifecycle. Login is exposed
 * as an explicit method (rather than fired from this service's own
 * onModuleInit) so the caller -- DiscordModule -- can attach every event
 * listener (including the 'ready' listener that triggers command
 * registration) *before* login() is called. That ordering matters: without
 * it, there's a race where 'ready' could fire before anything is listening
 * for it.
 */
@Injectable()
export class DiscordClientService implements OnModuleDestroy {
  private readonly logger = new Logger(DiscordClientService.name);
  public readonly client: Client;

  constructor(private readonly configService: ConfigService) {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildModeration,
      ],
      partials: [Partials.GuildMember, Partials.User],
    });
  }

  async login(): Promise<void> {
    const appConfig = this.configService.get<AppConfig>('app')!;
    if (!appConfig.discordBotToken) {
      this.logger.error('DISCORD_BOT_TOKEN is not set; the bot will not log in.');
      return;
    }
    await this.client.login(appConfig.discordBotToken);
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.destroy();
  }
}
