import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  ApprovalRecordEntity,
  ApprovalStatus,
} from '../database/entities/approval-record.entity';

export interface CreatePendingApprovalInput {
  guildId: string;
  memberId: string;
  joinId: number;
}

/**
 * Owns the moderator-approval workflow: every new join-ID assignment starts
 * in a pending state and must be explicitly approved before it's considered
 * final. Moderators may also edit or delete an approval record afterward.
 * This service only manages the ApprovalRecord bookkeeping -- actually
 * granting/revoking anything downstream (e.g. treating an ID as "official")
 * is the caller's responsibility.
 */
@Injectable()
export class ApprovalsService {
  constructor(
    @InjectRepository(ApprovalRecordEntity)
    private readonly repo: Repository<ApprovalRecordEntity>,
  ) {}

  async createPending(input: CreatePendingApprovalInput): Promise<ApprovalRecordEntity> {
    const record = this.repo.create({
      guildId: input.guildId,
      memberId: input.memberId,
      joinId: input.joinId,
      status: ApprovalStatus.PENDING,
    });
    return this.repo.save(record);
  }

  async findById(id: string): Promise<ApprovalRecordEntity | null> {
    return this.repo.findOne({ where: { id } });
  }

  async findByMemberId(memberId: string): Promise<ApprovalRecordEntity | null> {
    return this.repo.findOne({ where: { memberId }, order: { createdAt: 'DESC' } });
  }

  async approve(id: string, approvedByDiscordUserId: string): Promise<ApprovalRecordEntity> {
    const record = await this.getOrThrow(id);
    record.status = ApprovalStatus.APPROVED;
    record.approvedByDiscordUserId = approvedByDiscordUserId;
    record.approvedAt = new Date();
    return this.repo.save(record);
  }

  async edit(
    id: string,
    newJoinId: number,
    editedByDiscordUserId: string,
  ): Promise<ApprovalRecordEntity> {
    const record = await this.getOrThrow(id);
    record.joinId = newJoinId;
    record.lastEditedByDiscordUserId = editedByDiscordUserId;
    return this.repo.save(record);
  }

  async delete(id: string, deletedByDiscordUserId: string): Promise<ApprovalRecordEntity> {
    const record = await this.getOrThrow(id);
    record.status = ApprovalStatus.DELETED;
    record.lastEditedByDiscordUserId = deletedByDiscordUserId;
    return this.repo.save(record);
  }

  private async getOrThrow(id: string): Promise<ApprovalRecordEntity> {
    const record = await this.findById(id);
    if (!record) {
      throw new NotFoundException(`Approval record ${id} not found`);
    }
    return record;
  }
}
