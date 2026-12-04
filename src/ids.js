import crypto from 'node:crypto';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** ID string com prefixo, ex.: newId('evt') → "evt_8f2k1x9q0a" */
export function newId(prefix, size = 10) {
  const bytes = crypto.randomBytes(size);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return `${prefix}_${out}`;
}

export function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}
