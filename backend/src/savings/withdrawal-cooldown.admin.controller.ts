import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { WithdrawalCooldownService } from './withdrawal-cooldown.service';
import {
  UpdateWithdrawalCooldownDto,
  WithdrawalCooldownResponseDto,
} from './dto/withdrawal-cooldown.dto';

@ApiTags('Admin - Withdrawal cooldown')
@Controller('admin/withdrawal-cooldown')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.Admin)
@ApiBearerAuth()
export class WithdrawalCooldownAdminController {
  constructor(private readonly cooldownService: WithdrawalCooldownService) {}

  @Get()
  @ApiOperation({ summary: 'Get the withdrawal cooldown settings' })
  async get(): Promise<WithdrawalCooldownResponseDto> {
    return {
      cooldown_seconds: await this.cooldownService.getCooldownSeconds(),
      emergency_mode: await this.cooldownService.isEmergencyMode(),
    };
  }

  @Put()
  @ApiOperation({ summary: 'Update the withdrawal cooldown settings' })
  async update(
    @Body() dto: UpdateWithdrawalCooldownDto,
  ): Promise<WithdrawalCooldownResponseDto> {
    if (dto.cooldown_seconds !== undefined) {
      await this.cooldownService.setCooldownSeconds(dto.cooldown_seconds);
    }
    if (dto.emergency_mode !== undefined) {
      await this.cooldownService.setEmergencyMode(dto.emergency_mode);
    }
    return this.get();
  }
}
