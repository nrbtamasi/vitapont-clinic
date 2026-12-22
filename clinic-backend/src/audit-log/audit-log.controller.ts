import { Controller, ForbiddenException, Get, ParseIntPipe, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuditLogService } from './audit-log.service';

@ApiTags('audit-logs')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('audit-logs')
export class AuditLogController {
  constructor(private readonly auditLogService: AuditLogService) {}

  // A műveleti naplót csak az adminisztrátor láthatja
  @Get()
  findRecent(
    @Request() req: any,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('entityType') entityType?: string,
    @Query('entityId', new ParseIntPipe({ optional: true })) entityId?: number,
  ) {
    if (req.user.role?.toLowerCase() !== 'admin') {
      throw new ForbiddenException('A műveleti naplót csak adminisztrátor tekintheti meg!');
    }
    return this.auditLogService.findRecent(limit ?? 100, { entityType, entityId });
  }
}
