export const LANGUAGES = [
  { code: "en-IN", name: "English", label: "English" },
  { code: "hi-IN", name: "Hindi", label: "हिन्दी" },
  { code: "bn-IN", name: "Bengali", label: "বাংলা" },
  { code: "ta-IN", name: "Tamil", label: "தமிழ்" },
  { code: "te-IN", name: "Telugu", label: "తెలుగు" },
  { code: "gu-IN", name: "Gujarati", label: "ગુજરાતી" },
  { code: "kn-IN", name: "Kannada", label: "ಕನ್ನಡ" },
  { code: "ml-IN", name: "Malayalam", label: "മലയാളം" },
  { code: "mr-IN", name: "Marathi", label: "मराठी" },
  { code: "pa-IN", name: "Punjabi", label: "ਪੰਜਾਬੀ" },
  { code: "od-IN", name: "Odia", label: "ଓଡ଼ିଆ" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

const KEY = "lb-buddy-language";

export const isLanguage = (value: unknown): value is LanguageCode => LANGUAGES.some((l) => l.code === value);

export const languageOption = ({ name, label }: (typeof LANGUAGES)[number]) => (name === label ? name : `${name} (${label})`);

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
