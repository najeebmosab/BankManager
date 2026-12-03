/** Stage 06 unit tests: request schemas, transitions, list filter and sort, DTO forms. */
import { describe, expect, it } from 'vitest';
import { businessDayEnd, businessDayStart } from '../../shared/business-date.js';
import { Types } from '../../shared/odm.js';
import {
  customerSchema,
  toCustomerAcknowledgement,
  toCustomerDetail,
  toCustomerListItem,
} from './customer.dto.js';
import {
  createCustomerBodySchema,
  customerListQuerySchema,
  customerStatusBodySchema,
  updateCustomerBodySchema,
} from './customer.schemas.js';
import { nextUpdatedAt } from './customer.coordination.js';
import { customerListFilter, customerListSort, isAllowedTransition } from './customer.service.js';

const VALID = {
  firstName: 'Synthetic',
  lastName: 'Customer',
  nationalId: '100000001',
  email: 'Customer@Example.TEST',
  phone: '+972500000000',
  dateOfBirth: '1990-05-17',
  address: '1 Example Street',
};

const query = (value: Record<string, string>) => customerListQuerySchema.parse(value);

/** The version an API-12 request names (P6-03). */
const VERSION = { expectedUpdatedAt: '2026-01-15T10:00:00.000Z' };

describe('API-11 and 12 request bodies (OI-10)', () => {
  it('accepts a complete customer and normalizes the email', () => {
    expect(createCustomerBodySchema.parse(VALID)).toStrictEqual({
      ...VALID,
      email: 'customer@example.test',
    });
  });

  it.each(['customerNumber', 'status', 'createdBy', 'activityVersion', '_id', 'createdAt'])(
    'refuses the field %s (mass assignment)',
    (field) => {
      expect(createCustomerBodySchema.safeParse({ ...VALID, [field]: 'x' }).success).toBe(false);
      expect(updateCustomerBodySchema.safeParse({ ...VERSION, [field]: 'x' }).success).toBe(false);
    },
  );

  it.each([
    ['nationalId', '12345678'],
    ['nationalId', '1234567890'],
    ['nationalId', '12345678a'],
    ['nationalId', 123456789],
    ['nationalId', { $gt: '' }],
    ['firstName', ''],
    ['firstName', 'a'.repeat(51)],
    ['lastName', '   '],
    ['email', 'not-an-email'],
    ['email', `${'a'.repeat(250)}@example.test`],
    ['phone', '12345'],
    ['phone', '+1234567890123456'],
    ['dateOfBirth', '1990-02-30'],
    ['dateOfBirth', '17/05/1990'],
    ['dateOfBirth', '2999-01-01'],
    ['dateOfBirth', '1800-01-01'],
    ['address', ''],
    ['address', 'a'.repeat(201)],
    ['address', 'line one\nline two'],
  ])('refuses %s %j', (field, value) => {
    expect(createCustomerBodySchema.safeParse({ ...VALID, [field]: value }).success).toBe(false);
  });

  it('accepts the length limits exactly', () => {
    const limits = {
      ...VALID,
      firstName: 'a'.repeat(50),
      lastName: 'b'.repeat(50),
      address: 'c'.repeat(200),
    };
    expect(createCustomerBodySchema.safeParse(limits).success).toBe(true);
  });

  it('needs at least one field to edit, and accepts any single one', () => {
    expect(updateCustomerBodySchema.safeParse({}).success).toBe(false);
    expect(updateCustomerBodySchema.safeParse(VERSION).success).toBe(false);
    for (const [field, value] of Object.entries(VALID)) {
      expect(
        updateCustomerBodySchema.safeParse({ ...VERSION, [field]: value }).success,
        field,
      ).toBe(true);
    }
  });

  it('takes the three statuses only', () => {
    for (const status of ['active', 'suspended', 'inactive']) {
      expect(customerStatusBodySchema.safeParse({ status }).success).toBe(true);
    }
    expect(customerStatusBodySchema.safeParse({ status: 'deleted' }).success).toBe(false);
    expect(customerStatusBodySchema.safeParse({ status: 'active', note: 'x' }).success).toBe(false);
  });
});

describe('BR-CUS-04 transitions', () => {
  it.each([
    ['active', 'suspended', true],
    ['suspended', 'active', true],
    ['active', 'inactive', true],
    ['inactive', 'active', true],
    ['suspended', 'inactive', false],
    ['inactive', 'suspended', false],
    ['active', 'active', false],
    ['suspended', 'suspended', false],
    ['inactive', 'inactive', false],
  ] as const)('%s to %s allowed: %s', (from, to, allowed) => {
    expect(isAllowedTransition(from, to)).toBe(allowed);
  });
});

describe('API-09 query, filter, and sort', () => {
  it('applies the list defaults and refuses unknown or repeated parameters', () => {
    expect(query({})).toMatchObject({ page: 1, pageSize: 20 });
    expect(customerListQuerySchema.safeParse({ role: 'x' }).success).toBe(false);
    expect(customerListQuerySchema.safeParse({ status: ['active', 'inactive'] }).success).toBe(
      false,
    );
    expect(customerListQuerySchema.safeParse({ search: { $ne: '' } }).success).toBe(false);
    expect(customerListQuerySchema.safeParse({ search: 'a'.repeat(101) }).success).toBe(false);
    expect(customerListQuerySchema.safeParse({ sort: 'nationalId' }).success).toBe(false);
  });

  it('refuses invalid business dates and a range that ends before it starts', () => {
    expect(customerListQuerySchema.safeParse({ from: '2026-02-30' }).success).toBe(false);
    expect(
      customerListQuerySchema.safeParse({ from: '2026-03-02', to: '2026-03-01' }).success,
    ).toBe(false);
    expect(
      customerListQuerySchema.safeParse({ from: '2026-03-01', to: '2026-03-01' }).success,
    ).toBe(true);
  });

  it('searches escaped prefixes, and the national ID only as a whole nine-digit term', () => {
    const partial = JSON.stringify(customerListFilter(query({ search: '1000' })));
    expect(partial).not.toContain('nationalId');
    expect(partial).toContain('"^1000"');

    const whole = customerListFilter(query({ search: ' 100000001 ' }));
    expect(JSON.stringify(whole)).toContain('{"nationalId":"100000001"}');

    const special = JSON.stringify(customerListFilter(query({ search: 'a.*(b)' })));
    expect(special).toContain(String.raw`"^a\\.\\*\\(b\\)"`);
    expect(special).not.toContain('"^a.*(b)"');
  });

  it('matches single-case fields in their stored case, and names without case', () => {
    const filter = JSON.stringify(customerListFilter(query({ search: 'cus-Ab' })));
    expect(filter).toContain(String.raw`"customerNumber":{"$regex":"^CUS\\-AB"}`);
    expect(filter).toContain(String.raw`"email":{"$regex":"^cus\\-ab"}`);
    expect(filter).toContain(String.raw`"phone":{"$regex":"^cus\\-Ab"}`);
    expect(filter).toContain(String.raw`"firstName":{"$regex":"^cus\\-Ab","$options":"i"}`);
  });

  it('matches every field without case when the term is not ASCII (G1-F8)', () => {
    const filter = JSON.stringify(customerListFilter(query({ search: 'ß' })));
    expect(filter).toContain('"customerNumber":{"$regex":"^ß","$options":"i"}');
    expect(filter).toContain('"email":{"$regex":"^ß","$options":"i"}');
  });

  it.each(['\u0000', 'a\u0000b', 'tab\tbed', 'line\nbreak', '\u007F'])(
    'refuses the control character in search %j (G1-F3)',
    (search) => {
      expect(customerListQuerySchema.safeParse({ search }).success).toBe(false);
    },
  );

  it('filters created dates by Asia/Jerusalem business days', () => {
    const filter = customerListFilter(query({ from: '2026-01-15', to: '2026-07-15' }));
    const range = filter['createdAt'] as { $gte: Date; $lt: Date };
    expect(Object.keys(range)).toStrictEqual(['$gte', '$lt']);
    expect(range.$gte.toISOString()).toBe('2026-01-14T22:00:00.000Z');
    expect(range.$lt.toISOString()).toBe('2026-07-15T21:00:00.000Z');
  });

  it('ends every sort with _id, except on the unique customer number (P6-02)', () => {
    expect(customerListSort(query({}))).toStrictEqual({ createdAt: -1, _id: -1 });
    expect(customerListSort(query({ sort: 'lastName' }))).toStrictEqual({
      lastName: 1,
      firstName: 1,
      _id: 1,
    });
    expect(customerListSort(query({ sort: 'customerNumber', order: 'desc' }))).toStrictEqual({
      customerNumber: -1,
    });
    expect(customerListSort(query({ sort: 'customerNumber' }))).toStrictEqual({
      customerNumber: 1,
    });
  });
});

describe('business days (Asia/Jerusalem)', () => {
  it.each([
    ['2026-01-15', '2026-01-14T22:00:00.000Z'],
    ['2026-07-15', '2026-07-14T21:00:00.000Z'],
    // Clock changes of 2026: forward on 27 March, back on 25 October, both at night.
    ['2026-03-27', '2026-03-26T22:00:00.000Z'],
    ['2026-03-28', '2026-03-27T21:00:00.000Z'],
    ['2026-10-25', '2026-10-24T21:00:00.000Z'],
    ['2026-10-26', '2026-10-25T22:00:00.000Z'],
  ])('%s starts at %s', (date, instant) => {
    expect(businessDayStart(date).toISOString()).toBe(instant);
  });

  it('handles the local mean time of early dates and the last date (G1-F4)', () => {
    // Jerusalem Mean Time, +02:20:40, before 1918.
    expect(businessDayStart('1900-01-01').toISOString()).toBe('1899-12-31T21:39:20.000Z');
    expect(businessDayEnd('9999-12-31').getTime()).toBeGreaterThan(
      businessDayStart('9999-12-31').getTime(),
    );
  });

  it('ends a day where the next one starts', () => {
    expect(businessDayEnd('2026-03-27').toISOString()).toBe('2026-03-27T21:00:00.000Z');
    expect(businessDayEnd('2026-12-31').toISOString()).toBe('2026-12-31T22:00:00.000Z');
  });
});

describe('Customer DTO forms (OI-10)', () => {
  const stored = {
    _id: new Types.ObjectId(),
    customerNumber: 'CUS-0000000A',
    ...VALID,
    status: 'active' as const,
    activityVersion: 3,
    createdBy: new Types.ObjectId(),
    createdAt: new Date('2026-01-15T10:00:00.000Z'),
    updatedAt: new Date('2026-01-15T10:00:00.000Z'),
  };

  it('masks the national ID and leaves out the address and date of birth in the list', () => {
    const item = toCustomerListItem(stored);
    expect(item.nationalId).toBe('*****0001');
    expect(Object.keys(item)).not.toContain('address');
    expect(Object.keys(item)).not.toContain('dateOfBirth');
    expect(JSON.stringify(item)).not.toMatch(/activityVersion|createdBy|100000001/);
  });

  it('gives every field in the detail, and no internal field', () => {
    const detail = toCustomerDetail(stored);
    expect(detail).toMatchObject({ nationalId: '100000001', address: '1 Example Street' });
    expect(JSON.stringify(detail)).not.toMatch(/activityVersion|createdBy|_id/);
  });

  it('acknowledges a mutation without any personal information (P6-04)', () => {
    const acknowledgement = toCustomerAcknowledgement(stored);
    expect(acknowledgement).toStrictEqual({
      id: stored._id.toString(),
      customerNumber: 'CUS-0000000A',
      status: 'active',
      updatedAt: '2026-01-15T10:00:00.000Z',
    });
    expect(customerSchema.parse(acknowledgement)).toStrictEqual(acknowledgement);
    // The list form is no longer a mutation answer.
    expect(customerSchema.safeParse(toCustomerListItem(stored)).success).toBe(false);
  });
});

describe('the edit version (P6-03)', () => {
  const VALID_BODY = { ...VERSION, firstName: 'Changed' };

  it.each([
    ['2026-01-15T10:00:00Z'],
    ['2026-01-15T10:00:00.0000Z'],
    ['2026-01-15T12:00:00.000+02:00'],
    ['2026-01-15'],
    [''],
    [1768471200000],
    [{ $gt: '' }],
    [null],
  ])('refuses the version %j: only the exact millisecond form is accepted', (value) => {
    expect(
      updateCustomerBodySchema.safeParse({ ...VALID_BODY, expectedUpdatedAt: value }).success,
    ).toBe(false);
  });

  it('requires the version with every edit', () => {
    expect(updateCustomerBodySchema.safeParse({ firstName: 'Changed' }).success).toBe(false);
    expect(updateCustomerBodySchema.safeParse(VALID_BODY).success).toBe(true);
  });

  it('gives every change a strictly later updatedAt', () => {
    const previous = new Date('2026-01-15T10:00:00.000Z');
    expect(nextUpdatedAt(previous, new Date('2026-01-15T10:00:05.000Z')).toISOString()).toBe(
      '2026-01-15T10:00:05.000Z',
    );
    // Same millisecond, or a clock that stepped back.
    expect(nextUpdatedAt(previous, previous).toISOString()).toBe('2026-01-15T10:00:00.001Z');
    expect(nextUpdatedAt(previous, new Date('2026-01-15T09:00:00.000Z')).toISOString()).toBe(
      '2026-01-15T10:00:00.001Z',
    );
  });
});
