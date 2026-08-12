import { Injectable } from '@nestjs/common';
import { SlashCommand, AnySlashCommandBuilder } from '../interfaces/slash-command.interface';
import { ApprovalDeleteCommand } from './approval-delete.command';
import { ApprovalEditCommand } from './approval-edit.command';
import { ApproveCommand } from './approve.command';
import { IdBackfillCommand } from './id-backfill.command';
import { IdEditCommand } from './id-edit.command';
import { IdRemoveCommand } from './id-remove.command';
import { LookupCommand } from './lookup.command';
import { NicknameAutomationCommand } from './nickname-automation.command';
import { SetGuildCommand } from './set-guild.command';
import { SetLogChannelCommand } from './set-log-channel.command';
import { SetModRoleCommand } from './set-mod-role.command';
import { SetOgRoleCommand } from './set-og-role.command';
import { SetStatusCommand } from './set-status.command';

/**
 * Commands exempt from the single-guild restriction check, because they are
 * how a guild becomes "allowed" in the first place (or need to run before
 * any guild is configured).
 */
export const GUILD_RESTRICTION_EXEMPT_COMMANDS = new Set(['set-guild']);

@Injectable()
export class CommandRegistryService {
  private readonly commands: Map<string, SlashCommand>;

  constructor(
    lookupCommand: LookupCommand,
    approveCommand: ApproveCommand,
    approvalEditCommand: ApprovalEditCommand,
    approvalDeleteCommand: ApprovalDeleteCommand,
    nicknameAutomationCommand: NicknameAutomationCommand,
    idEditCommand: IdEditCommand,
    idRemoveCommand: IdRemoveCommand,
    idBackfillCommand: IdBackfillCommand,
    setLogChannelCommand: SetLogChannelCommand,
    setModRoleCommand: SetModRoleCommand,
    setOgRoleCommand: SetOgRoleCommand,
    setGuildCommand: SetGuildCommand,
    setStatusCommand: SetStatusCommand,
  ) {
    const all: SlashCommand[] = [
      lookupCommand,
      approveCommand,
      approvalEditCommand,
      approvalDeleteCommand,
      nicknameAutomationCommand,
      idEditCommand,
      idRemoveCommand,
      idBackfillCommand,
      setLogChannelCommand,
      setModRoleCommand,
      setOgRoleCommand,
      setGuildCommand,
      setStatusCommand,
    ];
    this.commands = new Map(all.map((command) => [command.definition.name, command]));
  }

  get(name: string): SlashCommand | undefined {
    return this.commands.get(name);
  }

  getAllDefinitions(): AnySlashCommandBuilder[] {
    return [...this.commands.values()].map((command) => command.definition);
  }
}
