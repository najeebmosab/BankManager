/**
 * Index usage of the API-09 queries (08 §9 items 3 and 4, S6-04), on the real replica
 * set with 20,000 synthetic customers. The plans, keys, and documents examined are
 * written to the file named by CUSTOMER_EXPLAIN_OUT when it is set (Stage 06 evidence).
 * Only facts that the indexes of 08 §4.1 guarantee are asserted; the search plans are
 * recorded for the owner, not asserted.
 */
import { writeFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LIST_PROJECTION } from '../../modules/customers/customer.dto.js';
import { CustomerModel } from '../../modules/customers/customer.model.js';
import { customerListQuerySchema } from '../../modules/customers/customer.schemas.js';
import { customerListFilter, customerListSort } from '../../modules/customers/customer.service.js';
import { type AuthApp, authData, startAuthApp } from './support/auth.js';
import { customerDocument } from './support/fixtures.js';
import { useTestDatabase } from './support/harness.js';

const COUNT = 20_000;
const FIRST = ['Dana', 'David', 'Noa', 'Omer', 'Maya', 'Yosef', 'Lior', 'Tamar', 'Eitan', 'Shira'];
const LAST = ['Levi', 'Cohen', 'Mizrahi', 'Peretz', 'Biton', 'Dahan', 'Avraham', 'Friedman'];

const data = authData(useTestDatabase());
let app: AuthApp;

interface PlanSummary {
  readonly name: string;
  readonly query: Record<string, string>;
  readonly plan: string;
  readonly nReturned: number;
  readonly totalKeysExamined: number;
  readonly totalDocsExamined: number;
  readonly executionTimeMillis: number;
}

const evidence: PlanSummary[] = [];

/** A compact plan tree: stage names with their index, outermost first. */
function describePlan(node: unknown): string {
  if (typeof node !== 'object' || node === null) return '';
  const stage = node as {
    stage?: string;
    indexName?: string;
    inputStage?: unknown;
    inputStages?: unknown[];
    queryPlan?: unknown;
  };
  if (stage.queryPlan !== undefined) return describePlan(stage.queryPlan);
  const label = stage.indexName === undefined ? stage.stage : `${stage.stage}(${stage.indexName})`;
  const children = [
    ...(stage.inputStage === undefined ? [] : [stage.inputStage]),
    ...(stage.inputStages ?? []),
  ]
    .map(describePlan)
    .filter((child) => child !== '');
  if (children.length === 0) return label ?? '';
  return `${label ?? '?'} <- ${children.length === 1 ? children[0] : `[${children.join(' | ')}]`}`;
}

interface Explained {
  queryPlanner: { winningPlan: unknown };
  executionStats: {
    nReturned: number;
    totalKeysExamined: number;
    totalDocsExamined: number;
    executionTimeMillis: number;
  };
}

async function explainList(name: string, query: Record<string, string>): Promise<PlanSummary> {
  const parsed = customerListQuerySchema.parse(query);
  const explained = (await CustomerModel.find(customerListFilter(parsed), LIST_PROJECTION)
    .sort(customerListSort(parsed))
    .skip((parsed.page - 1) * parsed.pageSize)
    .limit(parsed.pageSize)
    .explain('executionStats')) as unknown as Explained;
  const summary: PlanSummary = {
    name,
    query,
    plan: describePlan(explained.queryPlanner.winningPlan),
    nReturned: explained.executionStats.nReturned,
    totalKeysExamined: explained.executionStats.totalKeysExamined,
    totalDocsExamined: explained.executionStats.totalDocsExamined,
    executionTimeMillis: explained.executionStats.executionTimeMillis,
  };
  evidence.push(summary);
  return summary;
}

async function explainCount(name: string, query: Record<string, string>): Promise<PlanSummary> {
  const parsed = customerListQuerySchema.parse(query);
  const filter = CustomerModel.find(customerListFilter(parsed)).getFilter();
  const explained = (await CustomerModel.collection
    .find(filter as Parameters<typeof CustomerModel.collection.find>[0])
    .explain('executionStats')) as unknown as Explained;
  const summary: PlanSummary = {
    name: `${name} (count filter)`,
    query,
    plan: describePlan(explained.queryPlanner.winningPlan),
    nReturned: explained.executionStats.nReturned,
    totalKeysExamined: explained.executionStats.totalKeysExamined,
    totalDocsExamined: explained.executionStats.totalDocsExamined,
    executionTimeMillis: explained.executionStats.executionTimeMillis,
  };
  evidence.push(summary);
  return summary;
}

beforeAll(async () => {
  app = await startAuthApp();
  await data.reset();
  const start = Date.parse('2025-01-01T08:00:00.000Z');
  const documents = Array.from({ length: COUNT }, (_, n) => {
    const first = FIRST[n % FIRST.length] ?? 'Dana';
    const last = LAST[Math.floor(n / FIRST.length) % LAST.length] ?? 'Levi';
    return customerDocument({
      firstName: first,
      lastName: last,
      nationalId: String(500_000_000 + n),
      email: `${first.toLowerCase()}.${last.toLowerCase()}${String(n)}@example.test`,
      phone: `+9725${String(10_000_000 + n)}`,
      status: n % 10 === 0 ? 'suspended' : n % 25 === 0 ? 'inactive' : 'active',
      // One customer about every 26 minutes over a year.
      createdAt: new Date(start + n * 26 * 60_000),
      updatedAt: new Date(start + n * 26 * 60_000),
    });
  });
  for (let index = 0; index < documents.length; index += 5_000) {
    await data.raw('customers').insertMany(documents.slice(index, index + 5_000));
  }
}, 120_000);

afterAll(async () => {
  const target = process.env['CUSTOMER_EXPLAIN_OUT'];
  if (target !== undefined && target !== '') {
    await writeFile(target, `${JSON.stringify({ customers: COUNT, plans: evidence }, null, 2)}\n`);
  }
  await data.reset();
  app.close();
});

describe('API-09 query plans with 20,000 customers', () => {
  it('reads the default page from the createdAt index without sorting in memory', async () => {
    const first = await explainList('default, first page', {});
    expect(first.plan).toContain('createdAt_id');
    expect(first.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
    expect(first.totalDocsExamined).toBe(20);
    const deep = await explainList('default, page 50', { page: '50' });
    expect(deep.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
    expect(deep.totalKeysExamined).toBeLessThanOrEqual(1_000);
  });

  it('sorts by last name and by number through their indexes', async () => {
    const byName = await explainList('sort lastName', { sort: 'lastName' });
    expect(byName.plan).toContain('lastName_firstName_id');
    expect(byName.plan).not.toMatch(/COLLSCAN/);
    // P6-02: without the redundant `_id` tie-breaker, the unique number index serves the
    // sort in both directions, and a page reads only its own documents.
    for (const order of ['asc', 'desc'] as const) {
      const byNumber = await explainList(`sort customerNumber ${order}`, {
        sort: 'customerNumber',
        order,
      });
      expect(byNumber.plan).toContain('customerNumber_unique');
      expect(byNumber.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
      expect(byNumber.totalDocsExamined).toBe(20);
      const deep = await explainList(`sort customerNumber ${order}, page 50`, {
        sort: 'customerNumber',
        order,
        page: '50',
      });
      expect(deep.plan).not.toMatch(/\bSORT\b|COLLSCAN/);
      expect(deep.totalKeysExamined).toBeLessThanOrEqual(1_000);
    }
  });

  it('filters by status and created dates through indexes', async () => {
    const status = await explainList('status suspended', { status: 'suspended' });
    expect(status.plan).not.toMatch(/COLLSCAN/);
    await explainCount('status suspended', { status: 'suspended' });
    const range = await explainList('created range', { from: '2025-03-01', to: '2025-03-31' });
    expect(range.plan).not.toMatch(/COLLSCAN/);
    await explainCount('created range', { from: '2025-03-01', to: '2025-03-31' });
    await explainList('status and range', {
      status: 'active',
      from: '2025-03-01',
      to: '2025-03-31',
    });
  });

  it('finds a whole national ID (plan recorded; linear cost accepted, P6-01)', async () => {
    const exact = await explainList('search exact national ID', { search: '500012345' });
    expect(exact.nReturned).toBe(1);
    await explainCount('search exact national ID', { search: '500012345' });
  });

  it('records the prefix search plans (evidence, not asserted; P6-01 accepted)', async () => {
    for (const [name, query] of [
      ['search name prefix "da"', { search: 'da' }],
      ['search name prefix "Mizra"', { search: 'Mizra' }],
      ['search number prefix', { search: 'CUS-0000012' }],
      ['search email prefix', { search: 'shira.cohen1' }],
      ['search phone prefix', { search: '+972510001' }],
      ['search rare prefix "zz"', { search: 'zz' }],
      ['search "da", sort lastName', { search: 'da', sort: 'lastName' }],
      ['search "da" and status', { search: 'da', status: 'inactive' }],
    ] as const) {
      const listed = await explainList(name, query);
      expect(listed.nReturned).toBeLessThanOrEqual(20);
      await explainCount(name, query);
    }
  });
});
