import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, MoreThanOrEqual, Not, IsNull, Repository } from 'typeorm';
import { MemberEntity } from '../database/entities/member.entity';
import { IMemberRepository } from './member.repository';

@Injectable()
export class TypeOrmMemberRepository implements IMemberRepository {
  constructor(
    @InjectRepository(MemberEntity)
    private readonly repo: Repository<MemberEntity>,
    private readonly dataSource: DataSource,
  ) {}

  findById(id: string): Promise<MemberEntity | null> {
    return this.repo.findOne({ where: { id } });
  }

  findByDiscordUserId(guildId: string, discordUserId: string): Promise<MemberEntity | null> {
    return this.repo.findOne({ where: { guildId, discordUserId } });
  }

  findByUsername(guildId: string, username: string): Promise<MemberEntity | null> {
    return this.repo.findOne({ where: { guildId, username } });
  }

  findByJoinId(guildId: string, joinId: number): Promise<MemberEntity | null> {
    return this.repo.findOne({ where: { guildId, joinId } });
  }

  findAllWithJoinId(guildId: string): Promise<MemberEntity[]> {
    return this.repo.find({
      where: { guildId, joinId: Not(IsNull()) },
      order: { joinId: 'ASC' },
    });
  }

  findAllWithoutJoinId(guildId: string): Promise<MemberEntity[]> {
    return this.repo.find({
      where: { guildId, joinId: IsNull() },
      order: { guildJoinedAt: 'ASC' },
    });
  }

  findWithJoinIdAtLeast(guildId: string, threshold: number): Promise<MemberEntity[]> {
    return this.repo.find({
      where: { guildId, joinId: MoreThanOrEqual(threshold) },
      order: { joinId: 'ASC' },
    });
  }

  save(member: MemberEntity): Promise<MemberEntity> {
    return this.repo.save(member);
  }

  saveMany(members: MemberEntity[]): Promise<MemberEntity[]> {
    return this.repo.save(members);
  }

  create(partial: Partial<MemberEntity>): MemberEntity {
    return this.repo.create(partial);
  }

  async getMaxJoinId(guildId: string): Promise<number> {
    const result = await this.repo
      .createQueryBuilder('member')
      .select('MAX(member.joinId)', 'max')
      .where('member.guildId = :guildId', { guildId })
      .getRawOne<{ max: number | null }>();
    return result?.max ?? 0;
  }

  async withTransaction<T>(work: (repo: IMemberRepository) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(async (manager) => {
      const scopedRepo = new TypeOrmMemberRepository(
        manager.getRepository(MemberEntity),
        this.dataSource,
      );
      return work(scopedRepo);
    });
  }
}
