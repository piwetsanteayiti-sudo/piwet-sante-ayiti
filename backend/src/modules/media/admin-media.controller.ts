import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { IdParamDto } from '../../common/dto/params.dto.js';
import { MediaListQueryDto, UpdateMediaDto, UploadMediaDto } from './dto/media.dto.js';
import { MAX_UPLOAD_BYTES } from './media.config.js';
import { MediaService, type UploadedMediaFile } from './media.service.js';

/**
 * /admin/media (cahier § 16.2). Rôles : matrice-permissions.md, ligne
 * « Médias » — lire : T E A ; téléverser, modifier le texte alternatif :
 * E A ; supprimer : A (refusé si le média est relié à un contenu, 409).
 * Lecture (C2) : la liste donne le nombre d'utilisations et une miniature,
 * la fiche les contenus qui utilisent le média (aucun nouveau droit).
 * Le fichier est lu en mémoire (jamais écrit sur le disque du serveur),
 * un seul fichier, 20 Mo au plus (413 au-delà, avant toute analyse).
 */
@Controller('admin/media')
export class AdminMediaController {
  constructor(private readonly media: MediaService) {}

  @Post()
  @Roles('editor', 'admin')
  @UseInterceptors(
    FileInterceptor('file', {
      // Les navigateurs envoient le nom du fichier en UTF-8 (« équipe.png »).
      defParamCharset: 'utf8',
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 5, fieldSize: 1024, parts: 6 },
    }),
  )
  upload(@Req() req: Request, @UploadedFile() file: UploadedMediaFile | undefined, @Body() dto: UploadMediaDto) {
    return this.media.upload(req.admin!, file, dto.altText);
  }

  @Get()
  @Roles('translator', 'editor', 'admin')
  list(@Query() query: MediaListQueryDto) {
    return this.media.list(query.page ?? 1, query.limit ?? 20, query.kind);
  }

  @Get(':id')
  @Roles('translator', 'editor', 'admin')
  get(@Param() params: IdParamDto) {
    return this.media.get(params.id);
  }

  @Patch(':id')
  @Roles('editor', 'admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdateMediaDto) {
    return this.media.updateAltText(req.admin!, params.id, dto.altText);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('admin')
  remove(@Req() req: Request, @Param() params: IdParamDto) {
    return this.media.remove(req.admin!, params.id);
  }
}
