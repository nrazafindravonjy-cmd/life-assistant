import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';

const PIN_KEY = 'la.pin.hash';
const SALT_KEY = 'la.pin.salt';
const DB_KEY = 'la.db.key';
const BIO_KEY = 'la.bio.enabled';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

async function hashPin(pin: string, salt: string) {
  // Iterated SHA-256 to slow down brute force on a 4–8 digit PIN.
  let h = salt + pin;
  for (let i = 0; i < 2000; i++) h = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, h);
  return h;
}

export const hasPin = async () => !!(await SecureStore.getItemAsync(PIN_KEY));

export async function setPin(pin: string) {
  const salt = hex(Crypto.getRandomBytes(16));
  await SecureStore.setItemAsync(SALT_KEY, salt);
  await SecureStore.setItemAsync(PIN_KEY, await hashPin(pin, salt));
}

export async function checkPin(pin: string) {
  const [salt, stored] = await Promise.all([SecureStore.getItemAsync(SALT_KEY), SecureStore.getItemAsync(PIN_KEY)]);
  return !!salt && !!stored && (await hashPin(pin, salt)) === stored;
}

/** Random 256-bit database key, generated once and kept in the Android Keystore. */
export async function getDbKey() {
  let key = await SecureStore.getItemAsync(DB_KEY);
  if (!key) {
    key = hex(Crypto.getRandomBytes(32));
    await SecureStore.setItemAsync(DB_KEY, key);
  }
  return key;
}

export const bioEnabled = async () => (await SecureStore.getItemAsync(BIO_KEY)) === '1';
export const setBioEnabled = (on: boolean) => SecureStore.setItemAsync(BIO_KEY, on ? '1' : '0');

export async function bioAvailable() {
  return (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
}

export async function bioUnlock() {
  const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock The Life Assistant', disableDeviceFallback: true, cancelLabel: 'Use PIN' });
  return r.success;
}
