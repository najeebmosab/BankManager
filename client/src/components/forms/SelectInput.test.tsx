import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SelectInput } from './SelectInput';

const OPTIONS = [
  { value: 'teller', label: 'Teller' },
  { value: 'manager', label: 'Manager' },
];

function show(value: string, placeholder?: string, options = OPTIONS) {
  const onValueChange = vi.fn();
  render(
    <SelectInput
      aria-label="Role"
      options={options}
      value={value}
      placeholder={placeholder}
      onValueChange={onValueChange}
    />,
  );
  return { select: screen.getByRole('combobox', { name: 'Role' }), onValueChange };
}

describe('SelectInput', () => {
  it('shows the placeholder while nothing is selected', () => {
    const { select } = show('', 'Choose a role');

    expect(select).toHaveDisplayValue('Choose a role');
    const [placeholder] = select.querySelectorAll('option');
    expect(placeholder).toHaveTextContent('Choose a role');
    expect(placeholder).toBeDisabled();
  });

  it.each([
    ['a placeholder', 'Choose a role', OPTIONS],
    ['no placeholder', undefined, OPTIONS],
    ['no options yet', 'Choose a role', []],
  ])('never displays another option for an unknown value, with %s', (_label, place, options) => {
    const { select } = show('auditor', place, options);

    expect(select).toHaveValue('auditor');
    expect(select).toHaveDisplayValue(place ?? '');
    // One placeholder only, selected, so it is styled as nothing selected.
    expect(select.querySelectorAll('option[data-placeholder]')).toHaveLength(1);
    expect(select.querySelector('option[data-placeholder]')).toHaveProperty('selected', true);
  });

  it('reports a choice made after an unknown value', async () => {
    const { select, onValueChange } = show('auditor');

    await userEvent.selectOptions(select, 'Teller');

    expect(onValueChange).toHaveBeenCalledWith('teller');
  });
});
