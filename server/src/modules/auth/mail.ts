/** The one narrow mail function of the application (06, section 5; 11, section 7). */
import type { CREDENTIAL_PURPOSES } from '../employees/employee.model.js';

export interface CredentialMail {
  readonly purpose: (typeof CREDENTIAL_PURPOSES)[number];
  /** The stored sign-in email of the matched employee, never a submitted value. */
  readonly to: string;
  /** The unhashed single-use token, base64url or hex. It appears only inside the link. */
  readonly token: string;
  readonly expiresAt: Date;
}

export interface MailSender {
  /** Call only after the transaction that stored the token hash has committed. */
  send(message: CredentialMail): Promise<void>;
}

/** The demo profile sends nothing: a call is a defect, because the flows are disabled. */
export const disabledMailSender: MailSender = {
  send() {
    return Promise.reject(new Error('Mail is disabled in the demo profile.'));
  },
};
