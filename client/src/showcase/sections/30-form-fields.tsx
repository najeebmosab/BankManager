import { useState } from 'react';
import { CheckboxChoice } from '@/components/forms/CheckboxChoice';
import { Field } from '@/components/forms/Field';
import { FormGrid } from '@/components/forms/FormGrid';
import { MoneyInput } from '@/components/forms/MoneyInput';
import { PasswordInput } from '@/components/forms/PasswordInput';
import { RadioOptions } from '@/components/forms/RadioOptions';
import { SelectInput } from '@/components/forms/SelectInput';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney, parseAmount } from '@/lib/money';
import { Demo } from '../Demo';

const ROLES = [
  { value: 'teller', label: 'Teller' },
  { value: 'officer', label: 'Customer Service Officer' },
  { value: 'locked', label: 'Unavailable role', disabled: true },
];

const KINDS = [
  { value: 'current', label: 'Current', hint: 'For daily deposits and withdrawals.' },
  { value: 'savings', label: 'Savings', hint: 'For money that stays.' },
];

export default function FormFieldsSection() {
  const [role, setRole] = useState('');
  const [kind, setKind] = useState('current');
  const [confirmed, setConfirmed] = useState(false);
  const [amount, setAmount] = useState('1,250.5');
  const parsed = parseAmount(amount);

  return (
    <>
      <Demo title="Text fields and states">
        <FormGrid>
          <Field label="Default" hint="A hint below the control.">
            {(attributes) => <Input {...attributes} />}
          </Field>
          <Field label="Optional" optional>
            {(attributes) => <Input {...attributes} placeholder="Placeholder" />}
          </Field>
          <Field label="Invalid" error="Enter an email address, such as name@example.com.">
            {(attributes) => <Input {...attributes} type="email" defaultValue="wrong" />}
          </Field>
          <Field label="Read-only">
            {(attributes) => <Input {...attributes} readOnly value="CUS-TEST0001" />}
          </Field>
          <Field label="Disabled">
            {(attributes) => <Input {...attributes} disabled value="Not available" />}
          </Field>
          <Field label="Date">{(attributes) => <Input {...attributes} type="date" />}</Field>
          <Field label="Note" optional wide>
            {(attributes) => <Textarea {...attributes} />}
          </Field>
        </FormGrid>
      </Demo>
      <Demo title="Password">
        <FormGrid>
          <Field label="Password">
            {(attributes) => <PasswordInput {...attributes} autoComplete="off" />}
          </Field>
          <Field label="Rejected password" error="Use at least 15 characters.">
            {(attributes) => (
              <PasswordInput
                {...attributes}
                revealLabel="Show rejected password"
                autoComplete="off"
                defaultValue="synthetic"
              />
            )}
          </Field>
        </FormGrid>
      </Demo>
      <Demo title="Select">
        <FormGrid>
          <Field label="Role" hint="Only roles you may assign are listed.">
            {(attributes) => (
              <SelectInput
                {...attributes}
                options={ROLES}
                value={role}
                onValueChange={setRole}
                placeholder="Choose a role"
              />
            )}
          </Field>
          <Field label="Invalid" error="Choose a role.">
            {(attributes) => (
              <SelectInput
                {...attributes}
                options={ROLES}
                value=""
                onValueChange={setRole}
                placeholder="Choose a role"
              />
            )}
          </Field>
          <Field label="Disabled">
            {(attributes) => (
              <SelectInput
                {...attributes}
                options={ROLES}
                value="teller"
                onValueChange={setRole}
                disabled
              />
            )}
          </Field>
        </FormGrid>
      </Demo>
      <Demo title="Checkbox and radio group">
        <CheckboxChoice
          label="The details were checked"
          hint="A hint below the label."
          checked={confirmed}
          onCheckedChange={setConfirmed}
        />
        <CheckboxChoice
          label="Invalid"
          error="Confirm: the details were checked."
          checked={false}
          onCheckedChange={() => {}}
        />
        <CheckboxChoice label="Disabled" checked disabled onCheckedChange={() => {}} />
        <RadioOptions
          label="Account type (cards)"
          variant="cards"
          options={KINDS}
          value={kind}
          onValueChange={setKind}
        />
        <RadioOptions label="List" options={KINDS} value={kind} onValueChange={setKind} />
        <RadioOptions
          label="Invalid"
          variant="cards"
          options={KINDS}
          value=""
          error="Choose an account type."
          onValueChange={() => {}}
        />
      </Demo>
      <Demo title="Money input (presentation and string parsing only)">
        <FormGrid>
          <Field
            label="Amount"
            hint={parsed.ok ? `Reads as ${formatMoney(parsed.minor)}.` : parsed.error}
          >
            {(attributes) => (
              <MoneyInput
                {...attributes}
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                }}
              />
            )}
          </Field>
          <Field label="Empty">{(attributes) => <MoneyInput {...attributes} />}</Field>
          <Field label="Invalid" error="Use at most two decimal places.">
            {(attributes) => <MoneyInput {...attributes} defaultValue="1.005" />}
          </Field>
        </FormGrid>
      </Demo>
    </>
  );
}
