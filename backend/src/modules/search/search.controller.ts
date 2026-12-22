import { Controller, Get, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/roles.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { SearchQueryDto } from './dto/search.dto.js';
import { DEFAULT_SEARCH_PAGE_SIZE, SEARCH_THROTTLE } from './search.config.js';
import { SearchService, type SearchPage } from './search.service.js';

/** Recherche globale publique (cahier § 10.2, § 16.1). Lecture seule. */
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  /** Contenus publiés et parus ; 30 requêtes par minute et par adresse IP. */
  @Get()
  @Public()
  @Throttle({ default: SEARCH_THROTTLE })
  find(@Query() query: SearchQueryDto): Promise<SearchPage> {
    return this.search.search({
      q: query.q,
      locale: query.locale ?? DEFAULT_LOCALE,
      type: query.type ?? null,
      page: query.page ?? 1,
      limit: query.limit ?? DEFAULT_SEARCH_PAGE_SIZE,
    });
  }
}
