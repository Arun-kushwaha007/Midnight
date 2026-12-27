import { sanitizeStored } from './storage.js';

const BACKUP_VERSION = 1;

/**
 * Serialize extension settings into a versioned offline JSON backup string.
 * @param {object} settings
 * @returns {string}
 */
export function exportSettingsJson(settings) {
  const data = sanitizeStored(settings);
  return JSON.stringify({ app: 'midnight', version: BACKUP_VERSION, settings: data }, null, 2);
}

/**
 * Parse and strictly sanitize an offline JSON backup string.
 * Throws a clear Error when the payload is malformed or not a valid Midnight backup object.
 * @param {string} jsonText
 * @returns {object}
 */
export function importSettingsJson(jsonText) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error('Backup file is empty.');
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON format.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Backup must be a JSON object.');
  }
  const rawSettings = parsed.app === 'midnight' && parsed.settings && typeof parsed.settings === 'object'
    ? parsed.settings
    : parsed;
  return sanitizeStored(rawSettings);
}
