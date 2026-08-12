import { Module } from '@nestjs/common';
import { MembersModule } from '../members/members.module';
import { IdSequencerService } from './id-sequencer.service';

@Module({
  imports: [MembersModule],
  providers: [IdSequencerService],
  exports: [IdSequencerService],
})
export class IdSequencerModule {}
