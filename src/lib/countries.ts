export interface CountryOption {
  code: string;
  name: string;
  dialingCode: string;
  legacyName: string;
  /** Fuseau horaire IANA principal du pays (affichage des dates locales). */
  timeZone: string;
}

/** Référentiel ISO 3166-1 des pays africains desservis par Mozice. */
export const COUNTRIES: CountryOption[] = [
  { code: 'DZ', name: 'Algérie', dialingCode: '+213', timeZone: 'Africa/Algiers', legacyName: 'Algérie' },
  { code: 'AO', name: 'Angola', dialingCode: '+244', timeZone: 'Africa/Luanda', legacyName: 'Angola' },
  { code: 'BJ', name: 'Bénin', dialingCode: '+229', timeZone: 'Africa/Porto-Novo', legacyName: 'Bénin' },
  { code: 'BW', name: 'Botswana', dialingCode: '+267', timeZone: 'Africa/Gaborone', legacyName: 'Botswana' },
  { code: 'BF', name: 'Burkina Faso', dialingCode: '+226', timeZone: 'Africa/Ouagadougou', legacyName: 'Burkina Faso' },
  { code: 'BI', name: 'Burundi', dialingCode: '+257', timeZone: 'Africa/Bujumbura', legacyName: 'Burundi' },
  { code: 'CM', name: 'Cameroun', dialingCode: '+237', timeZone: 'Africa/Douala', legacyName: 'Cameroun' },
  { code: 'CV', name: 'Cap-Vert', dialingCode: '+238', timeZone: 'Atlantic/Cape_Verde', legacyName: 'Cap-Vert' },
  { code: 'CF', name: 'République centrafricaine', dialingCode: '+236', timeZone: 'Africa/Bangui', legacyName: 'République centrafricaine' },
  { code: 'KM', name: 'Comores', dialingCode: '+269', timeZone: 'Indian/Comoro', legacyName: 'Comores' },
  { code: 'CG', name: 'République du Congo', dialingCode: '+242', timeZone: 'Africa/Brazzaville', legacyName: 'Congo' },
  { code: 'CD', name: 'République démocratique du Congo', dialingCode: '+243', timeZone: 'Africa/Kinshasa', legacyName: 'RD Congo' },
  { code: 'CI', name: "Côte d’Ivoire", dialingCode: '+225', timeZone: 'Africa/Abidjan', legacyName: "Côte d'Ivoire" },
  { code: 'DJ', name: 'Djibouti', dialingCode: '+253', timeZone: 'Africa/Djibouti', legacyName: 'Djibouti' },
  { code: 'EG', name: 'Égypte', dialingCode: '+20', timeZone: 'Africa/Cairo', legacyName: 'Égypte' },
  { code: 'GQ', name: 'Guinée équatoriale', dialingCode: '+240', timeZone: 'Africa/Malabo', legacyName: 'Guinée équatoriale' },
  { code: 'ER', name: 'Érythrée', dialingCode: '+291', timeZone: 'Africa/Asmara', legacyName: 'Érythrée' },
  { code: 'SZ', name: 'Eswatini', dialingCode: '+268', timeZone: 'Africa/Mbabane', legacyName: 'Eswatini' },
  { code: 'ET', name: 'Éthiopie', dialingCode: '+251', timeZone: 'Africa/Addis_Ababa', legacyName: 'Éthiopie' },
  { code: 'GA', name: 'Gabon', dialingCode: '+241', timeZone: 'Africa/Libreville', legacyName: 'Gabon' },
  { code: 'GM', name: 'Gambie', dialingCode: '+220', timeZone: 'Africa/Banjul', legacyName: 'Gambie' },
  { code: 'GH', name: 'Ghana', dialingCode: '+233', timeZone: 'Africa/Accra', legacyName: 'Ghana' },
  { code: 'GN', name: 'Guinée', dialingCode: '+224', timeZone: 'Africa/Conakry', legacyName: 'Guinée' },
  { code: 'GW', name: 'Guinée-Bissau', dialingCode: '+245', timeZone: 'Africa/Bissau', legacyName: 'Guinée-Bissau' },
  { code: 'KE', name: 'Kenya', dialingCode: '+254', timeZone: 'Africa/Nairobi', legacyName: 'Kenya' },
  { code: 'LS', name: 'Lesotho', dialingCode: '+266', timeZone: 'Africa/Maseru', legacyName: 'Lesotho' },
  { code: 'LR', name: 'Libéria', dialingCode: '+231', timeZone: 'Africa/Monrovia', legacyName: 'Libéria' },
  { code: 'LY', name: 'Libye', dialingCode: '+218', timeZone: 'Africa/Tripoli', legacyName: 'Libye' },
  { code: 'MG', name: 'Madagascar', dialingCode: '+261', timeZone: 'Indian/Antananarivo', legacyName: 'Madagascar' },
  { code: 'MW', name: 'Malawi', dialingCode: '+265', timeZone: 'Africa/Blantyre', legacyName: 'Malawi' },
  { code: 'ML', name: 'Mali', dialingCode: '+223', timeZone: 'Africa/Bamako', legacyName: 'Mali' },
  { code: 'MR', name: 'Mauritanie', dialingCode: '+222', timeZone: 'Africa/Nouakchott', legacyName: 'Mauritanie' },
  { code: 'MU', name: 'Maurice', dialingCode: '+230', timeZone: 'Indian/Mauritius', legacyName: 'Maurice' },
  { code: 'MA', name: 'Maroc', dialingCode: '+212', timeZone: 'Africa/Casablanca', legacyName: 'Maroc' },
  { code: 'MZ', name: 'Mozambique', dialingCode: '+258', timeZone: 'Africa/Maputo', legacyName: 'Mozambique' },
  { code: 'NA', name: 'Namibie', dialingCode: '+264', timeZone: 'Africa/Windhoek', legacyName: 'Namibie' },
  { code: 'NE', name: 'Niger', dialingCode: '+227', timeZone: 'Africa/Niamey', legacyName: 'Niger' },
  { code: 'NG', name: 'Nigéria', dialingCode: '+234', timeZone: 'Africa/Lagos', legacyName: 'Nigéria' },
  { code: 'RW', name: 'Rwanda', dialingCode: '+250', timeZone: 'Africa/Kigali', legacyName: 'Rwanda' },
  { code: 'ST', name: 'Sao Tomé-et-Principe', dialingCode: '+239', timeZone: 'Africa/Sao_Tome', legacyName: 'Sao Tomé-et-Principe' },
  { code: 'SN', name: 'Sénégal', dialingCode: '+221', timeZone: 'Africa/Dakar', legacyName: 'Sénégal' },
  { code: 'SC', name: 'Seychelles', dialingCode: '+248', timeZone: 'Indian/Mahe', legacyName: 'Seychelles' },
  { code: 'SL', name: 'Sierra Leone', dialingCode: '+232', timeZone: 'Africa/Freetown', legacyName: 'Sierra Leone' },
  { code: 'SO', name: 'Somalie', dialingCode: '+252', timeZone: 'Africa/Mogadishu', legacyName: 'Somalie' },
  { code: 'ZA', name: 'Afrique du Sud', dialingCode: '+27', timeZone: 'Africa/Johannesburg', legacyName: 'Afrique du Sud' },
  { code: 'SS', name: 'Soudan du Sud', dialingCode: '+211', timeZone: 'Africa/Juba', legacyName: 'Soudan du Sud' },
  { code: 'SD', name: 'Soudan', dialingCode: '+249', timeZone: 'Africa/Khartoum', legacyName: 'Soudan' },
  { code: 'TZ', name: 'Tanzanie', dialingCode: '+255', timeZone: 'Africa/Dar_es_Salaam', legacyName: 'Tanzanie' },
  { code: 'TG', name: 'Togo', dialingCode: '+228', timeZone: 'Africa/Lome', legacyName: 'Togo' },
  { code: 'TN', name: 'Tunisie', dialingCode: '+216', timeZone: 'Africa/Tunis', legacyName: 'Tunisie' },
  { code: 'UG', name: 'Ouganda', dialingCode: '+256', timeZone: 'Africa/Kampala', legacyName: 'Ouganda' },
  { code: 'ZM', name: 'Zambie', dialingCode: '+260', timeZone: 'Africa/Lusaka', legacyName: 'Zambie' },
  { code: 'ZW', name: 'Zimbabwe', dialingCode: '+263', timeZone: 'Africa/Harare', legacyName: 'Zimbabwe' },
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

/**
 * Chemin de l’image du drapeau d’un pays (PNG embarqué dans public/flags).
 * À utiliser plutôt que l’emoji Unicode : Windows et plusieurs navigateurs
 * desktop ne composent pas les emojis régionaux et affichent les lettres du
 * code pays au lieu du drapeau. L’image s’affiche donc partout de façon
 * identique, y compris hors ligne dans l’application Android.
 */
export function getCountryFlagSrc(code: string): string | null {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalized)) return null;
  return `${import.meta.env.BASE_URL}flags/${normalized.toLowerCase()}.png`;
}

/**
 * Fuseau horaire IANA associé à un code pays ISO.
 * Sert à afficher les dates/heures (fin d'abonnement, etc.) dans l'heure
 * locale du pays de l'utilisateur. Repli sur le fuseau du navigateur si le
 * pays est inconnu (cf. formatSubscriptionEnd).
 */
export function getCountryTimeZone(code: string | null | undefined): string | null {
  if (!code) return null;
  return COUNTRIES.find((country) => country.code === code.toUpperCase())?.timeZone ?? null;
}
