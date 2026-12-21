import { Controller, Get, Param, Query } from '@nestjs/common';
import { Public } from '../../auth/roles.js';
import { SlugParamDto } from '../../common/dto/params.dto.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from '../content/dto/locale-query.dto.js';
import { ServicesService, type ServiceDetail, type ServiceSummary } from './services.service.js';

/** Routes publiques des services (cahier § 16.1). Lecture seule. */
@Controller('services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  /** Services publiés, dans l'ordre administrable. */
  @Get()
  @Public()
  list(@Query() query: LocaleQueryDto): Promise<ServiceSummary[]> {
    return this.services.list(query.locale ?? DEFAULT_LOCALE);
  }

  /** Fiche d'un service publié ; 404 si absent ou non publié. */
  @Get(':slug')
  @Public()
  get(@Param() params: SlugParamDto, @Query() query: LocaleQueryDto): Promise<ServiceDetail> {
    return this.services.get(params.slug, query.locale ?? DEFAULT_LOCALE);
  }
}
