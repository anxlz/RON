import { Injectable, Logger } from '@nestjs/common';
import { Guild, GuildMember } from 'discord.js';
import { ApprovalsService } from '../approvals/approvals.service';
import { LogEventType } from '../database/entities/log-entry.entity';
import { MemberEntity } from '../database/entities/member.entity';
import { GuildConfigService } from '../guild-config/guild-config.service';
import { IdSequencerService, JoinIdChange } from '../id-sequencer/id-sequencer.service';
import { LogService } from '../logging/log.service';
import { MembersService } from '../members/members.service';
import { NicknameSyncService } from '../nickname-sync/nickname-sync.service';

/** Strips a previously-applied " #<id>" suffix so we always sync from a clean base name. */
function stripIdSuffix(name: string): string {
  return name.replace(/\s+#\d+$/, '').trim();
}

@Injectable()
export class MembershipOrchestratorService {
  private readonly logger = new Logger(MembershipOrchestratorService.name);

  constructor(
    private readonly membersService: MembersService,
    private readonly idSequencerService: IdSequencerService,
    private readonly nicknameSyncService: NicknameSyncService,
    private readonly approvalsService: ApprovalsService,
    private readonly logService: LogService,
    private readonly guildConfigService: GuildConfigService,
  ) {}

  async handleMemberJoin(guildMember: GuildMember): Promise<void> {
    const guildId = guildMember.guild.id;
    const isBot = guildMember.user.bot;

    const member = await this.membersService.recordJoin({
      guildId,
      discordUserId: guildMember.id,
      username: guildMember.user.username,
      displayName: stripIdSuffix(guildMember.displayName),
      accountCreatedAt: guildMember.user.createdAt,
      guildJoinedAt: guildMember.joinedAt ?? new Date(),
      isBot,
    });

    await this.logService.record({
      guildId,
      eventType: LogEventType.JOIN,
      subjectDiscordUserId: guildMember.id,
      detail: isBot ? 'Bot account joined (no join ID assigned).' : 'Member joined.',
    });

    if (isBot) {
      // Bot accounts are never assigned a join ID, under any circumstance.
      return;
    }

    const config = await this.guildConfigService.getActiveConfig();
    if (!config?.backfillCompleted) {
      // Backfill hasn't run yet for this guild. This member will be picked
      // up by /id-backfill (ordered by their guildJoinedAt) rather than
      // being assigned an ID right now, per spec: backfill must run before
      // any new-member ID assignment occurs.
      this.logger.log(
        `Skipping immediate ID assignment for ${guildMember.id}: backfill has not run yet.`,
      );
      return;
    }

    const change = await this.idSequencerService.assignNextJoinId(guildId, member);
    member.isPendingApproval = true;
    await this.membersService.save(member);

    await this.approvalsService.createPending({
      guildId,
      memberId: member.id,
      joinId: change.newJoinId as number,
    });

    await this.logService.record({
      guildId,
      eventType: LogEventType.ID_ASSIGNED,
      subjectDiscordUserId: guildMember.id,
      beforeValue: 'none',
      afterValue: String(change.newJoinId),
      detail: 'Pending moderator approval.',
    });

    await this.applyChangeSideEffects(guildMember.guild, [change]);
  }

  async handleMemberLeave(guild: Guild, discordUserId: string): Promise<void> {
    const guildId = guild.id;
    const member = await this.membersService.findByDiscordUserId(guildId, discordUserId);

    await this.logService.record({
      guildId,
      eventType: LogEventType.LEAVE,
      subjectDiscordUserId: discordUserId,
      detail: member?.isBot ? 'Bot account left.' : 'Member left.',
    });

    if (!member || member.isBot || member.joinId === null) {
      return;
    }

    const changes = await this.idSequencerService.resequenceAfterRemoval(guildId, member.id);
    await this.logResequencingChanges(guildId, changes, discordUserId);
    await this.applyChangeSideEffects(guild, changes);
  }

  /** Powers /id-backfill. Members must already be sorted oldest-join-first by the caller. */
  async runBackfill(guild: Guild, membersOrderedByJoinDate: MemberEntity[]): Promise<MemberEntity[]> {
    const guildId = guild.id;
    const config = await this.guildConfigService.getActiveConfig();
    if (config?.backfillCompleted) {
      throw new Error('Backfill has already been run for this guild.');
    }

    const assigned = await this.idSequencerService.backfill(guildId, membersOrderedByJoinDate);

    for (const member of assigned) {
      member.isPendingApproval = true;
      await this.membersService.save(member);
      await this.approvalsService.createPending({
        guildId,
        memberId: member.id,
        joinId: member.joinId as number,
      });
      await this.logService.record({
        guildId,
        eventType: LogEventType.ID_ASSIGNED,
        subjectDiscordUserId: member.discordUserId,
        beforeValue: 'none',
        afterValue: String(member.joinId),
        detail: 'Assigned via /id-backfill; pending moderator approval.',
      });
    }

    const changes: JoinIdChange[] = assigned.map((member) => ({
      member,
      oldJoinId: null,
      newJoinId: member.joinId,
    }));
    await this.applyChangeSideEffects(guild, changes);

    await this.guildConfigService.markBackfillCompleted(guildId);
    await this.logService.record({
      guildId,
      eventType: LogEventType.BACKFILL_COMPLETED,
      subjectDiscordUserId: guild.ownerId,
      detail: `Backfill assigned ${assigned.length} join ID(s).`,
    });

    return assigned;
  }

  /** Powers /id-edit. */
  async editMemberId(
    guild: Guild,
    memberId: string,
    targetJoinId: number,
    actorDiscordUserId: string,
  ): Promise<JoinIdChange[]> {
    const changes = await this.idSequencerService.moveMemberToId(guild.id, memberId, targetJoinId);
    await this.logResequencingChanges(guild.id, changes, actorDiscordUserId, LogEventType.ID_RESEQUENCED);
    await this.applyChangeSideEffects(guild, changes);
    return changes;
  }

  /** Powers /id-remove. */
  async removeMemberId(
    guild: Guild,
    memberId: string,
    actorDiscordUserId: string,
  ): Promise<JoinIdChange[]> {
    const changes = await this.idSequencerService.resequenceAfterRemoval(guild.id, memberId);
    await this.logResequencingChanges(guild.id, changes, actorDiscordUserId);
    await this.applyChangeSideEffects(guild, changes);
    return changes;
  }

  private async logResequencingChanges(
    guildId: string,
    changes: JoinIdChange[],
    actorDiscordUserId: string,
    eventTypeForShifts: LogEventType = LogEventType.ID_RESEQUENCED,
  ): Promise<void> {
    for (const change of changes) {
      await this.logService.record({
        guildId,
        eventType: change.newJoinId === null ? LogEventType.ID_RESEQUENCED : eventTypeForShifts,
        subjectDiscordUserId: change.member.discordUserId,
        actorDiscordUserId,
        beforeValue: change.oldJoinId === null ? 'none' : String(change.oldJoinId),
        afterValue: change.newJoinId === null ? 'none' : String(change.newJoinId),
      });
    }
  }

  /**
   * For every changed member: re-applies the nickname (if it still has an
   * ID and automation is enabled) and keeps the OG role in sync with the
   * top-500 threshold. Never aborts the batch on an individual failure --
   * failures are logged and processing continues for the rest.
   */
  private async applyChangeSideEffects(guild: Guild, changes: JoinIdChange[]): Promise<void> {
    const guildId = guild.id;
    const config = await this.guildConfigService.getActiveConfig();
    const nicknameAutomationEnabled = config?.nicknameAutomationEnabled ?? true;
    const ogRoleId = config?.ogRoleId ?? null;

    for (const change of changes) {
      const { member, newJoinId } = change;

      if (newJoinId !== null) {
        if (nicknameAutomationEnabled) {
          const result = await this.nicknameSyncService.syncOne(
            guildId,
            member.discordUserId,
            stripIdSuffix(member.displayName),
            newJoinId,
          );
          await this.logService.record({
            guildId,
            eventType: result.success ? LogEventType.NICKNAME_CHANGED : LogEventType.NICKNAME_FAILED,
            subjectDiscordUserId: member.discordUserId,
            afterValue: result.newNickname,
            detail: result.success ? undefined : 'Missing permissions to rename this member.',
          });
        }
      }

      if (ogRoleId) {
        await this.syncOgRole(guild, member, newJoinId, ogRoleId);
      }
    }
  }

  private async syncOgRole(
    guild: Guild,
    member: MemberEntity,
    newJoinId: number | null,
    ogRoleId: string,
  ): Promise<void> {
    const shouldHaveOgRole = IdSequencerService.isEligibleForOgRole(newJoinId);
    if (shouldHaveOgRole === member.hasOgRole) {
      return;
    }

    try {
      const guildMember = await guild.members.fetch(member.discordUserId);
      if (shouldHaveOgRole) {
        await guildMember.roles.add(ogRoleId);
      } else {
        await guildMember.roles.remove(ogRoleId);
      }
      member.hasOgRole = shouldHaveOgRole;
      await this.membersService.save(member);
      await this.logService.record({
        guildId: guild.id,
        eventType: shouldHaveOgRole ? LogEventType.OG_ROLE_GRANTED : LogEventType.OG_ROLE_REVOKED,
        subjectDiscordUserId: member.discordUserId,
      });
    } catch (err) {
      this.logger.warn(
        `Failed to sync OG role for ${member.discordUserId}: ${(err as Error).message}`,
      );
    }
  }
}
