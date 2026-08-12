import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Domain entity representing a guild member tracked by the join-ID system.
 *
 * Invariants (enforced by IdSequencerService, never mutated ad-hoc elsewhere):
 *  - `joinId` is either null (not yet backfilled / pending) or a positive,
 *    contiguous integer starting at 1 across all members that have one.
 *  - `discordUserId` is immutable once set.
 *  - Bot accounts are never persisted with a `joinId`.
 */
@Entity({ name: 'members' })
@Index(['guildId', 'discordUserId'], { unique: true })
export class MemberEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'text' })
  guildId!: string;

  /** Immutable, Discord-assigned snowflake. */
  @Column({ type: 'text' })
  discordUserId!: string;

  @Column({ type: 'text' })
  username!: string;

  @Column({ type: 'text' })
  displayName!: string;

  @Column({ type: 'datetime' })
  accountCreatedAt!: Date;

  @Column({ type: 'datetime' })
  guildJoinedAt!: Date;

  /**
   * Mutable, internal sequential join ID. Null until assigned (either via
   * backfill, a new-join event, or manual /id-edit). Must remain contiguous
   * with all other assigned IDs at all times -- see IdSequencerService.
   */
  @Column({ type: 'integer', nullable: true })
  joinId!: number | null;

  /**
   * A newly assigned joinId starts as "pending" until a moderator approves
   * it via /approve. Backfilled IDs are also pending until approved, per
   * spec ("New ID assignments enter a pending state until a moderator
   * approves them").
   */
  @Column({ type: 'boolean', default: false })
  isPendingApproval!: boolean;

  @Column({ type: 'boolean', default: false })
  hasOgRole!: boolean;

  @Column({ type: 'boolean', default: false })
  isBot!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
