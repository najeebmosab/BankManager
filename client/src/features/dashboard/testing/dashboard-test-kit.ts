/**
 * Synthetic answers of API-40 to 46 for the overview and report tests. All data is
 * synthetic; amounts are integer agorot.
 */
import { addBusinessDays } from '@/lib/dates';

export const TODAY = '2026-12-05';
export const AS_OF = '2026-12-05T12:30:00.000Z';

const activity = (count: number, amountMinor: number) => ({ count, amountMinor });

export function summaryDto(overrides: Record<string, unknown> = {}) {
  return {
    asOf: AS_OF,
    totalBalanceMinor: 80_635_558,
    customers: { total: 26, byStatus: { active: 23, suspended: 2, inactive: 1 } },
    activeAccounts: 32,
    today: {
      date: TODAY,
      deposits: activity(3, 769_150),
      withdrawals: activity(2, 691_142),
      transfers: activity(4, 1_250_000),
    },
    ...overrides,
  };
}

/** `days` entries ending today; `amount(index)` gives each day's deposit in agorot. */
export function activityDto(days: number, amount: (index: number) => number = (i) => i * 1_000) {
  return Array.from({ length: days }, (_, index) => {
    const deposit = amount(index);
    return {
      date: addBusinessDays(TODAY, index - days + 1),
      deposits: activity(deposit > 0 ? 1 : 0, deposit),
      withdrawals: activity(index % 2, (index % 2) * 2_500),
      transfers: activity(index % 3 === 0 ? 1 : 0, index % 3 === 0 ? 7_700 : 0),
    };
  });
}

export const emptyActivityDto = (days: number) =>
  activityDto(days, () => 0).map((day) => ({
    ...day,
    withdrawals: activity(0, 0),
    transfers: activity(0, 0),
  }));

export const outOfRange = (requestId = 'req-range-1') =>
  new Response(
    JSON.stringify({
      success: false,
      error: {
        code: 'AGGREGATE_OUT_OF_RANGE',
        message: 'A total is outside the supported range.',
        requestId,
      },
    }),
    { status: 422 },
  );

/** Every date from `from` to `to`, both included. */
function datesOf(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let date = from; date <= to; date = addBusinessDays(date, 1)) dates.push(date);
  return dates;
}

export function financialReportDto(
  from: string,
  to: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    period: { from, to },
    deposits: activity(44, 17_519_300),
    withdrawals: activity(28, 13_383_767),
    netExternalFlowMinor: 4_135_533,
    transfers: activity(23, 8_573_550),
    daily: datesOf(from, to).map((date, index) => ({
      date,
      deposits: activity(1, (index + 1) * 10_000),
      withdrawals: activity(1, (index + 1) * 1_000),
      transfers: activity(1, (index + 1) * 500),
    })),
    currentTotalBalanceMinor: 80_635_558,
    asOf: AS_OF,
    ...overrides,
  };
}

export function customerReportDto(
  from: string,
  to: string,
  overrides: Record<string, unknown> = {},
) {
  const daily = datesOf(from, to).map((date, index) => ({ date, count: index % 3 === 0 ? 1 : 0 }));
  return {
    period: { from, to },
    currentByStatus: { active: 23, suspended: 2, inactive: 1 },
    newCustomers: { total: daily.reduce((sum, day) => sum + day.count, 0), daily },
    asOf: AS_OF,
    ...overrides,
  };
}

export function accountReportDto(
  from: string,
  to: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    period: { from, to },
    currentByTypeAndStatus: {
      current: { active: 23, frozen: 2, closed: 1 },
      savings: { active: 9, frozen: 0, closed: 0 },
    },
    currentBalanceByTypeMinor: { current: 60_968_716, savings: 19_666_842 },
    opened: 13,
    closed: 1,
    asOf: AS_OF,
    ...overrides,
  };
}

/** One employee's row of API-46: the minimal reference only. */
export function employeeActivityDto(n: number) {
  return {
    employee: {
      id: (0x900 + n).toString(16).padStart(24, '0'),
      employeeNumber: `EMP-${String(n).padStart(6, '0')}`,
      firstName: `First${String(n)}`,
      lastName: `Sample${String(n)}`,
    },
    deposits: activity(n, n * 100_050),
    withdrawals: activity(1, 2_500),
    transfers: activity(0, 0),
  };
}
