import { Module } from '@nestjs/common';
import { TthcController } from './tthc.controller';
import { TthcService } from './tthc.service';

@Module({
  controllers: [TthcController],
  providers: [TthcService],
  exports: [TthcService],
})
export class TthcModule {}
