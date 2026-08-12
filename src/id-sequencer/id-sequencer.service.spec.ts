import { IdSequencerService, OG_ROLE_MAX_ID } from './id-sequencer.service';
import { InMemoryMemberRepository } from './in-memory-member.repository';
import { MemberEntity } from '../database/entities/member.entity';

const GUILD_ID = 'guild-1';

function makeMember(repo: InMemoryMemberRepository, joinId: number | null, discordUserId?: string) {
  return repo.create({
    guildId: GUILD_ID,
    discordUserId: discordUserId ?? `user-${joinId ?? 'none'}-${Math.random()}`,
    username: `user${joinId ?? 'none'}`,
    displayName: `User ${joinId ?? 'none'}`,
    joinId,
  });
}

describe('IdSequencerService', () => {
  let repo: InMemoryMemberRepository;
  let service: IdSequencerService;

  beforeEach(() => {
    repo = new InMemoryMemberRepository();
    service = new IdSequencerService(repo);
  });

  describe('assignNextJoinId', () => {
    it('assigns ID 1 to the first member', async () => {
      const member = await repo.save(makeMember(repo, null));
      const change = await service.assignNextJoinId(GUILD_ID, member);
      expect(change.newJoinId).toBe(1);
    });

    it('assigns max+1 when members already exist', async () => {
      await repo.save(makeMember(repo, 1));
      await repo.save(makeMember(repo, 2));
      const member = await repo.save(makeMember(repo, null));
      const change = await service.assignNextJoinId(GUILD_ID, member);
      expect(change.newJoinId).toBe(3);
    });
  });

  describe('resequenceAfterRemoval', () => {
    it('shifts every member above the removed ID down by exactly one', async () => {
      const m1 = await repo.save(makeMember(repo, 1));
      const m2 = await repo.save(makeMember(repo, 2));
      const m3 = await repo.save(makeMember(repo, 3));
      const m4 = await repo.save(makeMember(repo, 4));

      const changes = await service.resequenceAfterRemoval(GUILD_ID, m2.id);

      const byId = new Map(changes.map((c) => [c.member.id, c]));
      expect(byId.get(m2.id)?.newJoinId).toBeNull();
      expect(byId.get(m3.id)?.newJoinId).toBe(2);
      expect(byId.get(m4.id)?.newJoinId).toBe(3);
      expect((await repo.findById(m1.id))?.joinId).toBe(1); // unaffected below removal point
    });

    it('leaves the sequence perfectly contiguous with no gaps', async () => {
      const members = await Promise.all(
        [1, 2, 3, 4, 5].map((id) => repo.save(makeMember(repo, id))),
      );
      const middle = members[2]; // joinId 3

      await service.resequenceAfterRemoval(GUILD_ID, middle.id);

      const remaining = await repo.findAllWithJoinId(GUILD_ID);
      const ids = remaining.map((m) => m.joinId).sort((a, b) => (a as number) - (b as number));
      expect(ids).toEqual([1, 2, 3, 4]);
      // strictly contiguous starting at 1
      ids.forEach((id, index) => expect(id).toBe(index + 1));
    });

    it('removing the highest ID only clears that member, nothing shifts', async () => {
      const m1 = await repo.save(makeMember(repo, 1));
      const m2 = await repo.save(makeMember(repo, 2));

      const changes = await service.resequenceAfterRemoval(GUILD_ID, m2.id);

      expect(changes).toHaveLength(1);
      expect(changes[0].member.id).toBe(m2.id);
      expect((await repo.findById(m1.id))?.joinId).toBe(1);
    });

    it('is a no-op when the member never had a join ID', async () => {
      const member = await repo.save(makeMember(repo, null));
      const changes = await service.resequenceAfterRemoval(GUILD_ID, member.id);
      expect(changes).toEqual([]);
    });

    it('handles removal from a large sequence without gaps (stress case)', async () => {
      const count = 50;
      const members: MemberEntity[] = [];
      for (let i = 1; i <= count; i += 1) {
        members.push(await repo.save(makeMember(repo, i)));
      }
      // Remove ID 10
      await service.resequenceAfterRemoval(GUILD_ID, members[9].id);

      const remaining = await repo.findAllWithJoinId(GUILD_ID);
      expect(remaining).toHaveLength(count - 1);
      const ids = remaining.map((m) => m.joinId as number).sort((a, b) => a - b);
      ids.forEach((id, index) => expect(id).toBe(index + 1));
    });
  });

  describe('moveMemberToId (/id-edit)', () => {
    it('moving a member down the list shifts everyone in between up by one', async () => {
      const m1 = await repo.save(makeMember(repo, 1));
      const m2 = await repo.save(makeMember(repo, 2));
      const m3 = await repo.save(makeMember(repo, 3));
      const m4 = await repo.save(makeMember(repo, 4));

      // Move m1 (id 1) to id 3
      await service.moveMemberToId(GUILD_ID, m1.id, 3);

      expect((await repo.findById(m1.id))?.joinId).toBe(3);
      expect((await repo.findById(m2.id))?.joinId).toBe(1);
      expect((await repo.findById(m3.id))?.joinId).toBe(2);
      expect((await repo.findById(m4.id))?.joinId).toBe(4);

      const ids = (await repo.findAllWithJoinId(GUILD_ID))
        .map((m) => m.joinId as number)
        .sort((a, b) => a - b);
      ids.forEach((id, index) => expect(id).toBe(index + 1));
    });

    it('moving a member up the list shifts everyone in between down by one', async () => {
      const m1 = await repo.save(makeMember(repo, 1));
      const m2 = await repo.save(makeMember(repo, 2));
      const m3 = await repo.save(makeMember(repo, 3));
      const m4 = await repo.save(makeMember(repo, 4));

      // Move m4 (id 4) to id 2
      await service.moveMemberToId(GUILD_ID, m4.id, 2);

      expect((await repo.findById(m4.id))?.joinId).toBe(2);
      expect((await repo.findById(m1.id))?.joinId).toBe(1);
      expect((await repo.findById(m2.id))?.joinId).toBe(3);
      expect((await repo.findById(m3.id))?.joinId).toBe(4);

      const ids = (await repo.findAllWithJoinId(GUILD_ID))
        .map((m) => m.joinId as number)
        .sort((a, b) => a - b);
      ids.forEach((id, index) => expect(id).toBe(index + 1));
    });

    it('placing a memberless-ID member into the sequence shifts everyone else up', async () => {
      const m1 = await repo.save(makeMember(repo, 1));
      const m2 = await repo.save(makeMember(repo, 2));
      const newcomer = await repo.save(makeMember(repo, null));

      await service.moveMemberToId(GUILD_ID, newcomer.id, 2);

      expect((await repo.findById(newcomer.id))?.joinId).toBe(2);
      expect((await repo.findById(m1.id))?.joinId).toBe(1);
      expect((await repo.findById(m2.id))?.joinId).toBe(3);
    });

    it('clamps a target above the max to the next available slot', async () => {
      await repo.save(makeMember(repo, 1));
      const m2 = await repo.save(makeMember(repo, 2));

      await service.moveMemberToId(GUILD_ID, m2.id, 999);

      // Only 2 members exist, so max valid slot is 2 (its own position, no-op)
      expect((await repo.findById(m2.id))?.joinId).toBe(2);
    });

    it('is a no-op when moving to the same ID', async () => {
      const m1 = await repo.save(makeMember(repo, 1));
      await repo.save(makeMember(repo, 2));

      const changes = await service.moveMemberToId(GUILD_ID, m1.id, 1);

      expect(changes).toHaveLength(1);
      expect(changes[0].newJoinId).toBe(1);
    });
  });

  describe('backfill', () => {
    it('assigns IDs 1..N ordered by join date, oldest first', async () => {
      const older = repo.create({
        guildId: GUILD_ID,
        discordUserId: 'u-older',
        username: 'older',
        displayName: 'Older',
        joinId: null,
        guildJoinedAt: new Date('2022-01-01'),
      });
      const newer = repo.create({
        guildId: GUILD_ID,
        discordUserId: 'u-newer',
        username: 'newer',
        displayName: 'Newer',
        joinId: null,
        guildJoinedAt: new Date('2023-01-01'),
      });
      await repo.save(older);
      await repo.save(newer);

      // Caller is responsible for ordering; service just assigns sequentially.
      const result = await service.backfill(GUILD_ID, [older, newer]);

      expect(result.find((m) => m.id === older.id)?.joinId).toBe(1);
      expect(result.find((m) => m.id === newer.id)?.joinId).toBe(2);
    });

    it('never overwrites a member who already has a join ID', async () => {
      const existing = await repo.save(makeMember(repo, 1));
      const backfillCandidate = repo.create({
        guildId: GUILD_ID,
        discordUserId: 'u-candidate',
        username: 'candidate',
        displayName: 'Candidate',
        joinId: null,
      });
      await repo.save(backfillCandidate);

      await service.backfill(GUILD_ID, [existing, backfillCandidate]);

      expect((await repo.findById(existing.id))?.joinId).toBe(1); // untouched
      expect((await repo.findById(backfillCandidate.id))?.joinId).toBe(2); // starts after max
    });

    it('starting IDs continue above the current max rather than always at 1', async () => {
      await repo.save(makeMember(repo, 1));
      await repo.save(makeMember(repo, 2));
      const candidate = repo.create({
        guildId: GUILD_ID,
        discordUserId: 'u-candidate-2',
        username: 'candidate2',
        displayName: 'Candidate 2',
        joinId: null,
      });
      await repo.save(candidate);

      const result = await service.backfill(GUILD_ID, [candidate]);
      expect(result[0].joinId).toBe(3);
    });
  });

  describe('OG role eligibility', () => {
    it('is eligible for IDs 1 through 500 inclusive', () => {
      expect(IdSequencerService.isEligibleForOgRole(1)).toBe(true);
      expect(IdSequencerService.isEligibleForOgRole(OG_ROLE_MAX_ID)).toBe(true);
    });

    it('is not eligible above 500 or for null', () => {
      expect(IdSequencerService.isEligibleForOgRole(OG_ROLE_MAX_ID + 1)).toBe(false);
      expect(IdSequencerService.isEligibleForOgRole(null)).toBe(false);
    });

    it('a member re-sequenced into the top 500 becomes eligible', async () => {
      // Simulate ID 501 shifting down to 500 after a removal above it.
      const members: MemberEntity[] = [];
      for (let i = 1; i <= 501; i += 1) {
        members.push(await repo.save(makeMember(repo, i)));
      }
      const removedAt250 = members[249]; // joinId 250

      const changes = await service.resequenceAfterRemoval(GUILD_ID, removedAt250.id);
      const member501Change = changes.find((c) => c.member.id === members[500].id);

      expect(member501Change?.oldJoinId).toBe(501);
      expect(member501Change?.newJoinId).toBe(500);
      expect(IdSequencerService.isEligibleForOgRole(member501Change!.newJoinId)).toBe(true);
    });
  });
});
