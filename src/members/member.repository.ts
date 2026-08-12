import { MemberEntity } from '../database/entities/member.entity';

/**
 * Repository abstraction over member persistence. IdSequencerService and
 * MembersService depend on this interface, not on TypeORM directly, so the
 * re-sequencing logic can be unit tested with an in-memory fake.
 */
export const MEMBER_REPOSITORY = Symbol('MEMBER_REPOSITORY');

export interface IMemberRepository {
  findById(id: string): Promise<MemberEntity | null>;
  findByDiscordUserId(guildId: string, discordUserId: string): Promise<MemberEntity | null>;
  findByUsername(guildId: string, username: string): Promise<MemberEntity | null>;
  findByJoinId(guildId: string, joinId: number): Promise<MemberEntity | null>;
  findAllWithJoinId(guildId: string): Promise<MemberEntity[]>;
  findAllWithoutJoinId(guildId: string): Promise<MemberEntity[]>;
  /** All members with joinId >= threshold, ordered ascending by joinId. */
  findWithJoinIdAtLeast(guildId: string, threshold: number): Promise<MemberEntity[]>;
  save(member: MemberEntity): Promise<MemberEntity>;
  saveMany(members: MemberEntity[]): Promise<MemberEntity[]>;
  create(partial: Partial<MemberEntity>): MemberEntity;
  getMaxJoinId(guildId: string): Promise<number>;

  /**
   * Runs `work` against a repository instance scoped to a single atomic
   * transaction. Implementations that can't provide real DB transactions
   * (e.g. simple in-memory fakes used in unit tests) may simply invoke
   * `work(this)` directly -- callers must not rely on partial rollback
   * behavior outside of the real TypeORM implementation.
   */
  withTransaction<T>(work: (repo: IMemberRepository) => Promise<T>): Promise<T>;
}
