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

/** The footer note of every page: what this application is and is not. */
export const SIMULATION_NOTE =
  'Educational project · simulated money · synthetic data · not a banking system';
