/** The one setting that other features read. */
import { DEFAULT_BANK_NAME, SETTINGS_ID, SettingsModel } from './settings.model.js';

/** The configured name, or the product name before the record is seeded. */
export async function readBankName(): Promise<string> {
  const settings = await SettingsModel.findById(SETTINGS_ID).lean();
  return settings?.bankName ?? DEFAULT_BANK_NAME;
}
