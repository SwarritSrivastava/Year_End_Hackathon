export const LANGUAGES = {
    "en-IN": { name: "English", speaker: "simran_en_edtech" },
    "hi-IN": { name: "Hindi", speaker: "ritu_hi_edtech" },
    "bn-IN": { name: "Bengali", speaker: "roopa_bn_conversational" },
    "ta-IN": { name: "Tamil", speaker: "gokul_ta_narration" },
    "te-IN": { name: "Telugu", speaker: "kavitha_te_conversation" },
    "gu-IN": { name: "Gujarati", speaker: "pooja_gu_conversational" },
    "kn-IN": { name: "Kannada", speaker: "chaitra_kn_conversation" },
    "ml-IN": { name: "Malayalam", speaker: "anagha_ml_companion" },
    "mr-IN": { name: "Marathi", speaker: "ishita_mr_conversational" },
    "pa-IN": { name: "Punjabi", speaker: "anand_pa_conversation" },
    "od-IN": { name: "Odia", speaker: "jyotirmayee_or_edtech" }
};

export const ENGLISH = "en-IN";

export const cleanLanguage = (code) => (Object.hasOwn(LANGUAGES, String(code)) ? String(code) : ENGLISH);
