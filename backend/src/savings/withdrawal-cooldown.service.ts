import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Balance } from './entities/balance.entity';
import { SystemState } from '../soroban/entities/system-state.entity';

/** Default cooldown between withdrawals: 24 hours. */
export const DEFAULT_WITHDRAWAL_COOLDOWN_SECONDS = 24 * 60 * 60;

export const COOLDOWN_STATE_KEY = 'withdrawal_cooldown_seconds';
export const EMERGENCY_MODE_STATE_KEY = 'withdrawal_emergency_mode';

const formatRemaining = (seconds: number): string => {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h && `${h}h`, m && `${m}m`, (s || (!h && !m)) && `${s}s`]
    .filter(Boolean)
    .join(' ');
};

@Injectable()
export class WithdrawalCooldownService {
  constructor(
    @InjectRepository(Balance)
    private readonly balanceRepository: Repository<Balance>,
    @InjectRepository(SystemState)
    private readonly systemStateRepository: Repository<SystemState>,
  ) {}

  /** Configured cooldown in seconds; falls back to the default when unset. */
  async getCooldownSeconds(): Promise<number> {
    const row = await this.systemStateRepository.findOne({
      where: { key: COOLDOWN_STATE_KEY },
    });
    const parsed = row ? Number(row.value) : NaN;
    return Number.isInteger(parsed) && parsed >= 0
      ? parsed
      : DEFAULT_WITHDRAWAL_COOLDOWN_SECONDS;
  }

  async setCooldownSeconds(seconds: number): Promise<number> {
    await this.systemStateRepository.save({
      key: COOLDOWN_STATE_KEY,
      value: String(seconds),
    });
    return seconds;
  }

  async isEmergencyMode(): Promise<boolean> {
    const row = await this.systemStateRepository.findOne({
      where: { key: EMERGENCY_MODE_STATE_KEY },
    });
    return row?.value === 'true';
  }

  async setEmergencyMode(active: boolean): Promise<boolean> {
    await this.systemStateRepository.save({
      key: EMERGENCY_MODE_STATE_KEY,
      value: String(active),
    });
    return active;
  }

  /**
   * Rejects with HTTP 429 and the time remaining if `account` withdrew less
   * than the configured cooldown ago. An `emergency` withdrawal skips the
   * check, but only while an admin has enabled emergency mode, so a caller
   * cannot bypass the cooldown just by setting a flag.
   */
  async assertWithdrawalAllowed(
    account: string,
    emergency = false,
  ): Promise<void> {
    if (emergency && (await this.isEmergencyMode())) return;

    const balance = await this.balanceRepository.findOne({
      where: { account },
    });
    if (!balance?.last_withdrawal_at) return;

    const cooldownMs = (await this.getCooldownSeconds()) * 1000;
    const remainingMs =
      balance.last_withdrawal_at.getTime() + cooldownMs - Date.now();
    if (remainingMs <= 0) return;

    const retryAfterSeconds = Math.ceil(remainingMs / 1000);
    throw new HttpException(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: `Withdrawal cooldown active. Try again in ${formatRemaining(retryAfterSeconds)}.`,
        retry_after_seconds: retryAfterSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** Stores `at` as the account's last withdrawal time. */
  async recordWithdrawal(
    account: string,
    at: Date = new Date(),
  ): Promise<void> {
    let balance = await this.balanceRepository.findOne({ where: { account } });
    if (!balance) {
      balance = this.balanceRepository.create({ account, amount: '0' });
    }
    balance.last_withdrawal_at = at;
    await this.balanceRepository.save(balance);
  }
}
