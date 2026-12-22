import { Body, Controller, Get, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import {
  AdminListQueryDto,
  IdParamDto,
  StatusDto,
  TranslationParamsDto,
} from '../../common/dto/params.dto.js';
import { assertCanEditLocale, assertCanSetStatus } from '../../common/editorial.js';
import { AdminExpertiseService } from './admin-expertise.service.js';
import { CreateExpertiseDto, ExpertiseTranslationDto, UpdateExpertiseDto } from './dto/admin-expertise.dto.js';

/**
 * /admin/expertise (cahier § 16.2). Rôles : matrice-permissions.md, ligne
 * « Domaines d'expertise » — lire : T E A ; créer : A (liste fermée,
 * note 3) ; modifier : E A ; traduire : T E A (texte de référence FR : E A) ;
 * publier, dépublier : E A ; archiver : A. Suppression physique non exposée.
 */
@Controller('admin/expertise')
export class AdminExpertiseController {
  constructor(private readonly expertise: AdminExpertiseService) {}

  @Get()
  @Roles('translator', 'editor', 'admin')
  list(@Query() query: AdminListQueryDto) {
    return this.expertise.list(query.page ?? 1, query.limit ?? 20, query.status, query);
  }

  @Get(':id')
  @Roles('translator', 'editor', 'admin')
  get(@Param() params: IdParamDto) {
    return this.expertise.get(params.id);
  }

  @Post()
  @Roles('admin')
  create(@Req() req: Request, @Body() dto: CreateExpertiseDto) {
    return this.expertise.create(req.admin!, dto);
  }

  @Patch(':id')
  @Roles('editor', 'admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdateExpertiseDto) {
    return this.expertise.update(req.admin!, params.id, dto);
  }

  @Put(':id/translations/:locale')
  @Roles('translator', 'editor', 'admin')
  translate(@Req() req: Request, @Param() params: TranslationParamsDto, @Body() dto: ExpertiseTranslationDto) {
    assertCanEditLocale(req.admin!, params.locale);
    return this.expertise.translate(req.admin!, params.id, params.locale, dto);
  }

  @Patch(':id/status')
  @Roles('editor', 'admin')
  setStatus(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: StatusDto) {
    assertCanSetStatus(req.admin!, dto.status);
    return this.expertise.setStatus(req.admin!, params.id, dto.status);
  }
}
