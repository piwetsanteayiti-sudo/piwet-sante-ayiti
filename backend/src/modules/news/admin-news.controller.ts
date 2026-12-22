import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { AdminListQueryDto, IdParamDto, TranslationParamsDto } from '../../common/dto/params.dto.js';
import { assertCanEditLocale } from '../../common/editorial.js';
import { AdminNewsService, type AdminNews } from './admin-news.service.js';
import { CreateNewsDto, NewsStatusDto, NewsTranslationDto, UpdateNewsDto } from './dto/news.dto.js';

/**
 * /admin/news (cahier § 16.2). Rôles : matrice-permissions.md, ligne
 * « Actualités » — lire : T E A ; créer, modifier : E A ; traduire : T E A
 * (texte de référence FR : E A) ; publier, programmer, dépublier : A (note 4,
 * contrôlé par le service selon le statut courant) ; archiver : E A ;
 * supprimer : A, actualité jamais publiée (note 2).
 */
@Controller('admin/news')
export class AdminNewsController {
  constructor(private readonly news: AdminNewsService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  list(@Query() query: AdminListQueryDto): Promise<{ data: AdminNews[] }> {
    return this.news.list(query.page ?? 1, query.limit ?? 20, query.status);
  }

  @Get(':id')
  @Roles('translator', 'editor', 'admin')
  get(@Param() params: IdParamDto): Promise<AdminNews> {
    return this.news.get(params.id);
  }

  @Post()
  @Roles('editor', 'admin')
  create(@Req() req: Request, @Body() dto: CreateNewsDto): Promise<AdminNews> {
    return this.news.create(req.admin!, dto);
  }

  @Patch(':id')
  @Roles('editor', 'admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdateNewsDto): Promise<AdminNews> {
    return this.news.update(req.admin!, params.id, dto);
  }

  @Put(':id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translate(@Req() req: Request, @Param() params: TranslationParamsDto, @Body() dto: NewsTranslationDto): Promise<AdminNews> {
    assertCanEditLocale(req.admin!, params.locale);
    return this.news.translate(req.admin!, params.id, params.locale, dto);
  }

  @Patch(':id/status')
  @Roles('editor', 'admin')
  setStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: NewsStatusDto): Promise<AdminNews> {
    return this.news.setStatus(req.admin!, params.id, dto.status, dto.publishedAt);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Req() req: Request, @Param() params: IdParamDto): Promise<void> {
    return this.news.remove(req.admin!, params.id);
  }
}
