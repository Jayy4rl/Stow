import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

/** Upper bound on the cooldown: 30 days. */
const MAX_COOLDOWN_SECONDS = 30 * 24 * 60 * 60;

export class UpdateWithdrawalCooldownDto {
  @ApiPropertyOptional({
    description: 'Cooldown between withdrawals, in seconds',
    example: 86400,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_COOLDOWN_SECONDS)
  cooldown_seconds?: number;

  @ApiPropertyOptional({
    description: 'When true, emergency withdrawals bypass the cooldown',
  })
  @IsOptional()
  @IsBoolean()
  emergency_mode?: boolean;
}

export class WithdrawalCooldownResponseDto {
  cooldown_seconds: number;
  emergency_mode: boolean;
}
