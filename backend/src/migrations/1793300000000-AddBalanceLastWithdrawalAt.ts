import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddBalanceLastWithdrawalAt1793300000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      'balances',
      new TableColumn({
        name: 'last_withdrawal_at',
        type: 'timestamptz',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('balances', 'last_withdrawal_at');
  }
}
