import { describe, expect, it } from 'vitest';
import { accountAnswerSchema, isAccount } from './account-model';
import { accountAcknowledgementDto, accountDto } from './testing/account-test-kit';

describe('account answers (D7-04, R7-F9)', () => {
  it('reads a full Account as an Account', () => {
    const answer = accountAnswerSchema.parse(accountDto(1));
    expect(isAccount(answer)).toBe(true);
  });

  it('reads an acknowledgement as an acknowledgement', () => {
    const answer = accountAnswerSchema.parse(accountAcknowledgementDto(1));
    expect(isAccount(answer)).toBe(false);
  });

  it('refuses a malformed full Account instead of reading it as an acknowledgement', () => {
    expect(accountAnswerSchema.safeParse(accountDto(1, { balanceMinor: -1 })).success).toBe(false);
    expect(accountAnswerSchema.safeParse(accountDto(1, { balanceMinor: 1.5 })).success).toBe(false);
  });
});
