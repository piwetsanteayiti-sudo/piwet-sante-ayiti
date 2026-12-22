import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { AdminListQueryDto, IdParamDto, StatusDto, TranslationParamsDto } from '../../common/dto/params.dto.js';
import { assertCanEditLocale } from '../../common/editorial.js';
import { AdminNavigationService } from './admin-navigation.service.js';
import { CreateNavigationDto, NavigationTranslationDto, UpdateNavigationDto } from './dto/admin-navigation.dto.js';

/**
 * /admin/navigation (cahier § 16.2). Rôles : matrice-permissions.md, ligne
 * « Navigation » — lire : T E A ; créer, modifier, publier, archiver : A ;
 * traduire : T E A (texte de référence FR : E A). Pas de suppression
 * physique (M7, § 15.2).
 */
@Controller('admin/navigation')
export class AdminNavigationController {
  constructor(private readonly navigation: AdminNavigationService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  list(@Query() query: AdminListQueryDto) {
    return this.navigation.list(query.page ?? 1, query.limit ?? 20, query.status, query);
  }

  @Get(':id')
  @Roles('translator', 'editor', 'admin')
  get(@Param() params: IdParamDto) {
    return this.navigation.get(params.id);
  }

  @Post()
  @Roles('admin')
  create(@Req() req: Request, @Body() dto: CreateNavigationDto) {
    return this.navigation.create(req.admin!, dto);
  }

  @Patch(':id')
  @Roles('admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdateNavigationDto) {
    return this.navigation.update(req.admin!, params.id, dto);
  }

  @Put(':id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translate(@Req() req: Request, @Param() params: TranslationParamsDto, @Body() dto: NavigationTranslationDto) {
    assertCanEditLocale(req.admin!, params.locale);
    return this.navigation.translate(req.admin!, params.id, params.locale, dto);
  }

  @Patch(':id/status')
  @Roles('admin')
  setStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: StatusDto) {
    return this.navigation.setStatus(req.admin!, params.id, dto.status);
  }
}
