import type { AccountType, BillingPeriod, ListingStatus, SubscriptionStatus } from '@/types/types';

export const SITE_NAME = 'Mozice';

export const ACCOUNT_TYPES: { value: AccountType; label: string; plural: string; path: string; icon: string }[] = [
  { value: 'hotel', label: 'Hôtel', plural: 'Hôtels', path: '/hotels', icon: 'hotel' },
  { value: 'apartment', label: 'Appartement', plural: 'Appartements', path: '/apartments', icon: 'home' },
  { value: 'restaurant', label: 'Restaurant', plural: 'Restaurants', path: '/restaurants', icon: 'utensils' },
  { value: 'car_rental', label: 'Location de voitures', plural: 'Voitures', path: '/cars', icon: 'car' },
];

export const CATEGORY_LABEL: Record<AccountType, string> = {
  hotel: 'Hôtel',
  apartment: 'Appartement',
  restaurant: 'Restaurant',
  car_rental: 'Location de voitures',
};

export function listingCategoryLabel(category: AccountType, apartmentVariant?: string | null, restaurantVariant?: string | null, simplePropertyType?: string | null): string {
  if (category === 'apartment') {
    if (apartmentVariant === 'simple') {
      const propertyLabels: Record<string, string> = { house: 'Maison', studio: 'Studio', office: 'Bureau' };
      return `Appartement simple${simplePropertyType ? ` · ${propertyLabels[simplePropertyType] ?? simplePropertyType}` : ''}`;
    }
    if (apartmentVariant === 'residential') return 'Appartement résidentiel';
  }
  if (category === 'restaurant' && restaurantVariant === 'bakery') return 'Pâtisserie';
  return CATEGORY_LABEL[category];
}

export const CATEGORY_PATH: Record<AccountType, string> = {
  hotel: '/hotels',
  apartment: '/apartments',
  restaurant: '/restaurants',
  car_rental: '/cars',
};

export const LISTING_STATUS_LABEL: Record<ListingStatus, string> = {
  draft: 'Brouillon',
  pending: 'En attente de validation',
  published: 'Publiée',
  rejected: 'Rejetée',
  suspended: 'Suspendue',
  expired: 'Expirée',
};

export const LISTING_STATUS_CLASS: Record<ListingStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  pending: 'bg-warning/15 text-warning',
  published: 'bg-primary/12 text-primary',
  rejected: 'bg-destructive/12 text-destructive',
  suspended: 'bg-muted text-muted-foreground',
  expired: 'bg-muted text-muted-foreground',
};

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  trial: "Essai gratuit",
  active: 'Actif',
  expired: 'Expiré',
  suspended: 'Suspendu',
  cancelled: 'Résilié',
};

export const BILLING_PERIOD_LABEL: Record<BillingPeriod, string> = {
  monthly: 'Mensuel',
  yearly: 'Annuel',
};

export const HOTEL_AMENITY_OPTIONS = [
  'Wi-Fi',
  'Climatisation',
  'Piscine',
  'Parking',
  'Restaurant',
  'Spa',
  'Salle de sport',
  'Petit-déjeuner',
  'Cuisine équipée',
  'Machine à laver',
  'Balcon',
  'Terrasse',
  'Bar',
  'Musique live',
  'GPS',
  'Bluetooth',
  'Caméra de recul',
  'Eau chaude',
  'Coffre-fort',
  'Minibar',
];

export const HOTEL_SERVICE_OPTIONS = [
  'Réception 24h',
  'Room service',
  'Blanchisserie',
  'Navette aéroport',
  'Salle de conférence',
  'Ménage quotidien',
  'Service continu',
];

export const APARTMENT_AMENITY_OPTIONS = [
  'Wi-Fi',
  'Climatisation',
  'Parking',
  'Cuisine équipée',
  'Machine à laver',
  'Balcon',
  'Terrasse',
  'Eau chaude',
  'Meublé',
  'Jardin',
  'Piscine',
];

export const APARTMENT_SERVICE_OPTIONS = [
  'Ménage hebdomadaire',
  'Eau et électricité inclus',
  'Gardiennage',
  'Maintenance',
  'Internet inclus',
  'Parking sécurisé',
];

export const TRANSMISSION_OPTIONS = ['Automatique', 'Manuelle'];

export const VEHICLE_BRAND_OPTIONS = [
  'Toyota',
  'Hyundai',
  'Kia',
  'Nissan',
  'Honda',
  'Volkswagen',
  'Peugeot',
  'Citroën',
  'Renault',
  'Dacia',
  'Mercedes-Benz',
  'BMW',
  'Audi',
  'Ford',
  'Chevrolet',
  'Mitsubishi',
  'Suzuki',
  'Mazda',
  'Lexus',
  'Land Rover',
  'Jeep',
  'Volvo',
  'Opel',
  'Skoda',
  'Fiat',
  'Isuzu',
  'Tesla',
  'BYD',
  'Chery',
  'Geely',
  'Great Wall',
  'MG',
];

export const FUEL_TYPE_OPTIONS = ['Essence', 'Diesel', 'Hybride', 'Électrique'];

export const VEHICLE_BODY_TYPE_OPTIONS = [
  'Berline',
  'SUV / 4x4',
  'Citadine',
  'Break',
  'Pick-up',
  'Minivan / Monospace',
  'Cabriolet',
  'Utilitaire',
];

export const VEHICLE_AMENITY_OPTIONS = [
  'Climatisation',
  'GPS',
  'Bluetooth',
  'Caméra de recul',
  'Sièges en cuir',
  'Toit ouvrant',
  'Régulateur de vitesse',
  'Capteurs de parking',
  'Apple CarPlay / Android Auto',
  'Chargeur USB',
];

export const VEHICLE_SERVICE_OPTIONS = [
  'Assurance tous risques',
  'Assistance 24h',
  'Kilométrage illimité',
  'Livraison à l’aéroport',
  'Livraison à domicile',
  'Chauffeur disponible',
  'Siège enfant',
  'Porte-vélo',
];

export const RENTAL_AVAILABILITY_LABEL: Record<string, string> = {
  available: 'Disponible',
  rented: 'En location',
  maintenance: 'En maintenance',
  on_request: 'Sur demande',
};

export const RENTAL_AVAILABILITY_CLASS: Record<string, string> = {
  available: 'bg-primary/12 text-primary',
  rented: 'bg-warning/15 text-warning',
  maintenance: 'bg-destructive/12 text-destructive',
  on_request: 'bg-muted text-muted-foreground',
};

export const RENTAL_ACCESS_CONDITION_OPTIONS = [
  'Le locataire doit être âgé d’au moins 21 ans, sauf conditions particulières définies par l’agence.',
  'Le locataire doit posséder un permis de conduire valide et adapté à la catégorie du véhicule.',
  'Le permis de conduire doit être détenu depuis au moins 2 ans.',
  'Le locataire doit présenter une pièce d’identité valide (carte nationale d’identité, passeport ou autre document accepté).',
  'L’agence se réserve le droit de refuser une location si les conditions de sécurité ou d’éligibilité ne sont pas remplies.',
];

export const SECRET_QUESTIONS = [
  'Quel est le nom de votre premier animal de compagnie ?',
  'Quelle est votre ville de naissance ?',
  'Quel est le nom de votre école primaire ?',
  'Quel est votre plat préféré ?',
  'Quel est le prénom de votre meilleur ami d’enfance ?',
];

export const SORT_OPTIONS = [
  { value: 'relevance', label: 'Pertinence' },
  { value: 'price_asc', label: 'Prix croissant' },
  { value: 'price_desc', label: 'Prix décroissant' },
  { value: 'popularity', label: 'Popularité' },
  { value: 'recent', label: 'Plus récentes' },
] as const;

export const PAGE_SIZE = 12;
