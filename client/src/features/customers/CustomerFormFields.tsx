import { FormGrid } from '@/components/forms/FormGrid';
import { TextAreaField } from '@/components/forms/TextAreaField';
import { TextField } from '@/components/forms/TextField';
import { type CustomerFormInput, NATIONAL_ID_HINT, PHONE_HINT } from './customer-form-schemas';

/**
 * Identity fields first, then contact fields; the address takes the whole row (CUS-D1,
 * CUS-D2). Two columns where the dialog is wide enough, one in the bottom sheet.
 */
export function CustomerFormFields({ locked }: { locked: boolean }) {
  return (
    <FormGrid>
      <TextField<CustomerFormInput>
        name="firstName"
        label="First name"
        maxLength={50}
        readOnly={locked}
      />
      <TextField<CustomerFormInput>
        name="lastName"
        label="Last name"
        maxLength={50}
        readOnly={locked}
      />
      <TextField<CustomerFormInput>
        name="nationalId"
        label="National ID"
        inputMode="numeric"
        maxLength={9}
        spellCheck={false}
        hint={NATIONAL_ID_HINT}
        readOnly={locked}
      />
      <TextField<CustomerFormInput>
        name="dateOfBirth"
        label="Date of birth"
        type="date"
        readOnly={locked}
      />
      <TextField<CustomerFormInput>
        name="email"
        label="Email"
        type="email"
        maxLength={254}
        spellCheck={false}
        readOnly={locked}
      />
      <TextField<CustomerFormInput>
        name="phone"
        label="Phone"
        type="tel"
        hint={PHONE_HINT}
        readOnly={locked}
      />
      <TextAreaField<CustomerFormInput>
        name="address"
        label="Address"
        rows={2}
        maxLength={200}
        wide
        readOnly={locked}
      />
    </FormGrid>
  );
}
