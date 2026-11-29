/** Financial status mapping (docs/design/foundations/colors.md). */
import {
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpFromLine,
  CircleCheck,
  CircleMinus,
  CirclePause,
  Hourglass,
  type LucideIcon,
  Snowflake,
  TriangleAlert,
} from 'lucide-react';
import type { BadgeTone } from './badge-variants';

export interface StatusStyle {
  tone: BadgeTone;
  icon: LucideIcon;
  label: string;
}

const style = (tone: BadgeTone, icon: LucideIcon, label: string): StatusStyle => ({
  tone,
  icon,
  label,
});

const customer = {
  active: style('success', CircleCheck, 'Active'),
  suspended: style('warning', CirclePause, 'Suspended'),
  inactive: style('neutral', CircleMinus, 'Inactive'),
};
const account = {
  active: style('success', CircleCheck, 'Active'),
  frozen: style('info', Snowflake, 'Frozen'),
  closed: style('neutral', CircleMinus, 'Closed'),
};
const employee = {
  active: style('success', CircleCheck, 'Active'),
  pending: style('warning', Hourglass, 'Awaiting activation'),
  inactive: style('neutral', CircleMinus, 'Inactive'),
};
const transaction = {
  deposit: style('success', ArrowDownToLine, 'Deposit'),
  withdrawal: style('warning', ArrowUpFromLine, 'Withdrawal'),
  transfer: style('primary', ArrowLeftRight, 'Transfer'),
};
// An unconfirmed transaction is a warning, never a danger: it may have been performed.
const outcome = {
  unknown: style('warning', TriangleAlert, 'Transaction status unconfirmed'),
};

/** A kind together with one of its own values. */
export type StatusSelection =
  | { kind: 'customer'; status: keyof typeof customer }
  | { kind: 'account'; status: keyof typeof account }
  | { kind: 'employee'; status: keyof typeof employee }
  | { kind: 'transaction'; status: keyof typeof transaction }
  | { kind: 'outcome'; status: keyof typeof outcome };

export function statusStyle(selection: StatusSelection): StatusStyle {
  switch (selection.kind) {
    case 'customer':
      return customer[selection.status];
    case 'account':
      return account[selection.status];
    case 'employee':
      return employee[selection.status];
    case 'transaction':
      return transaction[selection.status];
    case 'outcome':
      return outcome[selection.status];
  }
}
