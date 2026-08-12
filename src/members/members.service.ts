import { Inject, Injectable } from '@nestjs/common';
import { MemberEntity } from '../database/entities/member.entity';
import { IMemberRepository, MEMBER_REPOSITORY } from './member.repository';

export interface UpsertMemberOnJoinInput {
  guildId: string;
  discordUserId: string;
  username: string;
  displayName: string;
  accountCreatedAt: Date;
  guildJoinedAt: Date;
  isBot: boolean;
}

/**
 * Owns basic member CRUD and the "resolve any of username / Discord ID /
 * join ID to a single member" lookup logic. Does NOT own ID-sequencing
 * math (see IdSequencerService) or Discord.js specifics.
 */
@Injectable()
export class MembersService {
  constructor(
    @Inject(MEMBER_REPOSITORY)
    private readonly memberRepository: IMemberRepository,
  ) {}

  /**
   * Persists a newly-seen member. Bot accounts are recorded (so we know
   * they exist / for audit purposes) but per spec must never receive a
   * join ID -- callers must not pass bot members into ID assignment flows.
   */
  async recordJoin(input: UpsertMemberOnJoinInput): Promise<MemberEntity> {
    const existing = await this.memberRepository.findByDiscordUserId(
      input.guildId,
      input.discordUserId,
    );
    if (existing) {
      existing.username = input.username;
      existing.displayName = input.displayName;
      existing.guildJoinedAt = input.guildJoinedAt;
      existing.isBot = input.isBot;
      return this.memberRepository.save(existing);
    }

    const member = this.memberRepository.create({
      guildId: input.guildId,
      discordUserId: input.discordUserId,
      username: input.username,
      displayName: input.displayName,
      accountCreatedAt: input.accountCreatedAt,
      guildJoinedAt: input.guildJoinedAt,
      isBot: input.isBot,
      joinId: null,
      isPendingApproval: false,
      hasOgRole: false,
    });
    return this.memberRepository.save(member);
  }

  findByDiscordUserId(guildId: string, discordUserId: string): Promise<MemberEntity | null> {
    return this.memberRepository.findByDiscordUserId(guildId, discordUserId);
  }

  findById(id: string): Promise<MemberEntity | null> {
    return this.memberRepository.findById(id);
  }

  listAllWithJoinId(guildId: string): Promise<MemberEntity[]> {
    return this.memberRepository.findAllWithJoinId(guildId);
  }

  listAllWithoutJoinId(guildId: string): Promise<MemberEntity[]> {
    return this.memberRepository.findAllWithoutJoinId(guildId);
  }

  save(member: MemberEntity): Promise<MemberEntity> {
    return this.memberRepository.save(member);
  }

  /**
   * Resolves a single free-form query to exactly one member by trying, in
   * order: exact Discord user ID (snowflake, all digits), exact numeric
   * join ID, then username -- without ever asking the caller which mode
   * they meant, per the /lookup spec.
   */
  async resolve(guildId: string, query: string): Promise<MemberEntity | null> {
    const trimmed = query.trim();

    // Discord snowflakes are numeric strings, typically 17-20 digits.
    // Also accept a raw mention like <@123456789012345678>.
    const mentionMatch = trimmed.match(/^<@!?(\d+)>$/);
    const snowflakeCandidate = mentionMatch ? mentionMatch[1] : trimmed;
    if (/^\d{15,25}$/.test(snowflakeCandidate)) {
      const byDiscordId = await this.memberRepository.findByDiscordUserId(
        guildId,
        snowflakeCandidate,
      );
      if (byDiscordId) return byDiscordId;
    }

    // A short numeric string (fewer than 15 digits) is far more likely to be
    // a sequential join ID than a Discord snowflake.
    if (/^\d{1,14}$/.test(trimmed)) {
      const byJoinId = await this.memberRepository.findByJoinId(guildId, Number(trimmed));
      if (byJoinId) return byJoinId;
    }

    const byUsername = await this.memberRepository.findByUsername(guildId, trimmed.replace(/^@/, ''));
    if (byUsername) return byUsername;

    return null;
  }
}
