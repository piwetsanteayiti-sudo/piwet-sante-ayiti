import { Controller, Get, Param, Query, UseInterceptors } from '@nestjs/common';
import { Public } from '../../auth/roles.js';
import { SlugParamDto } from '../../common/dto/params.dto.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from './dto/locale-query.dto.js';
import { NavigationService, type NavigationEntry } from './navigation.service.js';
import { PagesService, type PageContent } from './pages.service.js';
import { SiteSettingsService, type SiteSettings } from './site-settings.service.js';
import { PublicCacheInterceptor } from '../../common/public-cache/public-cache.interceptor.js';

/** Routes publiques du socle (cahier § 16.1). Lecture seule. */
@UseInterceptors(PublicCacheInterceptor)
@Controller()
export class ContentController {
  constructor(
    private readonly siteSettings: SiteSettingsService,
    private readonly navigation: NavigationService,
    private readonly pages: PagesService,
  ) {}

  @Get('site-settings')
  @Public()
  getSiteSettings(@Query() query: LocaleQueryDto): Promise<SiteSettings> {
    return this.siteSettings.get(query.locale ?? DEFAULT_LOCALE);
  }

  @Get('navigation')
  @Public()
  getNavigation(@Query() query: LocaleQueryDto): Promise<NavigationEntry[]> {
    return this.navigation.list(query.locale ?? DEFAULT_LOCALE);
  }

  /** Page institutionnelle publiée ; 404 si absente ou non publiée. */
  @Get('pages/:slug')
  @Public()
  getPage(@Param() params: SlugParamDto, @Query() query: LocaleQueryDto): Promise<PageContent> {
    return this.pages.getBySlug(params.slug, query.locale ?? DEFAULT_LOCALE);
  }
}
