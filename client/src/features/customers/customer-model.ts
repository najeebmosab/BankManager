/**
 * The Customer shapes of API-09 to API-13 (10, sections 2 and 4). The list form carries
 * a masked national ID and neither the address nor the date of birth; only the detail
 * form carries every field (OI-10, I-01). A mutation answers an actor without
 * `customers.view` with an acknowledgement only (P6-04).
 */
import { z } from 'zod';

export const CUSTOMER_STATUSES = ['active', 'suspended', 'inactive'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export const CUSTOMER_SORT_FIELDS = ['createdAt', 'lastName', 'customerNumber'] as const;
export type CustomerSortField = (typeof CUSTOMER_SORT_FIELDS)[number];

/** A record identifier: 24 hexadecimal characters (10, section 1). */
export const OBJECT_ID_PATTERN = /^[0-9a-f]{24}$/;

/** Exactly nine digits; synthetic, no checksum (OI-10). */
export const NATIONAL_ID_PATTERN = /^\d{9}$/;

const commonFields = {
  id: z.string().min(1),
  customerNumber: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  nationalId: z.string(),
  email: z.string(),
  phone: z.string(),
  status: z.enum(CUSTOMER_STATUSES),
  createdAt: z.string(),
  updatedAt: z.string(),
};

/** API-09: the national ID masked to its last four digits. Unknown members are dropped. */
export const customerListItemSchema = z.object(commonFields);

/** API-10. */
export const customerDetailSchema = z.object({
  ...commonFields,
  dateOfBirth: z.string(),
  address: z.string(),
});

export type CustomerListItem = z.output<typeof customerListItemSchema>;
export type CustomerDetail = z.output<typeof customerDetailSchema>;

/** Either form: what a list row or a profile hands to a dialog. */
export type Customer = CustomerListItem | CustomerDetail;

/**
 * API-11 to API-13 without `customers.view` (P6-04): no personal information, only the
 * record's identity, status, and version.
 */
export const customerAcknowledgementSchema = z.object({
  id: z.string().min(1),
  customerNumber: z.string(),
  status: z.enum(CUSTOMER_STATUSES),
  updatedAt: z.string(),
});

export type CustomerAcknowledgement = z.output<typeof customerAcknowledgementSchema>;

/** What API-11 to API-13 answer. */
export type CustomerAnswer = CustomerDetail | CustomerAcknowledgement;

/**
 * The detail form for an actor holding `customers.view`, otherwise the acknowledgement
 * (P6-04). The server decides from the permissions it read; the detail form is tried
 * first.
 */
export const customerAnswerSchema = z.union([customerDetailSchema, customerAcknowledgementSchema]);

export function isDetail(customer: Customer | CustomerAnswer): customer is CustomerDetail {
  return 'address' in customer && 'dateOfBirth' in customer;
}

export function fullName(person: { firstName: string; lastName: string }): string {
  return `${person.firstName} ${person.lastName}`;
}

/** The status changes a customer may make (BR-CUS-04). */
export type StatusAction = 'suspend' | 'reactivate' | 'deactivate';

export const STATUS_TARGET: Readonly<Record<StatusAction, CustomerStatus>> = {
  suspend: 'suspended',
  reactivate: 'active',
  deactivate: 'inactive',
};

const ALLOWED_FROM: Readonly<Record<StatusAction, readonly CustomerStatus[]>> = {
  suspend: ['active'],
  reactivate: ['suspended', 'inactive'],
  deactivate: ['active'],
};

/** Presentation only: the server decides every transition (S6-07). */
export function isAllowedTransition(action: StatusAction, from: CustomerStatus): boolean {
  return ALLOWED_FROM[action].includes(from);
}

/** The status actions offered for a status, in the order of the design. */
export function statusActionsFor(status: CustomerStatus): StatusAction[] {
  return status === 'active' ? ['suspend', 'deactivate'] : ['reactivate'];
}

export const STATUS_LABEL: Readonly<Record<CustomerStatus, string>> = {
  active: 'Active',
  suspended: 'Suspended',
  inactive: 'Inactive',
};
