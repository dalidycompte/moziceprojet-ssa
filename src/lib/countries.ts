export interface CountryOption {
  code: string;
  name: string;
  dialingCode: string;
  legacyName: string;
}

/** Référentiel ISO 3166-1 des pays africains desservis par Mozice. */
export const COUNTRIES: CountryOption[] = [
  { code: 'DZ', name: 'Algérie', dialingCode: '+213', legacyName: 'Algérie' },
  { code: 'AO', name: 'Angola', dialingCode: '+244', legacyName: 'Angola' },
  { code: 'BJ', name: 'Bénin', dialingCode: '+229', legacyName: 'Bénin' },
  { code: 'BW', name: 'Botswana', dialingCode: '+267', legacyName: 'Botswana' },
  { code: 'BF', name: 'Burkina Faso', dialingCode: '+226', legacyName: 'Burkina Faso' },
  { code: 'BI', name: 'Burundi', dialingCode: '+257', legacyName: 'Burundi' },
  { code: 'CM', name: 'Cameroun', dialingCode: '+237', legacyName: 'Cameroun' },
  { code: 'CV', name: 'Cap-Vert', dialingCode: '+238', legacyName: 'Cap-Vert' },
  { code: 'CF', name: 'République centrafricaine', dialingCode: '+236', legacyName: 'République centrafricaine' },
  { code: 'KM', name: 'Comores', dialingCode: '+269', legacyName: 'Comores' },
  { code: 'CG', name: 'République du Congo', dialingCode: '+242', legacyName: 'Congo' },
  { code: 'CD', name: 'République démocratique du Congo', dialingCode: '+243', legacyName: 'RD Congo' },
  { code: 'CI', name: "Côte d’Ivoire", dialingCode: '+225', legacyName: "Côte d'Ivoire" },
  { code: 'DJ', name: 'Djibouti', dialingCode: '+253', legacyName: 'Djibouti' },
  { code: 'EG', name: 'Égypte', dialingCode: '+20', legacyName: 'Égypte' },
  { code: 'GQ', name: 'Guinée équatoriale', dialingCode: '+240', legacyName: 'Guinée équatoriale' },
  { code: 'ER', name: 'Érythrée', dialingCode: '+291', legacyName: 'Érythrée' },
  { code: 'SZ', name: 'Eswatini', dialingCode: '+268', legacyName: 'Eswatini' },
  { code: 'ET', name: 'Éthiopie', dialingCode: '+251', legacyName: 'Éthiopie' },
  { code: 'GA', name: 'Gabon', dialingCode: '+241', legacyName: 'Gabon' },
  { code: 'GM', name: 'Gambie', dialingCode: '+220', legacyName: 'Gambie' },
  { code: 'GH', name: 'Ghana', dialingCode: '+233', legacyName: 'Ghana' },
  { code: 'GN', name: 'Guinée', dialingCode: '+224', legacyName: 'Guinée' },
  { code: 'GW', name: 'Guinée-Bissau', dialingCode: '+245', legacyName: 'Guinée-Bissau' },
  { code: 'KE', name: 'Kenya', dialingCode: '+254', legacyName: 'Kenya' },
  { code: 'LS', name: 'Lesotho', dialingCode: '+266', legacyName: 'Lesotho' },
  { code: 'LR', name: 'Libéria', dialingCode: '+231', legacyName: 'Libéria' },
  { code: 'LY', name: 'Libye', dialingCode: '+218', legacyName: 'Libye' },
  { code: 'MG', name: 'Madagascar', dialingCode: '+261', legacyName: 'Madagascar' },
  { code: 'MW', name: 'Malawi', dialingCode: '+265', legacyName: 'Malawi' },
  { code: 'ML', name: 'Mali', dialingCode: '+223', legacyName: 'Mali' },
  { code: 'MR', name: 'Mauritanie', dialingCode: '+222', legacyName: 'Mauritanie' },
  { code: 'MU', name: 'Maurice', dialingCode: '+230', legacyName: 'Maurice' },
  { code: 'MA', name: 'Maroc', dialingCode: '+212', legacyName: 'Maroc' },
  { code: 'MZ', name: 'Mozambique', dialingCode: '+258', legacyName: 'Mozambique' },
  { code: 'NA', name: 'Namibie', dialingCode: '+264', legacyName: 'Namibie' },
  { code: 'NE', name: 'Niger', dialingCode: '+227', legacyName: 'Niger' },
  { code: 'NG', name: 'Nigéria', dialingCode: '+234', legacyName: 'Nigéria' },
  { code: 'RW', name: 'Rwanda', dialingCode: '+250', legacyName: 'Rwanda' },
  { code: 'ST', name: 'Sao Tomé-et-Principe', dialingCode: '+239', legacyName: 'Sao Tomé-et-Principe' },
  { code: 'SN', name: 'Sénégal', dialingCode: '+221', legacyName: 'Sénégal' },
  { code: 'SC', name: 'Seychelles', dialingCode: '+248', legacyName: 'Seychelles' },
  { code: 'SL', name: 'Sierra Leone', dialingCode: '+232', legacyName: 'Sierra Leone' },
  { code: 'SO', name: 'Somalie', dialingCode: '+252', legacyName: 'Somalie' },
  { code: 'ZA', name: 'Afrique du Sud', dialingCode: '+27', legacyName: 'Afrique du Sud' },
  { code: 'SS', name: 'Soudan du Sud', dialingCode: '+211', legacyName: 'Soudan du Sud' },
  { code: 'SD', name: 'Soudan', dialingCode: '+249', legacyName: 'Soudan' },
  { code: 'TZ', name: 'Tanzanie', dialingCode: '+255', legacyName: 'Tanzanie' },
  { code: 'TG', name: 'Togo', dialingCode: '+228', legacyName: 'Togo' },
  { code: 'TN', name: 'Tunisie', dialingCode: '+216', legacyName: 'Tunisie' },
  { code: 'UG', name: 'Ouganda', dialingCode: '+256', legacyName: 'Ouganda' },
  { code: 'ZM', name: 'Zambie', dialingCode: '+260', legacyName: 'Zambie' },
  { code: 'ZW', name: 'Zimbabwe', dialingCode: '+263', legacyName: 'Zimbabwe' },
];

export const DEFAULT_COUNTRY_CODE = 'CG';
export const getCountry = (code: string | null | undefined) => COUNTRIES.find((country) => country.code === code) ?? COUNTRIES.find((country) => country.code === DEFAULT_COUNTRY_CODE)!;

const LOCAL_CURRENCY_BY_COUNTRY: Record<string, string> = {
  CG: 'XAF',
  CD: 'CDF',
  CM: 'XAF',
  CI: 'XOF',
  SN: 'XOF',
  BJ: 'XOF',
  BF: 'XOF',
  ML: 'XOF',
  NE: 'XOF',
  TG: 'XOF',
  GN: 'GNF',
};

export function getLocalCurrency(countryCode: string | null | undefined): string | null {
  return countryCode ? LOCAL_CURRENCY_BY_COUNTRY[countryCode.toUpperCase()] ?? null : null;
}

/** Drapeau Unicode déterministe, visible sur navigateur et dans l’application mobile. */
export function getCountryFlag(code: string): string {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalized)) return '🌍';
  return String.fromCodePoint(...Array.from(normalized, (letter) => 127397 + letter.charCodeAt(0)));
}
