import { Controller, Get, Request, UseGuards, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { StatsService } from './stats.service';

@ApiTags('stats')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'))
@Controller('stats')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('overview')
  getOverview(@Request() req: any) {
    if (req.user.role?.toLowerCase() === 'patient') {
      throw new ForbiddenException('Nincs jogosultságod a statisztikák megtekintéséhez!');
    }
    return this.statsService.getOverview({
      id: req.user.userId,
      role: req.user.role,
      assignedDoctorIds: req.user.assignedDoctorIds,
    });
  }
}
