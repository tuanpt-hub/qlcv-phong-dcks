import { Module } from '@nestjs/common';
import { EofficeController } from './eoffice.controller';
import { EofficeService } from './eoffice.service';

@Module({
  controllers: [EofficeController],
  providers: [EofficeService],
})
export class EofficeModule {}
