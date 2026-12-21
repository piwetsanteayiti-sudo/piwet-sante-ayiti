import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '../../auth/roles.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from '../content/dto/locale-query.dto.js';
import { AboutService, type AboutContent } from './about.service.js';

/** GET /about?locale= (cahier § 16.1) : histoire, mission, vision, valeurs, gouvernance. */
@Controller('about')
export class AboutController {
  constructor(private readonly about: AboutService) {}

  @Get()
  @Public()
  get(@Query() query: LocaleQueryDto): Promise<AboutContent> {
    return this.about.get(query.locale ?? DEFAULT_LOCALE);
  }
}
