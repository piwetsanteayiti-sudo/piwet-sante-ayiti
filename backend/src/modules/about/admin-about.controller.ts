import { Body, Controller, ForbiddenException, Get, Param, Patch, Post, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { IdParamDto, StatusDto, TranslationParamsDto } from '../../common/dto/params.dto.js';
import { assertCanEditLocale } from '../../common/editorial.js';
import type { AdminContext } from '../../common/request-context.js';
import { AdminAboutService } from './admin-about.service.js';
import {
  CreateGovernanceBodyDto,
  CreateValueDto,
  GovernanceTranslationDto,
  UpdateGovernanceBodyDto,
  UpdateValueDto,
  ValueTranslationDto,
} from './dto/admin-about.dto.js';

/**
 * Archiver une valeur ou un organe : Administrateur seulement (matrice,
 * ligne « À propos ») ; publier, dépublier : Éditeur et Administrateur.
 */
function assertCanSetStatus(admin: AdminContext, status: StatusDto['status']): void {
  if (status === 'archived' && admin.role !== 'admin') throw new ForbiddenException('Accès refusé');
}

/**
 * /admin/about (cahier § 16.2) : valeurs et gouvernance. Rôles : matrice,
 * ligne « À propos : valeurs, gouvernance » — lire : T E A ; créer : A ;
 * modifier : E A ; traduire : T E A (texte FR : E A) ; publier : E A ;
 * archiver : A. Les textes histoire, mission, vision et nature sont des
 * pages (/admin/pages).
 */
@Controller('admin/about')
export class AdminAboutController {
  constructor(private readonly about: AdminAboutService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  overview() {
    return this.about.overview();
  }

  // --- Valeurs ---------------------------------------------------------------

  @Get('values/:id')
  @Roles('translator', 'editor', 'admin')
  getValue(@Param() params: IdParamDto) {
    return this.about.getValue(params.id);
  }

  @Post('values')
  @Roles('admin')
  createValue(@Req() req: Request, @Body() dto: CreateValueDto) {
    return this.about.createValue(req.admin!, dto);
  }

  @Patch('values/:id')
  @Roles('editor', 'admin')
  updateValue(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdateValueDto) {
    return this.about.updateValue(req.admin!, params.id, dto);
  }

  @Put('values/:id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translateValue(@Req() req: Request, @Param() params: TranslationParamsDto, @Body() dto: ValueTranslationDto) {
    assertCanEditLocale(req.admin!, params.locale);
    return this.about.translateValue(req.admin!, params.id, params.locale, dto);
  }

  @Patch('values/:id/status')
  @Roles('editor', 'admin')
  setValueStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: StatusDto) {
    assertCanSetStatus(req.admin!, dto.status);
    return this.about.setValueStatus(req.admin!, params.id, dto.status);
  }

  // --- Gouvernance -----------------------------------------------------------

  @Get('governance/:id')
  @Roles('translator', 'editor', 'admin')
  getBody(@Param() params: IdParamDto) {
    return this.about.getBody(params.id);
  }

  @Post('governance')
  @Roles('admin')
  createBody(@Req() req: Request, @Body() dto: CreateGovernanceBodyDto) {
    return this.about.createBody(req.admin!, dto);
  }

  @Patch('governance/:id')
  @Roles('editor', 'admin')
  updateBody(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdateGovernanceBodyDto) {
    return this.about.updateBody(req.admin!, params.id, dto);
  }

  @Put('governance/:id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translateBody(
    @Req() req: Request,
    @Param() params: TranslationParamsDto,
    @Body() dto: GovernanceTranslationDto,
  ) {
    assertCanEditLocale(req.admin!, params.locale);
    return this.about.translateBody(req.admin!, params.id, params.locale, dto);
  }

  @Patch('governance/:id/status')
  @Roles('editor', 'admin')
  setBodyStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: StatusDto) {
    assertCanSetStatus(req.admin!, dto.status);
    return this.about.setBodyStatus(req.admin!, params.id, dto.status);
  }
}
