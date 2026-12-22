import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { AdminListQueryDto, IdParamDto, StatusDto, TranslationParamsDto } from '../../common/dto/params.dto.js';
import { assertCanEditLocale } from '../../common/editorial.js';
import { AdminPublicationsService } from './admin-publications.service.js';
import { CreatePublicationDto, PublicationTranslationDto, UpdatePublicationDto } from './dto/publications.dto.js';

/**
 * /admin/publications (cahier § 16.2). Rôles : matrice-permissions.md, ligne
 * « Publications » — lire : T E A ; créer, modifier : E A ; traduire : T E A
 * (texte de référence FR : E A) ; publier, dépublier : A (note 4, contrôlé
 * par le service selon le statut courant) ; archiver : E A. Pas de
 * suppression physique exposée.
 */
@Controller('admin/publications')
export class AdminPublicationsController {
  constructor(private readonly publications: AdminPublicationsService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  list(@Query() query: AdminListQueryDto) {
    return this.publications.list(query.page ?? 1, query.limit ?? 20, query.status, query);
  }

  @Get(':id')
  @Roles('translator', 'editor', 'admin')
  get(@Param() params: IdParamDto) {
    return this.publications.get(params.id);
  }

  @Post()
  @Roles('editor', 'admin')
  create(@Req() req: Request, @Body() dto: CreatePublicationDto) {
    return this.publications.create(req.admin!, dto);
  }

  @Patch(':id')
  @Roles('editor', 'admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdatePublicationDto) {
    return this.publications.update(req.admin!, params.id, dto);
  }

  @Put(':id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translate(@Req() req: Request, @Param() params: TranslationParamsDto, @Body() dto: PublicationTranslationDto) {
    assertCanEditLocale(req.admin!, params.locale);
    return this.publications.translate(req.admin!, params.id, params.locale, dto);
  }

  @Patch(':id/status')
  @Roles('editor', 'admin')
  setStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: StatusDto) {
    return this.publications.setStatus(req.admin!, params.id, dto.status);
  }
}
