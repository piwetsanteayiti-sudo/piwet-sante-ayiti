import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/roles.js';

/**
 * GET /health : disponibilité de l'API (cahier § 18.4), pour la surveillance.
 * Public par décision du 21/12/2026 (CLAUDE.md règle 1). Réponse minimale :
 * aucune version, aucune information sur la base ni sur l'environnement.
 */
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
