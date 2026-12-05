/**
 * Stage 09 unit tests: the query schemas of API-41 to 46 (OI-15, 10 §1.2) and the
 * calendar-date helpers behind every zero-filled series (BR-RPT-03, D9-03, D9-07),
 * including the Israel daylight-saving changes of 2026 (27 March, 25 October).
 */
import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  businessDate,
  businessDayEnd,
  businessDayStart,
  calendarDates,
  calendarDaysInclusive,
} from '../../shared/business-date.js';
import {
  activityQuerySchema,
  recentTransactionsQuerySchema,
} from '../dashboard/dashboard.schemas.js';
import { employeeActivityPipeline, periodRange } from './report.queries.js';
import { employeeReportQuerySchema, reportPeriodQuerySchema } from './report.schemas.js';

const fieldsOf = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  (result.error?.issues ?? []).map((issue) => issue.path.map(String).join('.'));

describe('calendar dates across daylight-saving changes', () => {
  it('adds and subtracts calendar dates without skipping or repeating one', () => {
    expect(addCalendarDays('2026-03-26', 1)).toBe('2026-03-27');
    expect(addCalendarDays('2026-03-27', 1)).toBe('2026-03-28');
    expect(addCalendarDays('2026-10-25', 1)).toBe('2026-10-26');
    expect(addCalendarDays('2026-10-25', -1)).toBe('2026-10-24');
    expect(addCalendarDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addCalendarDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addCalendarDays('2026-12-05', -29)).toBe('2026-11-06');
  });

  it('lists every date of a range crossing both changes exactly once', () => {
    const dates = calendarDates('2026-03-20', '2026-10-31');
    expect(dates).toHaveLength(226);
    expect(new Set(dates).size).toBe(226);
    expect(dates[0]).toBe('2026-03-20');
    expect(dates.at(-1)).toBe('2026-10-31');
    expect(dates).toContain('2026-03-27');
    expect(dates).toContain('2026-10-25');
    for (let index = 1; index < dates.length; index += 1) {
      expect(addCalendarDays(dates[index - 1] ?? '', 1)).toBe(dates[index]);
    }
    expect(calendarDates('2026-03-27', '2026-03-27')).toStrictEqual(['2026-03-27']);
    expect(calendarDaysInclusive('2026-03-27', '2026-03-27')).toBe(1);
    expect(calendarDaysInclusive('2026-01-01', '2026-12-31')).toBe(365);
    expect(calendarDaysInclusive('2028-01-01', '2028-12-31')).toBe(366);
  });

  it('converts a period to the half-open UTC interval of its business days', () => {
    // Winter (UTC+2) before the spring change; summer (UTC+3) after it.
    expect(periodRange({ from: '2026-03-27', to: '2026-03-27' })).toStrictEqual({
      $gte: new Date('2026-03-26T22:00:00.000Z'),
      $lt: new Date('2026-03-27T21:00:00.000Z'),
    });
    // The fall-back day has 25 hours.
    expect(periodRange({ from: '2026-10-25', to: '2026-10-25' })).toStrictEqual({
      $gte: new Date('2026-10-24T21:00:00.000Z'),
      $lt: new Date('2026-10-25T22:00:00.000Z'),
    });
    expect(businessDayStart('2026-03-28').toISOString()).toBe('2026-03-27T21:00:00.000Z');
    expect(businessDayEnd('2026-10-24').toISOString()).toBe('2026-10-24T21:00:00.000Z');
    expect(businessDate(new Date('2026-03-27T21:59:59.999Z'))).toBe('2026-03-28');
    expect(businessDate(new Date('2026-03-27T20:59:59.999Z'))).toBe('2026-03-27');
  });
});

describe('API-43 to 46 period (OI-15)', () => {
  it('accepts a valid period, a single date, and exactly 366 dates', () => {
    expect(reportPeriodQuerySchema.parse({ from: '2026-01-01', to: '2026-01-31' })).toStrictEqual({
      from: '2026-01-01',
      to: '2026-01-31',
    });
    expect(
      reportPeriodQuerySchema.safeParse({ from: '2026-03-27', to: '2026-03-27' }).success,
    ).toBe(true);
    // 2026-01-01 to 2027-01-01 is 366 dates; 2028 is a leap year of 366 dates.
    expect(
      reportPeriodQuerySchema.safeParse({ from: '2026-01-01', to: '2027-01-01' }).success,
    ).toBe(true);
    expect(
      reportPeriodQuerySchema.safeParse({ from: '2028-01-01', to: '2028-12-31' }).success,
    ).toBe(true);
  });

  it('refuses 367 dates on `to`, and an inverted period on `from`', () => {
    expect(
      fieldsOf(reportPeriodQuerySchema.safeParse({ from: '2026-01-01', to: '2027-01-02' })),
    ).toStrictEqual(['to']);
    expect(
      fieldsOf(reportPeriodQuerySchema.safeParse({ from: '2026-02-02', to: '2026-02-01' })),
    ).toStrictEqual(['from']);
  });

  it.each<[string, Record<string, unknown>, string[]]>([
    ['a missing from', { to: '2026-01-01' }, ['from']],
    ['a missing to', { from: '2026-01-01' }, ['to']],
    ['nothing', {}, ['from', 'to']],
    ['an impossible date', { from: '2026-02-30', to: '2026-03-01' }, ['from']],
    ['the 13th month', { from: '2026-01-01', to: '2026-13-01' }, ['to']],
    ['another format', { from: '01/01/2026', to: '2026-01-02' }, ['from']],
    ['a time', { from: '2026-01-01T00:00:00Z', to: '2026-01-02' }, ['from']],
    ['a repeated parameter', { from: ['2026-01-01', '2026-01-02'], to: '2026-01-02' }, ['from']],
    ['an operator object', { from: { $gte: '2026-01-01' }, to: '2026-01-02' }, ['from']],
    ['an unknown parameter', { from: '2026-01-01', to: '2026-01-02', days: '7' }, ['']],
  ])('refuses %s', (_label, input, fields) => {
    expect(fieldsOf(reportPeriodQuerySchema.safeParse(input))).toStrictEqual(fields);
  });

  it('pages the employee report by lastName ascending by default (API-46)', () => {
    const period = { from: '2026-01-01', to: '2026-01-31' };
    expect(employeeReportQuerySchema.parse(period)).toStrictEqual({
      ...period,
      page: 1,
      pageSize: 20,
    });
    expect(
      employeeReportQuerySchema.parse({
        ...period,
        page: '2',
        pageSize: '100',
        sort: 'employeeNumber',
        order: 'desc',
      }),
    ).toStrictEqual({ ...period, page: 2, pageSize: 100, sort: 'employeeNumber', order: 'desc' });
    for (const bad of [
      { pageSize: '101' },
      { pageSize: '0' },
      { page: '0' },
      { sort: 'email' },
      { sort: 'firstName' },
      { order: 'up' },
      { search: 'x' },
      { to: '2027-01-02' },
    ]) {
      expect(
        employeeReportQuerySchema.safeParse({ ...period, ...bad }).success,
        JSON.stringify(bad),
      ).toBe(false);
    }
  });

  it('sorts the employee report totally, with _id breaking ties in the same direction', () => {
    const sortOf = (sort: 'lastName' | 'employeeNumber', order: 'asc' | 'desc') =>
      employeeActivityPipeline(
        { from: '2026-01-01', to: '2026-01-01' },
        { sort, order, page: 3, pageSize: 10 },
      ).find((stage) => '$sort' in stage);
    expect(sortOf('lastName', 'asc')).toStrictEqual({
      $sort: { 'employee.lastName': 1, 'employee.firstName': 1, _id: 1 },
    });
    expect(sortOf('employeeNumber', 'desc')).toStrictEqual({
      $sort: { 'employee.employeeNumber': -1, _id: -1 },
    });
  });
});

describe('API-41 and 42 parameters', () => {
  it('accepts 7, 30, or 90 days, 30 by default', () => {
    expect(activityQuerySchema.parse({})).toStrictEqual({ days: 30 });
    expect(activityQuerySchema.parse({ days: '7' })).toStrictEqual({ days: 7 });
    expect(activityQuerySchema.parse({ days: '90' })).toStrictEqual({ days: 90 });
    for (const days of ['1', '14', '31', '365', '07', '7.0', '', 'all']) {
      expect(activityQuerySchema.safeParse({ days }).success, days).toBe(false);
    }
    expect(activityQuerySchema.safeParse({ days: ['7', '30'] }).success).toBe(false);
    expect(activityQuerySchema.safeParse({ range: '7' }).success).toBe(false);
  });

  it('accepts a limit of 1 to 20, 10 by default', () => {
    expect(recentTransactionsQuerySchema.parse({})).toStrictEqual({ limit: 10 });
    expect(recentTransactionsQuerySchema.parse({ limit: '1' })).toStrictEqual({ limit: 1 });
    expect(recentTransactionsQuerySchema.parse({ limit: '20' })).toStrictEqual({ limit: 20 });
    for (const limit of ['0', '21', '100', '-1', '1.5', '01', '', 'x']) {
      expect(recentTransactionsQuerySchema.safeParse({ limit }).success, limit).toBe(false);
    }
    expect(recentTransactionsQuerySchema.safeParse({ page: '1' }).success).toBe(false);
  });
});
