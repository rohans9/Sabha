/** The council's spoken language for this session, detected from the dilemma. */

export const LANG_KEY = 'sabha-lang';

export const getLang = (): string => localStorage.getItem(LANG_KEY) || 'en-IN';

export const setLang = (code: string): void => localStorage.setItem(LANG_KEY, code);

export const clearLang = (): void => localStorage.removeItem(LANG_KEY);

export const LANG_NAMES: Record<string, string> = {
  'en-IN': 'English',
  'hi-IN': 'हिन्दी',
  'ta-IN': 'தமிழ்',
  'te-IN': 'తెలుగు',
  'kn-IN': 'ಕನ್ನಡ',
  'ml-IN': 'മലയാളം',
  'mr-IN': 'मराठी',
  'bn-IN': 'বাংলা',
  'gu-IN': 'ગુજરાતી',
  'pa-IN': 'ਪੰਜਾਬੀ',
  'od-IN': 'ଓଡ଼ିଆ',
  'ur-IN': 'اردو',
};

export const langName = (code: string): string => LANG_NAMES[code] ?? code;
