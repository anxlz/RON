import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MemberEntity } from '../database/entities/member.entity';
import { MEMBER_REPOSITORY } from './member.repository';
import { MembersService } from './members.service';
import { TypeOrmMemberRepository } from './typeorm-member.repository';

@Module({
  imports: [TypeOrmModule.forFeature([MemberEntity])],
  providers: [
    TypeOrmMemberRepository,
    { provide: MEMBER_REPOSITORY, useExisting: TypeOrmMemberRepository },
    MembersService,
  ],
  exports: [MEMBER_REPOSITORY, MembersService],
})
export class MembersModule {}
