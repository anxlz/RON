/**
 * Optional manual/CI entry point for slash command registration.
 *
 * The running bot (DiscordClientService) now registers its own commands
 * automatically every time it logs in, so this script is no longer
 * required for normal operation -- it's kept around for CI pipelines or
 * for forcing a re-registration without restarting the bot process.
 */
/* eslint-disable no-console */
import 'reflect-metadata';
import * as dotenv from 'dotenv';
dotenv.config();

import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { CommandRegistrarService } from './command-registrar.service';

async function main() {
  if (!process.env.DISCORD_BOT_TOKEN || !process.env.DISCORD_CLIENT_ID) {
    console.error('DISCORD_BOT_TOKEN and DISCORD_CLIENT_ID must be set in the environment.');
    process.exit(1);
  }

  const appContext = await NestFactory.createApplicationContext(AppModule, { logger: false });
  await appContext.get(CommandRegistrarService).registerCommands();
  await appContext.close();
  process.exit(0);
}

main().catch((err) => {
  console.error('Failed to register commands:', err);
  process.exit(1);
});
