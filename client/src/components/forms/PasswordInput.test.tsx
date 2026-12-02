import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Field } from './Field';
import { PasswordInput } from './PasswordInput';

const input = () => screen.getByLabelText<HTMLInputElement>('Password', { exact: true });
const reveal = () => screen.getByRole('button', { name: 'Show password' });

describe('PasswordInput', () => {
  it('keeps the label, hint, and error on the input (T-UI-04)', () => {
    render(
      <Field label="Password" hint="A hint." error="An error.">
        {(attributes) => <PasswordInput {...attributes} />}
      </Field>,
    );

    expect(input()).toHaveAccessibleDescription('A hint. An error.');
    expect(input()).toHaveAttribute('aria-invalid', 'true');
    expect(reveal()).toHaveAttribute('aria-controls', input().id);
  });

  it('allows paste and neither cuts nor rewrites the text', async () => {
    render(<Field label="Password">{(attributes) => <PasswordInput {...attributes} />}</Field>);
    const long = ` ${'long synthetic words '.repeat(10)}`;

    await userEvent.click(input());
    await userEvent.paste(long);

    expect(input()).toHaveValue(long);
    expect(input()).not.toHaveAttribute('maxlength');
    expect(input()).toHaveAttribute('spellcheck', 'false');
    expect(input()).toHaveAttribute('autocapitalize', 'none');
  });

  it('toggles by keyboard with a stable name and a pressed state, submitting nothing', async () => {
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <Field label="Password">{(attributes) => <PasswordInput {...attributes} />}</Field>
      </form>,
    );
    expect(input()).toHaveAttribute('type', 'password');

    await userEvent.tab();
    await userEvent.tab();
    expect(reveal()).toHaveFocus();
    await userEvent.keyboard('{Enter}');

    expect(reveal()).toHaveAttribute('aria-pressed', 'true');
    expect(input()).toHaveAttribute('type', 'text');

    await userEvent.keyboard(' ');
    expect(reveal()).toHaveAttribute('aria-pressed', 'false');
    expect(input()).toHaveAttribute('type', 'password');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('hides the text again when the field becomes read-only', async () => {
    const form = (readOnly: boolean) => (
      <Field label="Password">
        {(attributes) => <PasswordInput {...attributes} readOnly={readOnly} />}
      </Field>
    );
    const { rerender } = render(form(false));
    await userEvent.click(reveal());
    expect(input()).toHaveAttribute('type', 'text');

    rerender(form(true));
    expect(input()).toHaveAttribute('type', 'password');
    expect(input()).toHaveAttribute('readonly');
    // Shown on purpose while read-only: still hidden for the next attempt.
    await userEvent.click(reveal());
    expect(input()).toHaveAttribute('type', 'text');
    rerender(form(false));

    expect(input()).toHaveAttribute('type', 'password');
    expect(reveal()).toHaveAttribute('aria-pressed', 'false');
  });

  it('disables the button with the input', () => {
    render(
      <Field label="Password">{(attributes) => <PasswordInput {...attributes} disabled />}</Field>,
    );

    expect(input()).toBeDisabled();
    expect(reveal()).toBeDisabled();
  });
});
