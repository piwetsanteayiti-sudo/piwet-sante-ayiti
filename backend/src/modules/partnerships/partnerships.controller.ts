import { Controller, Get, Query, UseInterceptors } from '@nestjs/common';
import { Public } from '../../auth/roles.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from '../content/dto/locale-query.dto.js';
import { PartnershipsService, type PartnershipsContent } from './partnerships.service.js';
import { PublicCacheInterceptor } from '../../common/public-cache/public-cache.interceptor.js';

/** Route publique des partenariats (cahier § 16.1). Lecture seule. */
@UseInterceptors(PublicCacheInterceptor)
@Controller('partnerships')
export class PartnershipsController {
  constructor(private readonly partnerships: PartnershipsService) {}

  /** Types de partenaires et axes de collaboration publiés. */
  @Get()
  @Public()
  get(@Query() query: LocaleQueryDto): Promise<PartnershipsContent> {
    return this.partnerships.get(query.locale ?? DEFAULT_LOCALE);
  }
}
