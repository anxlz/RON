import { Guild, Role } from 'discord.js';
import { DiscordCommandException } from '../filters/discord-command.exception';

/**
 * Resolves a role from any of: a raw role ID, a role mention (<@&123...>),
 * or an exact (case-insensitive) role name, per the /set-mod-role and
 * /set-og-role spec.
 */
export async function resolveRole(guild: Guild, input: string): Promise<Role> {
  const trimmed = input.trim();

  const mentionMatch = trimmed.match(/^<@&(\d+)>$/);
  const idCandidate = mentionMatch ? mentionMatch[1] : trimmed;

  if (/^\d{15,25}$/.test(idCandidate)) {
    const byId = await guild.roles.fetch(idCandidate).catch(() => null);
    if (byId) return byId;
  }

  await guild.roles.fetch();
  const byName = guild.roles.cache.find(
    (role) => role.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (byName) return byName;

  throw new DiscordCommandException(
    'Role Not Found',
    `Could not find a role matching "${input}". Provide a role ID, role name, or @mention.`,
  );
}
