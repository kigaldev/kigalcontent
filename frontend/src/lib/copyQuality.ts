export interface QualityCheckItem {
  label: string;
  ok: boolean;
}

const SLOP_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\ben el din[aá]mico mundo actual\b/i, label: "en el dinámico mundo actual" },
  { pattern: /\ben el mundo actual\b/i, label: "en el mundo actual" },
  { pattern: /\ben la era digital\b/i, label: "en la era digital" },
  { pattern: /\bsin lugar a dudas\b/i, label: "sin lugar a dudas" },
  { pattern: /\bcabe destacar que\b/i, label: "cabe destacar que" },
  { pattern: /\bes fundamental que\b/i, label: "es fundamental que" },
  { pattern: /\bes crucial que\b/i, label: "es crucial que" },
  { pattern: /\bdescubramos\b/i, label: "descubramos" },
  { pattern: /\bsum[eé]rgete en\b/i, label: "sumérgete en" },
  { pattern: /\bdesbloquea(?:r)? el potencial\b/i, label: "desbloquea el potencial" },
  { pattern: /\blleva tu (?:empresa|negocio|marca|proyecto) al siguiente nivel\b/i, label: "lleva tu negocio al siguiente nivel" },
  { pattern: /\bsoluciones innovadoras\b/i, label: "soluciones innovadoras" },
  { pattern: /\btransformaci[oó]n digital integral\b/i, label: "transformación digital integral" },
  { pattern: /\becosistema digital\b/i, label: "ecosistema digital" },
  { pattern: /\bgame[- ]changer\b/i, label: "game changer" },
  { pattern: /\bno te quedes atr[aá]s\b/i, label: "no te quedes atrás" },
  { pattern: /\bpotencia tu (?:empresa|negocio|productividad)\b/i, label: "potencia tu negocio" },
  { pattern: /\brevoluciona tu (?:empresa|negocio|forma de trabajar)\b/i, label: "revoluciona tu negocio" },
  { pattern: /\ben conclusi[oó]n,/i, label: "en conclusión" },
];

const DANGLING_ES_WORDS = new Set([
  "a",
  "al",
  "como",
  "con",
  "cuando",
  "de",
  "del",
  "desde",
  "e",
  "el",
  "en",
  "entre",
  "es",
  "hacia",
  "hasta",
  "la",
  "las",
  "lo",
  "los",
  "o",
  "para",
  "por",
  "que",
  "se",
  "si",
  "sin",
  "sobre",
  "son",
  "su",
  "sus",
  "u",
  "un",
  "una",
  "unas",
  "unos",
  "y",
]);

export function detectSpanishSlop(text: string): string[] {
  const src = (text || "").trim();
  if (!src) return [];
  const found: string[] = [];
  for (const rule of SLOP_PATTERNS) {
    if (rule.pattern.test(src) && !found.includes(rule.label)) {
      found.push(rule.label);
    }
  }
  return found;
}

export function hasAbruptCutoff(text: string): boolean {
  const trimmed = (text || "").trim();
  if (!trimmed || trimmed.length < 18) return false;
  const lastLine = trimmed.split("\n").pop()?.trim() || "";
  if (/https?:\/\/\S+$/i.test(lastLine) || /#[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ_]+$/.test(lastLine)) {
    return false;
  }
  if (/([.!?…]|["»)]|👇|📌|→)$/.test(trimmed)) {
    return false;
  }
  const words = trimmed.split(/\s+/);
  const lastWord = (words[words.length - 1] || "")
    .toLowerCase()
    .replace(/^[^\wáéíóúÁÉÍÓÚñÑ]+|[^\wáéíóúÁÉÍÓÚñÑ]+$/g, "");
  return DANGLING_ES_WORDS.has(lastWord);
}

export function countWords(text: string): number {
  const clean = (text || "").trim();
  return clean ? clean.split(/\s+/).length : 0;
}

export function estimateSpeechSeconds(text: string, wpm = 145): number {
  const words = countWords(text);
  if (!words) return 0;
  return Math.max(4, Math.round((words / wpm) * 60));
}

export function inferSiteLabel(articleUrl: string): {
  domain: "kikegallego.com" | "kigaldev.com";
  handle: string;
  tagline: string;
} {
  if ((articleUrl || "").toLowerCase().includes("kikegallego.com")) {
    return {
      domain: "kikegallego.com",
      handle: "@kikegallego_",
      tagline: "Estrategia empresarial y Dirección Tecnológica · kikegallego.com",
    };
  }
  return {
    domain: "kigaldev.com",
    handle: "@kigaldev",
    tagline: "Automatización e IA aplicada a Pymes · kigaldev.com",
  };
}

export function formatPlainSocialText(raw: string): string {
  return (raw || "")
    .replace(/\r\n/g, "\n")
    .replace(/^#{1,6}\s+(.+)$/gm, (_, title: string) => title.toUpperCase())
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
