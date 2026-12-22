import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import type { AdminCatalogItem } from '../../common/catalog.js';
import {
  AdminListQueryDto,
  IdParamDto,
  StatusDto,
  TranslationParamsDto,
} from '../../common/dto/params.dto.js';
import { assertCanEditLocale } from '../../common/editorial.js';
import { AdminPartnershipsService } from './admin-partnerships.service.js';
import {
  CreatePartnershipAxisDto,
  CreatePartnershipTypeDto,
  PartnershipAxisTranslationDto,
  PartnershipTypeTranslationDto,
  UpdatePartnershipAxisDto,
  UpdatePartnershipTypeDto,
} from './dto/admin-partnerships.dto.js';

/*
 * Rôles : matrice-permissions.md, ligne « Partenariats (types, axes) » —
 * lire : T E A ; créer, modifier : E A ; traduire : T E A (texte de
 * référence FR : E A, note 5 bis) ; publier, dépublier, archiver : E A
 * (note 1) ; supprimer : A, seulement un élément jamais publié (note 2).
 */

/** /admin/partnerships/types (cahier § 16.2). */
@Controller('admin/partnerships/types')
export class AdminPartnershipTypesController {
  constructor(private readonly partnerships: AdminPartnershipsService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  list(@Query() query: AdminListQueryDto) {
    return this.partnerships.types.list(query.page ?? 1, query.limit ?? 20, query.status);
  }

  @Get(':id')
  @Roles('translator', 'editor', 'admin')
  get(@Param() params: IdParamDto): Promise<AdminCatalogItem> {
    return this.partnerships.types.get(params.id);
  }

  @Post()
  @Roles('editor', 'admin')
  create(@Req() req: Request, @Body() dto: CreatePartnershipTypeDto): Promise<AdminCatalogItem> {
    return this.partnerships.types.create(req.admin!, dto);
  }

  @Patch(':id')
  @Roles('editor', 'admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdatePartnershipTypeDto): Promise<AdminCatalogItem> {
    return this.partnerships.types.update(req.admin!, params.id, dto);
  }

  @Put(':id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translate(
    @Req() req: Request,
    @Param() params: TranslationParamsDto,
    @Body() dto: PartnershipTypeTranslationDto,
  ): Promise<AdminCatalogItem> {
    assertCanEditLocale(req.admin!, params.locale);
    return this.partnerships.types.translate(req.admin!, params.id, params.locale, {
      label: dto.name,
      description: dto.description,
    });
  }

  @Patch(':id/status')
  @Roles('editor', 'admin')
  setStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: StatusDto): Promise<AdminCatalogItem> {
    return this.partnerships.types.setStatus(req.admin!, params.id, dto.status);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Req() req: Request, @Param() params: IdParamDto): Promise<void> {
    return this.partnerships.types.remove(req.admin!, params.id);
  }
}

/** /admin/partnerships/axes (cahier § 16.2). */
@Controller('admin/partnerships/axes')
export class AdminPartnershipAxesController {
  constructor(private readonly partnerships: AdminPartnershipsService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  list(@Query() query: AdminListQueryDto) {
    return this.partnerships.axes.list(query.page ?? 1, query.limit ?? 20, query.status);
  }

  @Get(':id')
  @Roles('translator', 'editor', 'admin')
  get(@Param() params: IdParamDto): Promise<AdminCatalogItem> {
    return this.partnerships.axes.get(params.id);
  }

  @Post()
  @Roles('editor', 'admin')
  create(@Req() req: Request, @Body() dto: CreatePartnershipAxisDto): Promise<AdminCatalogItem> {
    return this.partnerships.axes.create(req.admin!, dto);
  }

  @Patch(':id')
  @Roles('editor', 'admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdatePartnershipAxisDto): Promise<AdminCatalogItem> {
    return this.partnerships.axes.update(req.admin!, params.id, dto);
  }

  @Put(':id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translate(
    @Req() req: Request,
    @Param() params: TranslationParamsDto,
    @Body() dto: PartnershipAxisTranslationDto,
  ): Promise<AdminCatalogItem> {
    assertCanEditLocale(req.admin!, params.locale);
    return this.partnerships.axes.translate(req.admin!, params.id, params.locale, {
      label: dto.title,
      description: dto.description,
    });
  }

  @Patch(':id/status')
  @Roles('editor', 'admin')
  setStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: StatusDto): Promise<AdminCatalogItem> {
    return this.partnerships.axes.setStatus(req.admin!, params.id, dto.status);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Req() req: Request, @Param() params: IdParamDto): Promise<void> {
    return this.partnerships.axes.remove(req.admin!, params.id);
  }
}
