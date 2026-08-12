# RON Join-ID Bot

A NestJS + Discord.js bot that assigns every server member a sequential,
contiguous "join ID," keeps a `Name #ID` nickname suffix in sync, and
provides lookup, audit logging, and moderator approval tooling.

## Architecture at a glance

```
src/
  config/            Environment configuration (env-driven, no hardcoded secrets)
  database/          TypeORM entities (Member, ApprovalRecord, LogEntry, GuildConfig) + SQLite wiring
  members/           Member CRUD + free-form /lookup resolution, repository abstraction
  id-sequencer/       *** The core, highest-risk logic ***
                      All join-ID arithmetic (assign / re-sequence / move / backfill)
                      lives here, isolated from Discord.js, with a full unit test suite
                      and an in-memory fake repository for testing.
  nickname-sync/     "Name #ID" formatting + a renamer port (implemented by the discord layer)
  approvals/         Moderator approval workflow bookkeeping
  logging/           Append-only audit log (LogService), observable by the discord layer
  guild-config/      Single-guild restriction + owner-configured settings (log channel, mod role, OG role)
  discord/           Discord.js gateway: client bootstrap, slash commands, buttons/modals,
                      guards (guild restriction / owner-only / mod-role), branded embeds,
                      and MembershipOrchestratorService, which coordinates the services
                      above for join/leave/backfill/id-edit/id-remove flows.
```

The design deliberately keeps ID-sequencing math, nickname formatting, and
approval bookkeeping free of any Discord.js dependency (using ports/interfaces
like `IMemberRepository` and `INicknameRenamer`), so the riskiest logic can be
unit tested without a live Discord connection. See
`src/id-sequencer/id-sequencer.service.spec.ts`.

## Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Create a Discord application & bot**

   - Go to the [Discord Developer Portal](https://discord.com/developers/applications), create an application, then add a Bot user.
   - Under the Bot tab, enable the **Server Members Intent** (required for `guildMemberAdd`/`guildMemberRemove` and role/nickname management).
   - Under OAuth2 > URL Generator, select the `bot` and `applications.commands` scopes, and at minimum the `Manage Nicknames`, `Manage Roles`, and `View Channels`/`Send Messages` bot permissions. Use the generated URL to invite the bot to your server.

3. **Configure environment variables**

   Copy `.env.example` to `.env` and fill in:

   | Variable | Description |
   | --- | --- |
   | `DISCORD_BOT_TOKEN` | Bot token from the Developer Portal |
   | `DISCORD_CLIENT_ID` | Application (client) ID, used for slash-command registration |
   | `DISCORD_GUILD_ID` | Optional but strongly recommended: the guild ID to register commands against for near-instant propagation (see below) |
   | `DATABASE_PATH` | SQLite file path (created automatically) |
   | `SERVER_OWNER_ID` | Informational only — the bot uses Discord's actual `Guild.ownerId` at runtime to decide who counts as "server owner," which can't be spoofed by editing this variable |

4. **Run the bot**

   ```bash
   npm run start:dev   # development, with file watching
   npm run build && npm run start:prod   # production
   ```

   The bot registers its slash commands with Discord automatically every time it logs in — no separate step required. If `DISCORD_GUILD_ID` is set, registration is scoped to that guild and typically shows up within seconds; without it, registration is global and can take **up to an hour** to propagate everywhere, which will block you from running `/set-guild` (the very first command you need) until it finishes. Because this bot only ever operates in one guild anyway, setting `DISCORD_GUILD_ID` to that guild's ID is recommended for every deploy, not just development.

   `npm run register:commands` still exists as a standalone script (useful for CI, or to force a re-registration without restarting the bot), but is no longer required for normal operation.


## First-time configuration (run once, in order, as the server owner)

1. `/set-guild <this-server-id>` — restricts the bot to this server. Every command and event is refused with an embed error in any other guild until this is set.
2. `/set-log-channel <#channel>` — where the audit log and pending-approval embeds (with Approve/Deny/Edit ID/Remove ID buttons) get posted.
3. `/set-mod-role <role>` — the role allowed to approve/edit/remove IDs and use the log-channel buttons.
4. `/set-og-role <role>` — the role auto-granted to join IDs 1–500.
5. `/id-backfill` — one-time: assigns join IDs to every current member, ordered oldest-to-newest by server join date. **Must be run before this initializes; new joins that happen before backfill is run are recorded but don't get an ID until the backfill sweep picks them up (still correctly ordered by their own join date).** Running it twice, or after it's already completed, is refused.

After that, new members are assigned the next sequential ID automatically, pending moderator approval via `/approve` or the log-channel buttons.

## Commands

| Command | Who | Purpose |
| --- | --- | --- |
| `/lookup <query>` | anyone | Resolves a username, Discord ID, or join ID to a member — no mode flag needed |
| `/approve <id>` | moderator | Approves a pending join-ID assignment |
| `/approval-edit <id> <new-join-id>` | moderator | Edits an approval record |
| `/approval-delete <id>` | moderator | Deletes an approval record |
| `/nickname-automation <enable\|disable>` | moderator | Toggles the `Name #ID` nickname sync |
| `/id-edit <user> <new-id>` | moderator | Manually re-assigns a member's join ID; re-sequences everyone else to stay contiguous |
| `/id-remove <user>` | moderator | Manually clears a member's join ID; shifts everyone above them down by one |
| `/id-backfill` | moderator | One-time initialization for pre-existing members |
| `/set-log-channel <channel>` | **server owner only** | Sets the audit-log channel |
| `/set-mod-role <role>` | **server owner only** | Sets the moderator role |
| `/set-og-role <role>` | **server owner only** | Sets the OG role (auto top-500) |
| `/set-guild <guild-id>` | **server owner only** | Restricts the bot to one server |
| `/set-status <type> <description> [twitch-username]` | **server owner only** | Sets the bot's Discord activity (Playing/Listening/Streaming/Watching/Competing). `twitch-username` is required only for Streaming — Discord requires a Twitch or YouTube URL for that activity type, so it's built into `https://twitch.tv/<username>` automatically. |

## Notable design decisions

- **Slash commands register themselves automatically on every boot** (`CommandRegistrarService`, triggered from `DiscordClientService` right after login). Earlier iterations of this bot relied on a separate `npm run register:commands` script that nothing else ever called — meaning a fresh deploy would log in successfully but never actually have any commands on Discord, and worse, `/set-guild` (needed to unlock everything else) couldn't be run either. That's fixed now; the standalone script still exists but is optional.
- **ID contiguity is enforced in exactly one place** (`IdSequencerService`). Every entry point — a member leaving, `/id-edit`, `/id-remove`, and `/id-backfill` — funnels through it, so the "no gaps, always starts at 1" invariant can't be violated from a single call site. All mutations for a given re-sequencing event run inside one DB transaction (`IMemberRepository.withTransaction`).
- **Bot accounts** are recorded (for audit purposes) but are explicitly excluded from every ID-assignment code path — `MembershipOrchestratorService.handleMemberJoin` returns immediately for bot accounts after logging the join.
- **Nickname renames and OG-role syncing never abort a batch.** If Discord denies a rename (missing permissions) or a role change fails, it's logged (`NICKNAME_FAILED` / a warning) and the loop continues to the next affected member, per spec.
- **The moderator-approval spec asked the `/approve` command to show the member's avatar** for verification, but the visual-style spec separately and repeatedly forbids any images anywhere in bot output, including thumbnails/icons. Those two requirements conflict; this implementation follows the explicit, twice-stated "no images" rule and instead shows name, username, and Discord ID as plain bolded text for verification.
- **Every embed** is built through `buildBrandedEmbed`/`buildSuccessEmbed`/`buildErrorEmbed`/`buildInfoEmbed` in `src/discord/embeds/embed-builder.util.ts`, which enforces the cyan/navy/white palette and auto-bolds all text so individual commands can't forget the styling rules.
- **Guild restriction** is checked centrally in `InteractionCreateListener` and in both member-event listeners before any command or event handler runs, except `/set-guild` itself (which is how a guild becomes "allowed" in the first place).

## Deploying on Wispbyte (or similar panel hosts)

This project builds an `index.js` at the repo root specifically for panels
that expect a plain JS entry point rather than understanding NestJS/TypeScript
build tooling:

- `index.js` requires the compiled `dist/main.js`, building it first via `npm run build` if it's missing (safety net for panels that skip lifecycle scripts).
- `npm install` automatically runs the TypeScript build afterward (`postinstall` script), so a clean checkout is ready to run immediately.
- Build-time dependencies (`typescript`, `@nestjs/cli`, `ts-loader`, etc.) are listed under `dependencies`, not `devDependencies`, so they survive if the panel's install step strips dev dependencies.

**Wispbyte panel configuration:**

| Setting | Value |
| --- | --- |
| Entry/startup file | `index.js` |
| Install command | `npm install` |
| Start command | `node index.js` |
| Environment variables | Set `DISCORD_BOT_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_GUILD_ID`, `SERVER_OWNER_ID`, and optionally `DATABASE_PATH` directly in the panel's env var UI — no `.env` file needed there, since these end up in `process.env` either way. |

One practical note: this is a full NestJS app (TypeScript build + TypeORM +
`better-sqlite3`'s native module), not a single-file script. Free-tier panel
hosts sometimes cap containers at very little RAM (128–512MB); if the build
step or the running bot gets OOM-killed, that's the container's memory
limit, not a bug in the app — check the panel's resource allocation for the
Node.js egg/environment before assuming something's broken.



Uses SQLite via `better-sqlite3` + TypeORM (`synchronize: true` for simplicity — swap in real migrations before scaling past a single small-to-medium guild, or point `DATABASE_PATH`/the TypeORM config at Postgres for production use, per the suggested architecture).

## Tests

```bash
npm test
```

Covers `IdSequencerService` end-to-end: initial assignment, removal re-sequencing (including a 50-member stress case), `/id-edit` moves in both directions, backfill ordering and idempotency, and OG-role threshold eligibility — verified against an in-memory fake repository so the tests run without a database or Discord connection.
