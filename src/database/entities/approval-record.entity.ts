import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum ApprovalStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  DELETED = 'DELETED',
}

/**
 * Tracks the moderator approval workflow for a member's join-ID assignment.
 * One record per member per assignment event (initial assignment, or a
 * manual re-assignment via /id-edit that the workflow chooses to re-approve).
 */
@Entity({ name: 'approval_records' })
export class ApprovalRecordEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text' })
  guildId!: string;

  @Column({ type: 'text' })
  memberId!: string; // FK -> MemberEntity.id

  @Column({ type: 'integer' })
  joinId!: number;

  @Column({ type: 'text', default: ApprovalStatus.PENDING })
  status!: ApprovalStatus;

  @Column({ type: 'text', nullable: true })
  approvedByDiscordUserId!: string | null;

  @Column({ type: 'datetime', nullable: true })
  approvedAt!: Date | null;

  @Column({ type: 'text', nullable: true })
  lastEditedByDiscordUserId!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
