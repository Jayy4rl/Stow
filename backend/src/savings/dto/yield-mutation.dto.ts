import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class YieldDepositDto {
  @ApiProperty({
    description: 'Amount to deposit into the yield adapter (in stroops)',
    example: '10000000',
  })
  @IsString()
  @IsNotEmpty()
  amount: string;
}

export class YieldWithdrawRequestDto {
  @ApiProperty({
    description: 'Shares to withdraw from the yield adapter',
    example: '5000000',
  })
  @IsString()
  @IsNotEmpty()
  shares: string;

  @ApiPropertyOptional({
    description: 'Emergency withdrawal; skips the cooldown when emergency mode is enabled by an admin',
  })
  @IsOptional()
  @IsBoolean()
  emergency?: boolean;
}
