import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../../auth/roles.js';
import { IdParamDto } from '../../common/dto/params.dto.js';
import { AdminContactMessagesService } from './admin-contact-messages.service.js';
import { ContactMessagesQueryDto, UpdateContactMessageDto } from './dto/contact.dto.js';

/**
 * /admin/contact-messages (cahier § 16.2). Administrateur seul (matrice,
 * ligne « Messages de contact », notes 10, 12 et 13).
 */
@Controller('admin/contact-messages')
export class AdminContactMessagesController {
  constructor(private readonly messages: AdminContactMessagesService) {}

  @Get()
  @Roles('admin')
  list(@Query() query: ContactMessagesQueryDto) {
    return this.messages.list(query.page ?? 1, query.limit ?? 20, query.status);
  }

  @Get(':id')
  @Roles('admin')
  get(@Param() params: IdParamDto) {
    return this.messages.get(params.id);
  }

  @Patch(':id')
  @Roles('admin')
  update(@Req() req: Request, @Param() params: IdParamDto, @Body() dto: UpdateContactMessageDto) {
    return this.messages.update(req.admin!, params.id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(204)
  remove(@Req() req: Request, @Param() params: IdParamDto): Promise<void> {
    return this.messages.remove(req.admin!, params.id);
  }
}
