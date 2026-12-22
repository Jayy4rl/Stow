import { HttpException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { Balance } from './entities/balance.entity';
import { SystemState } from '../soroban/entities/system-state.entity';
import {
  DEFAULT_WITHDRAWAL_COOLDOWN_SECONDS,
  WithdrawalCooldownService,
} from './withdrawal-cooldown.service';

describe('WithdrawalCooldownService', () => {
  let service: WithdrawalCooldownService;
  let balanceRepo: { findOne: jest.Mock; create: jest.Mock; save: jest.Mock };
  let stateRepo: { findOne: jest.Mock; save: jest.Mock };

  beforeEach(async () => {
    balanceRepo = {
      findOne: jest.fn(),
      create: jest.fn((v) => ({ ...v })),
      save: jest.fn(async (v) => v),
    };
    stateRepo = { findOne: jest.fn().mockResolvedValue(null), save: jest.fn() };

    const module = await Test.createTestingModule({
      providers: [
        WithdrawalCooldownService,
        { provide: getRepositoryToken(Balance), useValue: balanceRepo },
        { provide: getRepositoryToken(SystemState), useValue: stateRepo },
      ],
    }).compile();
    service = module.get(WithdrawalCooldownService);
  });

  it('defaults the cooldown to 24 hours', async () => {
    expect(await service.getCooldownSeconds()).toBe(
      DEFAULT_WITHDRAWAL_COOLDOWN_SECONDS,
    );
    expect(DEFAULT_WITHDRAWAL_COOLDOWN_SECONDS).toBe(86400);
  });

  it('persists an admin-configured cooldown', async () => {
    await service.setCooldownSeconds(3600);
    expect(stateRepo.save).toHaveBeenCalledWith({
      key: 'withdrawal_cooldown_seconds',
      value: '3600',
    });
    stateRepo.findOne.mockResolvedValue({
      key: 'withdrawal_cooldown_seconds',
      value: '3600',
    });
    expect(await service.getCooldownSeconds()).toBe(3600);
  });

  it('allows the first withdrawal when there is no prior timestamp', async () => {
    balanceRepo.findOne.mockResolvedValue(null);
    await expect(
      service.assertWithdrawalAllowed('GA'),
    ).resolves.toBeUndefined();
  });

  it('rejects with 429 and time remaining during the cooldown', async () => {
    balanceRepo.findOne.mockResolvedValue({
      account: 'GA',
      last_withdrawal_at: new Date(Date.now() - 60 * 60 * 1000), // 1h ago
    });
    const error = await service.assertWithdrawalAllowed('GA').catch((e) => e);
    expect(error).toBeInstanceOf(HttpException);
    expect(error.getStatus()).toBe(429);
    const body = error.getResponse();
    expect(body.message).toBe('Withdrawal cooldown active. Try again in 23h.');
    expect(body.retry_after_seconds).toBeGreaterThan(22 * 3600);
  });

  it('allows a withdrawal once the cooldown has elapsed', async () => {
    balanceRepo.findOne.mockResolvedValue({
      account: 'GA',
      last_withdrawal_at: new Date(Date.now() - 25 * 60 * 60 * 1000),
    });
    await expect(
      service.assertWithdrawalAllowed('GA'),
    ).resolves.toBeUndefined();
  });

  it('skips the cooldown for emergency withdrawals only while emergency mode is on', async () => {
    balanceRepo.findOne.mockResolvedValue({
      account: 'GA',
      last_withdrawal_at: new Date(),
    });

    // Flag alone is not enough: emergency mode is off.
    await expect(
      service.assertWithdrawalAllowed('GA', true),
    ).rejects.toBeInstanceOf(HttpException);

    // Once an admin enables emergency mode, the flag is honored.
    stateRepo.findOne.mockResolvedValue({
      key: 'withdrawal_emergency_mode',
      value: 'true',
    });
    await expect(
      service.assertWithdrawalAllowed('GA', true),
    ).resolves.toBeUndefined();
  });

  it('records the withdrawal timestamp for an account', async () => {
    const at = new Date('2026-12-22T00:00:00Z');
    await service.recordWithdrawal('GA', at);
    expect(balanceRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ account: 'GA', last_withdrawal_at: at }),
    );
  });
});
