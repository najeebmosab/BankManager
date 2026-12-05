/** HTTP handling of API-43 to 46: query validation and the response envelopes. */
import type { RequestHandler } from 'express';
import { sendSuccess } from '../../shared/envelope.js';
import { sendPage } from '../../shared/list-query.js';
import { parseInput } from '../../shared/validation.js';
import {
  employeeReportQuerySchema,
  type ReportPeriodQuery,
  reportPeriodQuerySchema,
} from './report.schemas.js';
import type { ReportService } from './report.service.js';

/** A report of one period (API-43 to 45). */
function periodReport(read: (query: ReportPeriodQuery) => Promise<object>): RequestHandler {
  return async (req, res) => {
    sendSuccess(res, await read(parseInput(reportPeriodQuerySchema, req.query, 'query')));
  };
}

export function createReportController(reports: ReportService) {
  const employees: RequestHandler = async (req, res) => {
    const query = parseInput(employeeReportQuerySchema, req.query, 'query');
    const { data, pagination } = await reports.employees(query);
    sendPage(res, data, pagination);
  };

  return {
    financial: periodReport((query) => reports.financial(query)),
    customers: periodReport((query) => reports.customers(query)),
    accounts: periodReport((query) => reports.accounts(query)),
    employees,
  };
}
