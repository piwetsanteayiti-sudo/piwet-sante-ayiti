import { Controller, Delete, Get, Header, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { IdParamDto } from '../../common/dto/params.dto.js';
import { AdminNewsletterService, type SubscriberPage, type SubscriberSummary } from './admin-newsletter.service.js';
import { NewsletterAdminQueryDto } from './dto/newsletter.dto.js';

/**
 * /admin/newsletter (cahier § 11.1, § 16.2 ; M8). Administrateur seul
 * (matrice, ligne « Infolettre » ; politique-securite.md). Fonctionne même
 * infolettre désactivée : les inscriptions existantes restent gérables.
 */
@Controller('admin/newsletter')
export class AdminNewsletterController {
  constructor(private readonly newsletter: AdminNewsletterService) {}

  @Get()
  @Roles('admin')
  list(@Query() query: NewsletterAdminQueryDto): Promise<SubscriberPage> {
    return this.newsletter.list(query.page ?? 1, query.limit ?? 20, query.status, query.q);
  }

  /** Export CSV des abonnés confirmés ; jamais gardé en cache. */
  @Get('export')
  @Roles('admin')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="infolettre-abonnes-confirmes.csv"')
  @Header('Cache-Control', 'no-store')
  export(@Req() req: Request): Promise<string> {
    return this.newsletter.exportConfirmed(req.admin!);
  }

  @Post(':id/unsubscribe')
  @Roles('admin')
  @HttpCode(200)
  unsubscribe(@Req() req: Request, @Param() params: IdParamDto): Promise<SubscriberSummary> {
    return this.newsletter.unsubscribe(req.admin!, params.id);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Req() req: Request, @Param() params: IdParamDto): Promise<void> {
    return this.newsletter.remove(req.admin!, params.id);
  }
}
