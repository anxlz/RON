import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Client, GatewayIntentBits, Partials } from 'discord.js';
import { AppConfig } from '../config/configuration';
import { CommandRegistrarService } from './command-registrar.service';

@Injectable()
export class DiscordClientService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DiscordClientService.name);
  public readonly client: Client;

  constructor(
    private readonly configService: ConfigService,
    private readonly commandRegistrar: CommandRegistrarService,
  ) {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildModeration,
      ],
      partials: [Partials.GuildMember, Partials.User],
    });
  }

  async onModuleInit(): Promise<void> {
    const appConfig = this.configService.get<AppConfig>('app')!;
    if (!appConfig.discordBotToken) {
      this.logger.error('DISCORD_BOT_TOKEN is not set; the bot will not log in.');
      return;
    }

    // Registered before login() so there's no race with the 'ready' event --
    // this fires on every boot, so a fresh deploy always has working
    // slash commands without any separate manual step.
    this.client.once('ready', () => {
      this.logger.log(`Logged in as ${this.client.user?.tag}`);
      this.commandRegistrar.registerCommands().catch((err) => {
        this.logger.error('Unhandled error registering slash commands', err as Error);
      });
    });

    await this.client.login(appConfig.discordBotToken);
  }

  async onModuleDestroy(): Promise<void> {
    await this.client.destroy();
  }
}
