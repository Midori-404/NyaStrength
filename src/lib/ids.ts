/**
 * Record identifiers.
 *
 *  newId()  UUIDv7: time-ordered, generated on the device, globally unique. Used for every
 *           user-created row so records can be created offline and synced without collisions.
 *
 * Deterministic ids live in ./deterministicIds (re-exported here).
 */
import { getRandomValues as expoGetRandomValues } from 'expo-crypto';
import { v7 as uuidv7 } from 'uuid';

export * from './deterministicIds';

type WebCrypto = { getRandomValues?: (a: Uint8Array) => Uint8Array };

function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  const webCrypto = (globalThis as { crypto?: WebCrypto }).crypto;
  if (webCrypto?.getRandomValues) {
    webCrypto.getRandomValues(bytes);
  } else {
    expoGetRandomValues(bytes);
  }
  return bytes;
}

export function newId(): string {
  return uuidv7({ random: randomBytes(16) });
}
