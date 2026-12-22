import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import {
  AdminListQueryDto,
  IdParamDto,
  StatusDto,
  TranslationParamsDto,
} from '../../common/dto/params.dto.js';
import { assertCanEditLocale } from '../../common/editorial.js';
import { AdminPagesService } from './admin-pages.service.js';
import { CreatePageDto, PageTranslationDto, UpdatePageDto } from './dto/admin-page.dto.js';

/**
 * /admin/pages (cahier § 16.2). Rôles : matrice-permissions.md, ligne
 * « Pages institutionnelles » — lire : T E A ; créer, modifier : E A ;
 * traduire : T E A (texte de référence FR : E A) ; publier, archiver : E A.
 * Suppression physique non exposée : archiver à la place (§ 15.2).
 */
@Controller('admin/pages')
export class AdminPagesController {
  constructor(private readonly pages: AdminPagesService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  list(@Query() query: AdminListQueryDto) {
    return this.pages.list(query.page ?? 1, query.limit ?? 20, query.status, query);
  }

  @Get(':id')
  @Roles('translator', 'editor', 'admin')
  get(@Param() params: IdParamDto) {
    return this.pages.get(params.id);
  }

  @Post()
  @Roles('editor', 'admin')
  create(@Req() req: Request, @Body() dto: CreatePageDto) {
    return this.pages.create(req.admin!, dto);
  }

  @Patch(':id')
  @Roles('editor', 'admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdatePageDto) {
    return this.pages.update(req.admin!, params.id, dto);
  }

  @Put(':id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translate(@Req() req: Request, @Param() params: TranslationParamsDto, @Body() dto: PageTranslationDto) {
    assertCanEditLocale(req.admin!, params.locale);
    return this.pages.translate(req.admin!, params.id, params.locale, dto);
  }

  @Patch(':id/status')
  @Roles('editor', 'admin')
  setStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: StatusDto) {
    return this.pages.setStatus(req.admin!, params.id, dto.status);
  }
}
