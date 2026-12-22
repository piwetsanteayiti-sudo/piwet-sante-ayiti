import { Body, Controller, Get, Param, Patch, Put, Query, Req, UseInterceptors } from '@nestjs/common';
import type { Request } from 'express';
import { Public, Roles } from '../../auth/roles.js';
import { LocaleParamDto, StatusDto } from '../../common/dto/params.dto.js';
import { assertCanEditLocale } from '../../common/editorial.js';
import { DEFAULT_LOCALE } from '../../common/locale.js';
import { LocaleQueryDto } from '../content/dto/locale-query.dto.js';
import { AdminFounderService } from './admin-founder.service.js';
import { FounderTranslationDto, UpdateFounderDto } from './dto/admin-founder.dto.js';
import { FounderService, type FounderContent } from './founder.service.js';
import { PublicCacheInterceptor } from '../../common/public-cache/public-cache.interceptor.js';

/** GET /founder?locale= (cahier § 16.1) : profil publié, sinon 404. */
@UseInterceptors(PublicCacheInterceptor)
@Controller('founder')
export class FounderController {
  constructor(private readonly founder: FounderService) {}

  @Get()
  @Public()
  get(@Query() query: LocaleQueryDto): Promise<FounderContent> {
    return this.founder.get(query.locale ?? DEFAULT_LOCALE);
  }
}

/**
 * /admin/founder (cahier § 16.2). Rôles : matrice, ligne « Fondateur » et
 * correspondance des routes — lire : T E A ; modifier : E A ; traduire :
 * T E A (texte FR : E A) ; publier, archiver : A.
 */
@Controller('admin/founder')
export class AdminFounderController {
  constructor(private readonly founder: AdminFounderService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  get() {
    return this.founder.get();
  }

  @Patch()
  @Roles('editor', 'admin')
  update(@Req() req: Request, @Body() dto: UpdateFounderDto) {
    return this.founder.update(req.admin!, dto);
  }

  @Put('translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translate(@Req() req: Request, @Param() params: LocaleParamDto, @Body() dto: FounderTranslationDto) {
    assertCanEditLocale(req.admin!, params.locale);
    return this.founder.translate(req.admin!, params.locale, dto);
  }

  @Patch('status')
  @Roles('admin')
  setStatus(@Req() req: Request, @Body() dto: StatusDto) {
    return this.founder.setStatus(req.admin!, dto.status);
  }
}
