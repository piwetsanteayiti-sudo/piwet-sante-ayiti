import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '../../auth/roles.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from '../content/dto/locale-query.dto.js';
import { PartnershipsService, type PartnershipsContent } from './partnerships.service.js';

/** Route publique des partenariats (cahier § 16.1). Lecture seule. */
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
