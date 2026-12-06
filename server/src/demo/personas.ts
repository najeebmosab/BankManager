/**
 * The demo personas (docs/demo/DEMO_ARCHITECTURE.md): one seeded employee per default
 * role. They exist only in the hosted demo database. Nobody knows their passwords: the
 * seed stores the hash of 32 random bytes and discards the plain value. Authorization
 * still comes from the role's permissions, never from these keys.
 */
export const DEMO_PERSONA_KEYS = [
  'manager',
  'teller',
  'service',
  'auditor',
  'administrator',
] as const;
export type DemoPersonaKey = (typeof DEMO_PERSONA_KEYS)[number];

export interface DemoPersona {
  readonly key: DemoPersonaKey;
  /** The default role the persona holds (03 §5.2); looked up by name at seed time only. */
  readonly roleName: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly phone: string;
  /** Shown on the entry screen. */
  readonly title: string;
  readonly summary: string;
}

export const DEMO_PERSONAS: readonly DemoPersona[] = [
  {
    key: 'manager',
    roleName: 'Bank Manager',
    firstName: 'Dana',
    lastName: 'Demo-Manager',
    email: 'demo.manager@demo.example.test',
    phone: '+972500000101',
    title: 'Bank Manager',
    summary: 'Oversees customers, accounts, transactions, reports, and the audit trail.',
  },
  {
    key: 'teller',
    roleName: 'Bank Teller',
    firstName: 'Tal',
    lastName: 'Demo-Teller',
    email: 'demo.teller@demo.example.test',
    phone: '+972500000102',
    title: 'Bank Teller',
    summary: 'Looks up customers and accounts and performs deposits, withdrawals, and transfers.',
  },
  {
    key: 'service',
    roleName: 'Customer Service Officer',
    firstName: 'Shira',
    lastName: 'Demo-Service',
    email: 'demo.service@demo.example.test',
    phone: '+972500000103',
    title: 'Customer Service Officer',
    summary: 'Manages customers and the account lifecycle; cannot move money.',
  },
  {
    key: 'auditor',
    roleName: 'Auditor',
    firstName: 'Avi',
    lastName: 'Demo-Auditor',
    email: 'demo.auditor@demo.example.test',
    phone: '+972500000104',
    title: 'Auditor',
    summary: 'Read-only access to records, reports, and the audit log.',
  },
  {
    key: 'administrator',
    roleName: 'System Administrator',
    firstName: 'Noa',
    lastName: 'Demo-Admin',
    email: 'demo.administrator@demo.example.test',
    phone: '+972500000105',
    title: 'System Administrator',
    summary:
      'Holds every permission, so you can inspect roles and settings. In the demo, changes to employees, roles, and settings are disabled.',
  },
];

export function findPersona(key: string): DemoPersona | undefined {
  return DEMO_PERSONAS.find((persona) => persona.key === key);
}
