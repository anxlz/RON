export interface AppConfig {
  discordBotToken: string;
  discordClientId: string;
  databasePath: string;
  serverOwnerId: string;
  /**
   * Optional. If set, slash commands are registered against this single
   * guild on every boot, which propagates near-instantly (vs. up to an
   * hour for global registration). Since this bot only ever operates in
   * one guild anyway, setting this to that guild's ID is recommended,
   * especially for the very first deploy -- otherwise /set-guild itself
   * won't be usable until global registration finishes propagating.
   */
  discordDevGuildId: string | null;
}

export default (): { app: AppConfig } => ({
  app: {
    discordBotToken: process.env.DISCORD_BOT_TOKEN ?? '',
    discordClientId: process.env.DISCORD_CLIENT_ID ?? '',
    databasePath: process.env.DATABASE_PATH ?? './data/teamstarmagic.sqlite',
    serverOwnerId: process.env.SERVER_OWNER_ID ?? '',
    discordDevGuildId: process.env.DISCORD_GUILD_ID?.trim() || null,
  },
});
