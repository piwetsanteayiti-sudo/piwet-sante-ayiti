import { Body, Controller, Get, Param, Patch, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { AdminSettingsService } from './admin-settings.service.js';
import { SocialNetworkParamDto, UpdateSettingsDto, UpdateSocialLinkDto } from './dto/admin-settings.dto.js';

/**
 * /admin/settings (cahier § 16.2). Rôles : matrice-permissions.md, ligne
 * « Paramètres » — Administrateur seulement, y compris les paramètres
 * traduits (note 15). Les réseaux sont fixés par la migration : pas de
 * création ni de suppression, seulement l'URL, l'ordre et la visibilité.
 */
@Controller('admin/settings')
@Roles('admin')
export class AdminSettingsController {
  constructor(private readonly settings: AdminSettingsService) {}

  @Get()
  @Roles('admin')
  get() {
    return this.settings.get();
  }

  @Patch()
  @Roles('admin')
  update(@Req() req: Request, @Body() dto: UpdateSettingsDto) {
    return this.settings.update(req.admin!, dto);
  }

  @Patch('social-links/:network')
  @Roles('admin')
  updateSocialLink(@Req() req: Request, @Param() params: SocialNetworkParamDto, @Body() dto: UpdateSocialLinkDto) {
    return this.settings.updateSocialLink(req.admin!, params.network, dto);
  }
}
