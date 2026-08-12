import { Inject, Injectable } from '@nestjs/common';
import { MemberEntity } from '../database/entities/member.entity';
import { IMemberRepository, MEMBER_REPOSITORY } from '../members/member.repository';

/** The OG role is granted to members whose join ID falls in [1, OG_ROLE_MAX_ID]. */
export const OG_ROLE_MAX_ID = 500;

export interface JoinIdChange {
  member: MemberEntity;
  oldJoinId: number | null;
  newJoinId: number | null;
}

/**
 * The single, dedicated home for all join-ID arithmetic and re-sequencing
 * logic. Nothing here touches Discord.js -- it operates purely on
 * MemberEntity objects via IMemberRepository, which is why it can be (and
 * is) unit tested in isolation. Every caller (leave events, /id-edit,
 * /id-remove, /id-backfill) funnels through the methods below so that the
 * "IDs are always a contiguous, gap-free sequence starting at 1" invariant
 * can never be violated from a single call site.
 */
@Injectable()
export class IdSequencerService {
  constructor(
    @Inject(MEMBER_REPOSITORY)
    private readonly memberRepository: IMemberRepository,
  ) {}

  static isEligibleForOgRole(joinId: number | null): boolean {
    return joinId !== null && joinId >= 1 && joinId <= OG_ROLE_MAX_ID;
  }

  /**
   * Assigns the next sequential join ID (max existing + 1, or 1 if none
   * exist yet) to a member. Used for brand-new joins that occur after
   * backfill has already run. Bot accounts must never be passed in here --
   * enforcement of that rule lives in MembersService, which owns the
   * "is this a bot account" decision before calling into this service.
   */
  async assignNextJoinId(guildId: string, member: MemberEntity): Promise<JoinIdChange> {
    return this.memberRepository.withTransaction(async (repo) => {
      const maxId = await repo.getMaxJoinId(guildId);
      const oldJoinId = member.joinId;
      member.joinId = maxId + 1;
      const saved = await repo.save(member);
      return { member: saved, oldJoinId, newJoinId: saved.joinId };
    });
  }

  /**
   * A member left (or was manually removed via /id-remove). Every member
   * with a join ID strictly greater than the removed one shifts down by
   * exactly one, keeping the sequence contiguous with no gaps. Returns the
   * full set of changes (including the removed member, whose new ID is
   * null) so the caller can re-sync nicknames, OG roles, and log entries
   * for every affected member.
   */
  async resequenceAfterRemoval(guildId: string, removedMemberId: string): Promise<JoinIdChange[]> {
    return this.memberRepository.withTransaction(async (repo) => {
      const removedMember = await repo.findById(removedMemberId);
      if (!removedMember || removedMember.joinId === null) {
        // Nothing to re-sequence: the member never had a join ID.
        return [];
      }

      const removedJoinId = removedMember.joinId;
      const changes: JoinIdChange[] = [];

      const membersAbove = await repo.findWithJoinIdAtLeast(guildId, removedJoinId + 1);

      removedMember.joinId = null;
      removedMember.isPendingApproval = false;
      changes.push({ member: removedMember, oldJoinId: removedJoinId, newJoinId: null });

      for (const member of membersAbove) {
        const oldJoinId = member.joinId as number;
        member.joinId = oldJoinId - 1;
        changes.push({ member, oldJoinId, newJoinId: member.joinId });
      }

      await repo.saveMany(changes.map((change) => change.member));
      return changes;
    });
  }

  /**
   * Moves a member to an explicit target join ID (used by the moderator
   * /id-edit command), shifting every member between the old and new
   * position by exactly one slot so the sequence stays contiguous.
   * If the member currently has no join ID, every member at or above the
   * target ID shifts up by one to make room instead.
   */
  async moveMemberToId(
    guildId: string,
    memberId: string,
    targetJoinId: number,
  ): Promise<JoinIdChange[]> {
    if (targetJoinId < 1) {
      throw new Error('targetJoinId must be a positive integer');
    }

    return this.memberRepository.withTransaction(async (repo) => {
      const member = await repo.findById(memberId);
      if (!member) {
        throw new Error(`Member ${memberId} not found`);
      }

      const maxId = await repo.getMaxJoinId(guildId);
      const clampedTarget = Math.min(targetJoinId, member.joinId === null ? maxId + 1 : maxId);

      const changes: JoinIdChange[] = [];
      const oldJoinId = member.joinId;

      if (oldJoinId === null) {
        // Member has no ID yet: shift everyone at/above the target up by one
        // to make room, then place the member at the target slot.
        const toShiftUp = await repo.findWithJoinIdAtLeast(guildId, clampedTarget);
        // Shift from the highest ID downwards to avoid unique-constraint collisions.
        for (const other of [...toShiftUp].reverse()) {
          const before = other.joinId as number;
          other.joinId = before + 1;
          changes.push({ member: other, oldJoinId: before, newJoinId: other.joinId });
        }
        member.joinId = clampedTarget;
        changes.push({ member, oldJoinId: null, newJoinId: member.joinId });
      } else if (clampedTarget === oldJoinId) {
        // No-op move; still returned so callers can short-circuit cleanly.
        changes.push({ member, oldJoinId, newJoinId: oldJoinId });
      } else if (clampedTarget > oldJoinId) {
        // Moving down the list: everyone strictly between old and new
        // position shifts up by one to fill the gap left behind.
        const affected = await repo.findWithJoinIdAtLeast(guildId, oldJoinId + 1);
        for (const other of affected) {
          const otherId = other.joinId as number;
          if (otherId <= clampedTarget) {
            const before = otherId;
            other.joinId = before - 1;
            changes.push({ member: other, oldJoinId: before, newJoinId: other.joinId });
          }
        }
        member.joinId = clampedTarget;
        changes.push({ member, oldJoinId, newJoinId: member.joinId });
      } else {
        // Moving up the list: everyone from the new position up to (but
        // not including) the old position shifts down by one.
        const affected = await repo.findWithJoinIdAtLeast(guildId, clampedTarget);
        for (const other of [...affected].reverse()) {
          const otherId = other.joinId as number;
          if (otherId < oldJoinId) {
            const before = otherId;
            other.joinId = before + 1;
            changes.push({ member: other, oldJoinId: before, newJoinId: other.joinId });
          }
        }
        member.joinId = clampedTarget;
        changes.push({ member, oldJoinId, newJoinId: member.joinId });
      }

      await repo.saveMany(changes.map((change) => change.member));
      return changes;
    });
  }

  /**
   * One-time backfill: assigns sequential join IDs to the given members
   * (which must not already have a join ID) in the order provided by the
   * caller, which per spec must be server-join-date ascending. IDs start
   * one above the current max, so if new members were somehow already
   * assigned IDs before backfill ran, existing IDs are never overwritten.
   */
  async backfill(guildId: string, membersOrderedByJoinDate: MemberEntity[]): Promise<MemberEntity[]> {
    return this.memberRepository.withTransaction(async (repo) => {
      let nextId = (await repo.getMaxJoinId(guildId)) + 1;
      const toSave: MemberEntity[] = [];
      for (const member of membersOrderedByJoinDate) {
        if (member.joinId !== null) {
          // Never overwrite an already-assigned ID.
          continue;
        }
        member.joinId = nextId;
        nextId += 1;
        toSave.push(member);
      }
      return repo.saveMany(toSave);
    });
  }
}
