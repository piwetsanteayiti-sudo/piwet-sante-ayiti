import { Controller, Get, Param, Query, UseInterceptors } from '@nestjs/common';
import { Public } from '../../auth/roles.js';
import { SlugParamDto } from '../../common/dto/params.dto.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from '../content/dto/locale-query.dto.js';
import { ExpertiseService, type ExpertiseDetail, type ExpertiseSummary } from './expertise.service.js';
import { PublicCacheInterceptor } from '../../common/public-cache/public-cache.interceptor.js';

/** Routes publiques des domaines d'expertise (cahier § 16.1). Lecture seule. */
@UseInterceptors(PublicCacheInterceptor)
@Controller('expertise')
export class ExpertiseController {
  constructor(private readonly expertise: ExpertiseService) {}

  /** Domaines publiés, dans l'ordre administrable. */
  @Get()
  @Public()
  list(@Query() query: LocaleQueryDto): Promise<ExpertiseSummary[]> {
    return this.expertise.list(query.locale ?? DEFAULT_LOCALE);
  }

  /** Fiche d'un domaine publié ; 404 si absent ou non publié. */
  @Get(':slug')
  @Public()
  get(@Param() params: SlugParamDto, @Query() query: LocaleQueryDto): Promise<ExpertiseDetail> {
    return this.expertise.get(params.slug, query.locale ?? DEFAULT_LOCALE);
  }
}
