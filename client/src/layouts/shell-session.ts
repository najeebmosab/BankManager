/** What the shell displays about the signed-in employee. It carries no credentials. */
export interface ShellSession {
  firstName: string;
  lastName: string;
  email: string;
  /** A display label only. Behaviour never depends on it. */
  roleName: string;
  bankName: string;
}

export const PRODUCT_NAME = 'BankManager';
