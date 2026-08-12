import { MemberEntity } from '../database/entities/member.entity';
import { IMemberRepository } from '../members/member.repository';

let uuidCounter = 0;
function fakeUuid(): string {
  uuidCounter += 1;
  return `member-${uuidCounter}`;
}

/** Simple in-memory implementation used only by unit tests. */
export class InMemoryMemberRepository implements IMemberRepository {
  private members = new Map<string, MemberEntity>();

  seed(members: MemberEntity[]): void {
    for (const member of members) {
      this.members.set(member.id, member);
    }
  }

  async findById(id: string): Promise<MemberEntity | null> {
    return this.members.get(id) ?? null;
  }

  async findByDiscordUserId(guildId: string, discordUserId: string): Promise<MemberEntity | null> {
    return (
      [...this.members.values()].find(
        (m) => m.guildId === guildId && m.discordUserId === discordUserId,
      ) ?? null
    );
  }

  async findByUsername(guildId: string, username: string): Promise<MemberEntity | null> {
    return (
      [...this.members.values()].find((m) => m.guildId === guildId && m.username === username) ??
      null
    );
  }

  async findByJoinId(guildId: string, joinId: number): Promise<MemberEntity | null> {
    return (
      [...this.members.values()].find((m) => m.guildId === guildId && m.joinId === joinId) ?? null
    );
  }

  async findAllWithJoinId(guildId: string): Promise<MemberEntity[]> {
    return [...this.members.values()]
      .filter((m) => m.guildId === guildId && m.joinId !== null)
      .sort((a, b) => (a.joinId as number) - (b.joinId as number));
  }

  async findAllWithoutJoinId(guildId: string): Promise<MemberEntity[]> {
    return [...this.members.values()]
      .filter((m) => m.guildId === guildId && m.joinId === null)
      .sort((a, b) => a.guildJoinedAt.getTime() - b.guildJoinedAt.getTime());
  }

  async findWithJoinIdAtLeast(guildId: string, threshold: number): Promise<MemberEntity[]> {
    return [...this.members.values()]
      .filter((m) => m.guildId === guildId && m.joinId !== null && m.joinId >= threshold)
      .sort((a, b) => (a.joinId as number) - (b.joinId as number));
  }

  async save(member: MemberEntity): Promise<MemberEntity> {
    if (!member.id) {
      member.id = fakeUuid();
    }
    this.members.set(member.id, member);
    return member;
  }

  async saveMany(members: MemberEntity[]): Promise<MemberEntity[]> {
    for (const member of members) {
      await this.save(member);
    }
    return members;
  }

  create(partial: Partial<MemberEntity>): MemberEntity {
    const entity = new MemberEntity();
    Object.assign(entity, {
      id: partial.id ?? fakeUuid(),
      guildId: partial.guildId ?? 'guild-1',
      discordUserId: partial.discordUserId ?? '',
      username: partial.username ?? '',
      displayName: partial.displayName ?? '',
      accountCreatedAt: partial.accountCreatedAt ?? new Date(),
      guildJoinedAt: partial.guildJoinedAt ?? new Date(),
      joinId: partial.joinId ?? null,
      isPendingApproval: partial.isPendingApproval ?? false,
      hasOgRole: partial.hasOgRole ?? false,
      isBot: partial.isBot ?? false,
    });
    return entity;
  }

  async getMaxJoinId(guildId: string): Promise<number> {
    const ids = [...this.members.values()]
      .filter((m) => m.guildId === guildId && m.joinId !== null)
      .map((m) => m.joinId as number);
    return ids.length > 0 ? Math.max(...ids) : 0;
  }

  // The in-memory fake has no real transactional isolation; unit tests only
  // rely on the sequencing math, not on partial-failure rollback behavior.
  async withTransaction<T>(work: (repo: IMemberRepository) => Promise<T>): Promise<T> {
    return work(this);
  }
}
