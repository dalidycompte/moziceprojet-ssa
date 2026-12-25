import type { AccountType } from '@/types/types';

/**
 * Génération locale (sans appel réseau) de descriptions d'annonce.
 * La proposition dépend du type de compte et des informations déjà saisies
 * dans le formulaire (titre, ville, quartier, équipements…). Chaque appel
 * renvoie une variante différente de la précédente.
 */

export interface DescriptionContext {
  category: AccountType;
  title?: string;
  city?: string;
  district?: string;
  bedrooms?: string;
  bathrooms?: string;
  seats?: string;
  amenities?: string[];
  services?: string[];
  vehicleBrand?: string;
  vehicleModel?: string;
  vehicleYear?: string;
  vehicleBodyType?: string;
  fuelType?: string;
  transmission?: string;
  withDriver?: boolean;
  priceDay?: string;
  priceNight?: string;
  priceSejour?: string;
  currency?: string;
  openingHours?: string;
}

const lastDescriptionByKey = new Map<string, string>();

function pick<T>(key: string, options: T[]): T {
  if (options.length === 1) return options[0];
  let next = options[Math.floor(Math.random() * options.length)];
  // Évite de reproposer exactement la même description deux fois de suite.
  let guard = 0;
  while (String(next) === lastDescriptionByKey.get(key) && guard < 8) {
    next = options[Math.floor(Math.random() * options.length)];
    guard += 1;
  }
  lastDescriptionByKey.set(key, String(next));
  return next;
}

function clean(value?: string): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

function joinFr(items: string[]): string {
  const list = items.map((item) => item.trim()).filter(Boolean);
  if (list.length === 0) return '';
  if (list.length === 1) return list[0];
  if (list.length === 2) return `${list[0]} et ${list[1]}`;
  return `${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}`;
}

function numberLabel(value?: string): string {
  const parsed = Number(clean(value).replace(',', '.'));
  return Number.isFinite(parsed) && parsed > 0 ? String(Math.round(parsed)) : '';
}

function placeLabel(ctx: DescriptionContext): string {
  const district = clean(ctx.district);
  const city = clean(ctx.city);
  if (district && city) return `${district}, ${city}`;
  return district || city;
}

function priceLabel(ctx: DescriptionContext): string {
  const currency = clean(ctx.currency) || 'XOF';
  const day = clean(ctx.priceDay);
  const night = clean(ctx.priceNight);
  const sejour = clean(ctx.priceSejour);
  if (day) return `à partir de ${day} ${currency} par jour`;
  if (night) return `à partir de ${night} ${currency} par nuit`;
  if (sejour) return `à partir de ${sejour} ${currency} par séjour`;
  return '';
}

function hotelDescription(ctx: DescriptionContext, key: string): string {
  const title = clean(ctx.title) || 'Notre hôtel';
  const place = placeLabel(ctx);
  const bedrooms = numberLabel(ctx.bedrooms);
  const bathrooms = numberLabel(ctx.bathrooms);
  const amenities = joinFr((ctx.amenities ?? []).slice(0, 4));
  const services = joinFr((ctx.services ?? []).slice(0, 3));
  const price = priceLabel(ctx);

  const variants = [
    `${title} vous accueille${place ? ` à ${place}` : ''} dans un cadre confortable et soigné, idéal pour un séjour d'affaires comme pour une escapade en famille.${bedrooms ? ` L'établissement propose ${bedrooms === '1' ? 'une chambre' : `${bedrooms} chambres`} lumineuse${bathrooms ? `s, avec ${bathrooms === '1' ? 'une salle de bain' : `${bathrooms} salles de bain`} équipée${bathrooms === '1' ? '' : 's'}` : ''}` : ''}${amenities ? ` Vous y trouverez : ${amenities}.` : ''}${services ? ` Côté services : ${services}.` : ''}${price ? ` Tarifs ${price}.` : ''} Réservez dès maintenant et profitez d'un accueil chaleureux dès votre arrivée.`,
    `Découvrez ${title}${place ? `, situé à ${place}` : ''} : un hôtel pensé pour votre repos, avec des espaces propres, calmes et fonctionnels.${amenities ? ` Parmi les équipements disponibles : ${amenities}.` : ''}${services ? ` Notre équipe vous propose aussi : ${services}.` : ''}${bedrooms ? ` Nous disposons de ${bedrooms} chambre${bedrooms === '1' ? '' : 's'} pour vous recevoir dans les meilleures conditions.` : ''}${price ? ` À partir de ${price}, offrez-vous une nuit agréable en toute simplicité.` : ''} Contactez-nous pour vérifier la disponibilité de vos dates.`,
    `${title} — votre adresse de confiance${place ? ` à ${place}` : ''}. Que vous veniez pour le travail ou pour vous détendre, vous apprécierez le confort de nos chambres et la qualité de notre accueil.${bathrooms ? ` Chaque espace de nuit est doté de ${bathrooms === '1' ? 'sa salle de bain' : `${bathrooms} salles de bain`} pratique${bathrooms === '1' ? '' : 's'}.` : ''}${amenities ? ` Équipements : ${amenities}.` : ''}${services ? ` Services inclus : ${services}.` : ''}${ctx.openingHours ? ` Ouvert : ${clean(ctx.openingHours)}.` : ''} Réservation rapide et réponse garantie.`,
  ];
  return pick(key, variants);
}

function apartmentDescription(ctx: DescriptionContext, key: string): string {
  const title = clean(ctx.title) || 'Cet appartement';
  const place = placeLabel(ctx);
  const bedrooms = numberLabel(ctx.bedrooms);
  const bathrooms = numberLabel(ctx.bathrooms);
  const amenities = joinFr((ctx.amenities ?? []).slice(0, 4));
  const services = joinFr((ctx.services ?? []).slice(0, 3));
  const price = priceLabel(ctx);
  const rooms = bedrooms
    ? `${bedrooms} chambre${bedrooms === '1' ? '' : 's'}${bathrooms ? ` et ${bathrooms} salle${bathrooms === '1' ? '' : 's'} de bain` : ''}`
    : '';

  const variants = [
    `${title}${place ? `, situé à ${place}` : ''}, est un logement confortable et bien équipé, parfait pour un séjour en famille, entre amis ou en déplacement professionnel.${rooms ? ` Il comprend ${rooms}, dans un espace lumineux et agréable à vivre.` : ''}${amenities ? ` Équipements : ${amenities}.` : ''}${services ? ` Inclus : ${services}.` : ''}${price ? ` Location ${price}.` : ''} Réservez vos dates dès maintenant.`,
    `Envie d'un pied-à-terre accueillant${place ? ` à ${place}` : ''} ? ${title} vous offre un cadre paisible avec tout le nécessaire au quotidien.${rooms ? ` Vous disposerez de ${rooms} pour votre confort.` : ''}${amenities ? ` Vous profiterez de : ${amenities}.` : ''}${services ? ` Et côté services : ${services}.` : ''}${price ? ` Séjour ${price}.` : ''} Un choix simple et pratique pour vos prochaines nuits.`,
    `${title} vous ouvre ses portes${place ? ` au cœur de ${place}` : ''}. Lumineux, propre et fonctionnel, il convient aussi bien aux courts séjours qu'aux locations plus longues.${bedrooms ? ` Avec ${bedrooms} chambre${bedrooms === '1' ? '' : 's'}${bathrooms ? ` et ${bathrooms} salle${bathrooms === '1' ? '' : 's'} de bain` : ''}, il accueille confortablement ses voyageurs.` : ''}${amenities ? ` À votre disposition : ${amenities}.` : ''}${services ? ` Services : ${services}.` : ''}${price ? ` Tarifs ${price}.` : ''} Écrivez-nous pour toute question ou réservation.`,
  ];
  return pick(key, variants);
}

function restaurantDescription(ctx: DescriptionContext, key: string): string {
  const title = clean(ctx.title) || 'Notre restaurant';
  const place = placeLabel(ctx);
  const amenities = joinFr((ctx.amenities ?? []).slice(0, 4));
  const services = joinFr((ctx.services ?? []).slice(0, 3));
  const hours = clean(ctx.openingHours);

  const variants = [
    `${title}${place ? `, à ${place}` : ''}, vous invite à découvrir une cuisine généreuse et savoureuse, préparée avec des produits frais.${amenities ? ` Sur place : ${amenities}.` : ''}${services ? ` Nous vous proposons aussi : ${services}.` : ''}${hours ? ` Horaires : ${hours}.` : ''} Que ce soit pour un déjeuner en famille, un dîner entre amis ou une occasion spéciale, notre équipe vous accueille avec le sourire. Pensez à réserver votre table.`,
    `Bienvenue chez ${title}${place ? ` (${place})` : ''} ! Au menu : des plats faits maison, des spécialités locales et des recettes gourmandes pour tous les goûts.${amenities ? ` Notre espace vous offre : ${amenities}.` : ''}${services ? ` Services disponibles : ${services}.` : ''}${hours ? ` Nous sommes ouverts : ${hours}.` : ''} Venez partager un moment convivial et découvrir nos saveurs dès aujourd'hui.`,
    `${title} fait la part belle aux saveurs${place ? `, au cœur de ${place}` : ''}. Chaque plat est préparé avec soin pour vous offrir une expérience gourmande et authentique.${services ? ` À retrouver chez nous : ${services}.` : ''}${amenities ? ` Ambiance et équipements : ${amenities}.` : ''}${hours ? ` Ouvert ${hours}.` : ''} Groupes, familles et amateurs de bonne cuisine sont les bienvenus — réservez sans attendre.`,
  ];
  return pick(key, variants);
}

function carRentalDescription(ctx: DescriptionContext, key: string): string {
  const brand = clean(ctx.vehicleBrand);
  const model = clean(ctx.vehicleModel);
  const year = clean(ctx.vehicleYear);
  const body = clean(ctx.vehicleBodyType);
  const fuel = clean(ctx.fuelType);
  const transmission = clean(ctx.transmission);
  const seats = numberLabel(ctx.seats);
  const title = clean(ctx.title);
  const place = clean(ctx.city);
  const amenities = joinFr((ctx.amenities ?? []).slice(0, 4));
  const services = joinFr((ctx.services ?? []).slice(0, 3));
  const price = priceLabel(ctx);
  const vehicle = [brand, model].filter(Boolean).join(' ') || title || 'Ce véhicule';
  const specs = [
    year ? `année ${year}` : '',
    body ? body.toLowerCase() : '',
    fuel ? `carburant ${fuel.toLowerCase()}` : '',
    transmission ? `boîte ${transmission.toLowerCase()}` : '',
    seats ? `${seats} places` : '',
  ].filter(Boolean);

  const variants = [
    `Louez ${vehicle}${specs.length ? ` (${specs.join(', ')})` : ''}${place ? ` à ${place}` : ''}. Ce véhicule bien entretenu est idéal pour vos déplacements en ville comme pour vos longs trajets.${amenities ? ` Équipements à bord : ${amenities}.` : ''}${services ? ` Services inclus : ${services}.` : ''}${ctx.withDriver ? ' Option chauffeur disponible sur demande.' : ''}${price ? ` Location ${price}.` : ''} Réservez dès maintenant, prise en main rapide et accompagnement personnalisé.`,
    `${vehicle}${specs.length ? ` — ${specs.join(', ')}` : ''} : une location simple et fiable${place ? ` à ${place}` : ''}. Profitez d'un véhicule propre, confortable et prêt à partir dès votre arrivée.${amenities ? ` À bord, vous trouverez : ${amenities}.` : ''}${services ? ` Nous proposons aussi : ${services}.` : ''}${ctx.withDriver ? ' Chauffeur disponible en supplément.' : ''}${price ? ` Tarifs ${price}.` : ''} Contactez l'agence pour vos dates et vos besoins.`,
    `Pour vos trajets au quotidien ou vos escapades, ${vehicle} est disponible à la location${place ? ` à ${place}` : ''}.${specs.length ? ` Caractéristiques : ${specs.join(', ')}.` : ''}${amenities ? ` Équipements : ${amenities}.` : ''}${services ? ` Services : ${services}.` : ''}${ctx.withDriver ? ' Vous pouvez également opter pour la location avec chauffeur.' : ''}${price ? ` À partir de ${price} — demandez votre devis.` : ''} Réponse rapide et véhicule remis en excellent état.`,
  ];
  return pick(key, variants);
}

/**
 * Génère une description d'annonce selon le type de compte.
 * Chaque appel produit une variante différente (utile au bouton « régénérer »).
 */
export function generateListingDescription(ctx: DescriptionContext): string {
  const key = `${ctx.category}:${clean(ctx.title).toLowerCase()}`;
  switch (ctx.category) {
    case 'apartment':
      return apartmentDescription(ctx, key);
    case 'restaurant':
      return restaurantDescription(ctx, key);
    case 'car_rental':
      return carRentalDescription(ctx, key);
    case 'hotel':
    default:
      return hotelDescription(ctx, key);
  }
}
