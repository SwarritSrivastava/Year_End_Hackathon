export const LANGUAGES = [
  { code: "en-IN", label: "English" },
  { code: "hi-IN", label: "हिन्दी" },
  { code: "bn-IN", label: "বাংলা" },
  { code: "ta-IN", label: "தமிழ்" },
  { code: "te-IN", label: "తెలుగు" },
  { code: "gu-IN", label: "ગુજરાતી" },
  { code: "kn-IN", label: "ಕನ್ನಡ" },
  { code: "ml-IN", label: "മലയാളം" },
  { code: "mr-IN", label: "मराठी" },
  { code: "pa-IN", label: "ਪੰਜਾਬੀ" },
  { code: "od-IN", label: "ଓଡ଼ିଆ" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

const KEY = "lb-buddy-language";

export const isLanguage = (value: unknown): value is LanguageCode => LANGUAGES.some((l) => l.code === value);

export const htmlLang = (code: LanguageCode) => (code === "od-IN" ? "or-IN" : code);

export function loadLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(KEY);
    return isLanguage(saved) ? saved : "en-IN";
  } catch {
    return "en-IN";
  }
}

export function saveLanguage(code: LanguageCode) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    return;
  }
}
