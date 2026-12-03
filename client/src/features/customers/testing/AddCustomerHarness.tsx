import { useState } from 'react';
import { useNavigate } from 'react-router';
import { AddCustomerDialog } from '../AddCustomerDialog';
import { customerPath } from '../customer-api';

/** CUS-D1 outside the customer list; it reports when it closed. */
export function AddCustomerHarness() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);
  return open ? (
    <AddCustomerDialog
      onOpenChange={setOpen}
      onCreated={(customer) => {
        void navigate(customerPath(customer.id));
      }}
    />
  ) : (
    <p>Dialog closed</p>
  );
}
