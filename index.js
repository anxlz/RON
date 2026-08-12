/**
 * Entry point for panel hosts (e.g. Wispbyte, Pterodactyl-based hosts) that
 * expect a plain `index.js` at the project root and run it with a startup
 * command like `node index.js`, rather than understanding NestJS/TypeScript
 * build tooling directly.
 *
 * This project is written in TypeScript and compiled with `nest build`
 * into `dist/`. The `postinstall` script in package.json runs that build
 * automatically right after `npm install`, so by the time this file runs,
 * `dist/main.js` should already exist -- this just requires it.
 *
 * As a safety net (some panels/package managers skip lifecycle scripts,
 * e.g. `npm ci --ignore-scripts`), this file will run the build itself if
 * `dist/main.js` is missing, so `node index.js` alone is always enough to
 * get the bot running from a clean checkout.
 *
 * Wispbyte setup:
 *   - Startup/entry file: index.js
 *   - Install command:    npm install
 *   - Start command:      node index.js
 *   - Set DISCORD_BOT_TOKEN, DISCORD_CLIENT_ID, DISCORD_GUILD_ID, etc. as
 *     environment variables in the panel (no .env file needed there).
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const compiledEntryPoint = path.join(__dirname, 'dist', 'main.js');

if (!fs.existsSync(compiledEntryPoint)) {
  console.log('[index.js] dist/main.js not found -- running "npm run build" first...');
  execSync('npm run build', { stdio: 'inherit', cwd: __dirname });
}

require(compiledEntryPoint);
