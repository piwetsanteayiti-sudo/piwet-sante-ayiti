import { Controller, Get, Param, Query, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../auth/roles.js';
import { SlugParamDto } from '../../common/dto/params.dto.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from '../content/dto/locale-query.dto.js';
import { NewsQueryDto } from './dto/news.dto.js';
import { DEFAULT_NEWS_PAGE_SIZE, NEWS_LIST_THROTTLE } from './news.config.js';
import { NewsService, type NewsDetail, type NewsPage } from './news.service.js';
import { PublicCacheInterceptor } from '../../common/public-cache/public-cache.interceptor.js';

/** Routes publiques des actualités (cahier § 16.1). Lecture seule. */
@UseInterceptors(PublicCacheInterceptor)
@Controller('news')
export class NewsController {
  constructor(private readonly news: NewsService) {}

  /** Liste paginée (limit ≤ 50), 30 requêtes par minute et par adresse IP. */
  @Get()
  @Public()
  @Throttle({ default: NEWS_LIST_THROTTLE })
  list(@Query() query: NewsQueryDto): Promise<NewsPage> {
    return this.news.list(query.page ?? 1, query.limit ?? DEFAULT_NEWS_PAGE_SIZE, query.locale ?? DEFAULT_LOCALE);
  }

  /** Fiche d'une actualité publiée ; 404 si absente, non publiée ou programmée. */
  @Get(':slug')
  @Public()
  get(@Param() params: SlugParamDto, @Query() query: LocaleQueryDto): Promise<NewsDetail> {
    return this.news.getBySlug(params.slug, query.locale ?? DEFAULT_LOCALE);
  }
}
