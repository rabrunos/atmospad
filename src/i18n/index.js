import { en } from "./translations/en.js";
import { ptBR } from "./translations/pt-BR.js";

export const LANGUAGE_OPTIONS = [
  { code: "pt-BR", label: "Português (Brasil)" },
  { code: "en", label: "English" }
];

const DEFAULT_LANGUAGE = "en";
const translations = {
  en,
  "pt-BR": ptBR
};

let currentLanguage = resolveInitialLanguage();

function browserLanguage() {
  if (typeof navigator === "undefined") return "";
  return navigator.languages?.[0] || navigator.language || "";
}

export function resolveSupportedLanguage(language) {
  const value = String(language || "").trim().toLowerCase();
  if (!value) return "";
  if (value === "pt-br" || value.startsWith("pt")) return "pt-BR";
  if (value === "en" || value.startsWith("en-")) return "en";
  return "";
}

export function resolveInitialLanguage(savedLanguage, systemLanguage = browserLanguage()) {
  return resolveSupportedLanguage(savedLanguage)
    || resolveSupportedLanguage(systemLanguage)
    || DEFAULT_LANGUAGE;
}

export function getLanguage() {
  return currentLanguage;
}

export function setLanguage(language) {
  currentLanguage = resolveSupportedLanguage(language) || DEFAULT_LANGUAGE;

  if (typeof document !== "undefined") {
    document.documentElement.lang = currentLanguage;
  }

  return currentLanguage;
}

function getTranslationValue(source, key) {
  return key.split(".").reduce((value, part) => value?.[part], source);
}

function interpolate(template, values = {}) {
  return String(template).replace(/\{(\w+)\}/g, (match, name) => {
    const value = values[name];
    return value === undefined || value === null ? match : String(value);
  });
}

export function t(key, values = {}) {
  const languageValue = getTranslationValue(translations[currentLanguage], key);
  const fallbackValue = getTranslationValue(translations[DEFAULT_LANGUAGE], key);
  return interpolate(languageValue ?? fallbackValue ?? key, values);
}

setLanguage(currentLanguage);
