import { Controller, Get, Param, Query, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/roles.js';
import { SlugParamDto } from '../../common/dto/params.dto.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from '../content/dto/locale-query.dto.js';
import { PublicationsQueryDto } from './dto/publications.dto.js';
import { DEFAULT_PAGE_SIZE } from './publications.config.js';
import { PublicationsService, type PublicationDetail, type PublicationsPage } from './publications.service.js';
import { PublicCacheInterceptor } from '../../common/public-cache/public-cache.interceptor.js';

/** Routes publiques des publications (cahier § 16.1). Lecture seule. */
@UseInterceptors(PublicCacheInterceptor)
@Controller('publications')
export class PublicationsController {
  constructor(private readonly publications: PublicationsService) {}

  /**
   * Catalogue filtré et paginé (limit ≤ 50). La recherche libre interroge la
   * base : débit limité plus bas que la limite globale (30 requêtes par
   * minute et par adresse IP), comme /search (CLAUDE.md règle 1).
   */
  @Get()
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  list(@Query() query: PublicationsQueryDto): Promise<PublicationsPage> {
    const { locale, page, limit, ...filters } = query;
    return this.publications.list(
      { ...filters, page: page ?? 1, limit: limit ?? DEFAULT_PAGE_SIZE },
      locale ?? DEFAULT_LOCALE,
    );
  }

  /** Fiche d'une publication publiée ; 404 si absente, non publiée ou programmée. */
  @Get(':slug')
  @Public()
  get(@Param() params: SlugParamDto, @Query() query: LocaleQueryDto): Promise<PublicationDetail> {
    return this.publications.getBySlug(params.slug, query.locale ?? DEFAULT_LOCALE);
  }
}
