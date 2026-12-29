const SMALL_NUMBERS: Record<string, number> = {
  zero: 0,
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
};

const TENS: Record<string, number> = {
  vingt: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
};

const MAX_AGENCY_FEE = 9_999_999_999.99;

function parseBelowThousand(words: string[]): number | null {
  let hundreds = 0;
  let current = 0;

  for (const word of words) {
    if (word === 'et') continue;

    if (word === 'cent' || word === 'cents') {
      hundreds += (current || 1) * 100;
      current = 0;
      continue;
    }

    if (word === 'quatre' && current === 0) {
      current = 4;
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(TENS, word)) {
      const value = TENS[word];
      if (word === 'vingt' && current === 4) current = 80;
      else current += value;
      continue;
    }

    if (Object.prototype.hasOwnProperty.call(SMALL_NUMBERS, word)) {
      const value = SMALL_NUMBERS[word];
      if ((current === 60 || current === 80) && value >= 10) current += value;
      else current += value;
      continue;
    }

    return null;
  }

  const result = hundreds + current;
  return result <= 999 ? result : null;
}

function parseFrenchIntegerWords(words: string[]): number | null {
  if (words.length === 0) return null;
  let total = 0;
  let remaining = words;
  const scales: Array<{ names: string[]; value: number }> = [
    { names: ['milliard', 'milliards'], value: 1_000_000_000 },
    { names: ['million', 'millions'], value: 1_000_000 },
    { names: ['mille'], value: 1_000 },
  ];

  for (const scale of scales) {
    while (true) {
      const index = remaining.findIndex((word) => scale.names.includes(word));
      if (index < 0) break;
      const group = remaining.slice(0, index);
      const groupValue = group.length === 0 ? 1 : parseBelowThousand(group);
      if (groupValue === null || (scale.value === 1_000 && groupValue > 999)) return null;
      total += groupValue * scale.value;
      remaining = remaining.slice(index + 1);
    }
  }

  const finalGroup = parseBelowThousand(remaining);
  if (finalGroup === null) return null;
  return total + finalGroup;
}

function normalizeWords(value: string): string[] {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\b(?:fcfa|xaf|xof|francs?\s+cfa|francs?|cfa)\b/g, ' ')
    .replace(/[’']/g, ' ')
    .replace(/[-‐‑]/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .trim();
  return normalized ? normalized.split(/\s+/) : [];
}

function parseNumericAmount(value: string): number | null {
  const numeric = value.replace(/[\s\u00a0\u202f]/g, '');
  if (!numeric) return null;

  let normalized: string;
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(numeric)) {
    normalized = numeric.replace(/[.,]/g, '');
  } else if (/^\d+(?:[.,]\d{1,2})?$/.test(numeric)) {
    normalized = numeric.replace(',', '.');
  } else {
    return null;
  }

  const amount = Number(normalized);
  return Number.isFinite(amount) && amount >= 0 && amount <= MAX_AGENCY_FEE ? amount : null;
}

/**
 * Convertit le champ « Frais d’agence » en valeur numeric(12,2).
 * Accepte notamment « 50 000 FCFA », « 50.000 » et « cinquante mille FCFA ».
 */
export function parseAgencyFee(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const withoutCurrency = trimmed.replace(/\b(?:FCFA|XAF|XOF|francs?\s+CFA|CFA)\b/gi, ' ').trim();
  if (/\d/.test(withoutCurrency)) return parseNumericAmount(withoutCurrency);

  const words = normalizeWords(withoutCurrency);
  const amount = parseFrenchIntegerWords(words);
  return amount !== null && amount >= 0 && amount <= MAX_AGENCY_FEE ? amount : null;
}
