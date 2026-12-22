import { Module } from '@nestjs/common';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

/** SearchModule (cahier § 14.1) : recherche transversale dans les contenus publics. */
@Module({
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
