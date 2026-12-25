/** The visitor's own Sarvam key, kept in this browser only and sent per request. */

const STORAGE = 'sabha-key';

export const getKey = (): string => (localStorage.getItem(STORAGE) ?? '').trim();

export function setKey(raw: string): string {
  const key = raw.trim();
  if (key) localStorage.setItem(STORAGE, key);
  else localStorage.removeItem(STORAGE);
  return key;
}

export const clearKey = (): void => localStorage.removeItem(STORAGE);

export const hasKey = (): boolean => getKey().length > 0;
