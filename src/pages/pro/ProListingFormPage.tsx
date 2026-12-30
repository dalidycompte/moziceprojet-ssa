import { AlertCircle, ArrowLeft, Loader2, LocateFixed, MapPin, Pencil, Plus, Save, Sparkles, Trash2, UtensilsCrossed } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { DraftIndicator } from '@/components/common/DraftIndicator';
import { EmptyState } from '@/components/common/EmptyState';
import { ImageUploader } from '@/components/common/ImageUploader';
import { VideoUploader } from '@/components/common/VideoUploader';
import { type CarRentalFormState, CarRentalListingForm } from '@/components/pro/CarRentalListingForm';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { readDraft, useFormDraft } from '@/hooks/use-form-draft';
import { useGeolocation } from '@/hooks/use-geolocation';
import {
  ACCOUNT_TYPES,
  APARTMENT_AMENITY_OPTIONS,
  APARTMENT_SERVICE_OPTIONS,
  CATEGORY_LABEL,
  HOTEL_AMENITY_OPTIONS,
  HOTEL_SERVICE_OPTIONS,
} from '@/lib/constants';
import { getLocalCurrency } from '@/lib/countries';
import { generateListingDescription } from '@/lib/description-generator';
import { parseAgencyFee } from '@/lib/parse-agency-fee';
import { cn } from '@/lib/utils';
import {
  createDish,
  createListing,
  deleteDish,
  fetchCities,
  fetchDishes,
  fetchListingById,
  fetchListingImages,
  fetchMyBusiness,
  replaceListingImages,
  updateDish,
  updateListing,
} from '@/services/api';
import type { AccountType, Business, Dish, Listing } from '@/types/types';

interface FormState {
  title: string;
  category: AccountType;
  description: string;
  videoUrl: string;
  city: string;
  district: string;
  street: string;
  address: string;
  phone: string;
  whatsapp: string;
  latitude: string;
  longitude: string;
  priceHour: string;
  priceDay: string;
  priceNight: string;
  priceWeek: string;
  priceMonth: string;
  priceSejour: string;
  currency: string;
  bedrooms: string;
  bathrooms: string;
  livingRooms: string;
  depositMonths: string;
  agencyFee: string;
  apartmentVariant: 'residential' | 'simple' | '';
  simplePropertyType: 'house' | 'studio' | 'office' | '';
  restaurantVariant: 'restaurant' | 'bakery' | '';
  seats: string;
  amenities: string[];
  services: string[];
  conditions: string;
  openingHours: string;
  vehicleBrand: string;
  vehicleModel: string;
  vehicleYear: string;
  vehicleBodyType: string;
  fuelType: string;
  rentalAvailability: string;
  transmission: string;
  withDriver: boolean;
  driverPrice: string;
  isActive: boolean;
}

interface DishDraft {
  id?: string;
  name: string;
  category: string;
  description: string;
  price: string;
  imageUrl: string;
}

const EMPTY_FORM: FormState = {
  title: '',
  category: 'hotel',
  description: '',
  videoUrl: '',
  city: '',
  district: '',
  street: '',
  address: '',
  phone: '',
  whatsapp: '',
  latitude: '',
  longitude: '',
  priceHour: '',
  priceDay: '',
  priceNight: '',
  priceWeek: '',
  priceMonth: '',
  priceSejour: '',
  currency: 'XOF',
  bedrooms: '',
  bathrooms: '',
  livingRooms: '',
  depositMonths: '',
  agencyFee: '',
  apartmentVariant: '',
  simplePropertyType: '',
  restaurantVariant: '',
  seats: '',
  amenities: [],
  services: [],
  conditions: '',
  openingHours: '',
  vehicleBrand: '',
  vehicleModel: '',
  vehicleYear: '',
  vehicleBodyType: '',
  fuelType: '',
  rentalAvailability: 'available',
  transmission: '',
  withDriver: false,
  driverPrice: '',
  isActive: true,
};

const EMPTY_DISH: DishDraft = { name: '', category: '', description: '', price: '', imageUrl: '' };

const DRIVER_LINE = /^supplément chauffeur\s*:\s*([\d\s.,]+)/i;

function splitDriverPrice(conditions: string | null): { text: string; price: string } {
  const lines = (conditions ?? '').split('\n');
  let price = '';
  const kept = lines.filter((line) => {
    const match = line.trim().match(DRIVER_LINE);
    if (match) {
      price = match[1].replace(/[^\d]/g, '');
      return false;
    }
    return true;
  });
  return { text: kept.join('\n').trim(), price };
}

function toNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function toInt(value: string): number | null {
  const parsed = toNumber(value);
  return parsed === null ? null : Math.round(parsed);
}

function fromListing(listing: Listing): FormState {
  const conditions = splitDriverPrice(listing.conditions);
  return {
    title: listing.title ?? '',
    category: listing.category,
    description: listing.description ?? '',
    city: listing.city ?? '',
    district: listing.district ?? '',
    street: listing.street ?? '',
    address: listing.address ?? '',
    phone: listing.phone ?? '',
    whatsapp: listing.whatsapp ?? '',
    latitude: listing.latitude === null ? '' : String(listing.latitude),
    longitude: listing.longitude === null ? '' : String(listing.longitude),
    priceHour: listing.price_hour === null ? '' : String(listing.price_hour),
    priceDay: listing.price_day === null ? '' : String(listing.price_day),
    videoUrl: listing.video_url ?? '',
    priceNight: listing.price_night === null ? '' : String(listing.price_night),
    priceWeek: listing.price_week === null ? '' : String(listing.price_week),
    priceMonth: listing.price_month === null ? '' : String(listing.price_month),
    priceSejour: listing.price_sejour === null ? '' : String(listing.price_sejour),
    currency: listing.currency || 'XOF',
    bedrooms: listing.bedrooms === null ? '' : String(listing.bedrooms),
    bathrooms: listing.bathrooms === null ? '' : String(listing.bathrooms),
    livingRooms: listing.living_rooms === null ? '' : String(listing.living_rooms),
    depositMonths: listing.deposit_months === null ? '' : String(listing.deposit_months),
    agencyFee: listing.agency_fee === null ? '' : String(listing.agency_fee),
    apartmentVariant: (listing.apartment_variant as FormState['apartmentVariant']) ?? (listing.category === 'apartment' ? 'residential' : ''),
    simplePropertyType: (listing.simple_property_type as FormState['simplePropertyType']) ?? '',
    restaurantVariant: (listing.restaurant_variant as FormState['restaurantVariant']) ?? (listing.category === 'restaurant' ? 'restaurant' : ''),
    seats: listing.seats === null ? '' : String(listing.seats),
    amenities: Array.isArray(listing.amenities) ? listing.amenities : [],
    services: Array.isArray(listing.services) ? listing.services : [],
    conditions: conditions.text,
    openingHours: listing.opening_hours ?? '',
    vehicleBrand: listing.vehicle_brand ?? '',
    vehicleModel: listing.vehicle_model ?? '',
    vehicleYear: listing.vehicle_year === null ? '' : String(listing.vehicle_year),
    vehicleBodyType: listing.vehicle_body_type ?? '',
    fuelType: listing.fuel_type ?? '',
    rentalAvailability: listing.rental_availability ?? 'available',
    transmission: listing.transmission ?? '',
    withDriver: Boolean(listing.with_driver),
    driverPrice: conditions.price,
    isActive: listing.status === 'published' || listing.status === 'pending',
  };
}

function toCarRentalForm(form: FormState): CarRentalFormState {
  return {
    vehicleBrand: form.vehicleBrand,
    vehicleModel: form.vehicleModel,
    vehicleYear: form.vehicleYear,
    vehicleBodyType: form.vehicleBodyType,
    fuelType: form.fuelType,
    transmission: form.transmission,
    seats: form.seats,
    priceHour: form.priceHour,
    priceDay: form.priceDay,
    priceWeek: form.priceWeek,
    withDriver: form.withDriver,
    driverPrice: form.driverPrice,
    rentalAvailability: form.rentalAvailability,
    amenities: form.amenities,
    services: form.services,
    conditions: form.conditions,
  };
}

const COUNT_OPTIONS = Array.from({ length: 11 }, (_, index) => String(index));
const DEPOSIT_OPTIONS = Array.from({ length: 10 }, (_, index) => String(index + 1));

function ChipGroup({
  options,
  selected,
  onToggle,
}: {
  options: string[];
  selected: string[];
  onToggle: (option: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            onClick={() => onToggle(option)}
            aria-pressed={active}
            className={cn(
              'rounded-full border px-3 py-1 text-xs transition-colors',
              active
                ? 'border-primary bg-primary/10 font-medium text-primary'
                : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
            )}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}

export default function ProListingFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile, isAdmin } = useAuth();
  const isEdit = Boolean(id);

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [images, setImages] = useState<string[]>([]);
  const [dishDrafts, setDishDrafts] = useState<DishDraft[]>([]);
  const [removedDishIds, setRemovedDishIds] = useState<string[]>([]);
  const [business, setBusiness] = useState<Business | null>(null);
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dishDialogOpen, setDishDialogOpen] = useState(false);
  const [dishIndex, setDishIndex] = useState<number | null>(null);
  const [dishForm, setDishForm] = useState<DishDraft>(EMPTY_DISH);
  const [dishError, setDishError] = useState<string | null>(null);
  const geo = useGeolocation();

  const draftKey = isEdit && id ? `listing-${id}` : 'listing-new';
  const [draftChecked, setDraftChecked] = useState(false);
  const draftValue = useMemo(() => ({ form, images, dishDrafts }), [form, images, dishDrafts]);
  const draft = useFormDraft(draftKey, draftValue, { enabled: !loading });

  /* Restauration du brouillon local pour une nouvelle annonce. */
  useEffect(() => {
    if (loading || isEdit || draftChecked) return;
    setDraftChecked(true);
    const stored = readDraft<{ form: FormState; images: string[]; dishDrafts: DishDraft[] }>(draftKey);
    if (!stored?.value?.form) return;
    const lockedCategory = business?.account_type ?? profile?.account_type;
    setForm((current) => ({ ...current, ...stored.value.form, ...(!isAdmin && lockedCategory ? { category: lockedCategory } : {}) }));
    if (Array.isArray(stored.value.images)) setImages(stored.value.images);
    if (Array.isArray(stored.value.dishDrafts)) setDishDrafts(stored.value.dishDrafts);
    toast.success('Brouillon restauré : vous reprenez votre saisie là où vous l’aviez laissée.');
  }, [loading, isEdit, draftChecked, draftKey, isAdmin]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setNotFound(false);
    try {
      const [biz, cityRows] = await Promise.all([fetchMyBusiness(user.id), fetchCities(profile?.country_code ?? undefined)]);
      setBusiness(biz);
      setCities(Array.isArray(cityRows) ? cityRows : []);

      if (id) {
        const listing = await fetchListingById(id);
        if (!listing || listing.owner_id !== user.id) {
          setNotFound(true);
          return;
        }
        setForm(fromListing(listing));
        const [imageRows, dishRows] = await Promise.all([
          fetchListingImages(id),
          listing.category === 'restaurant' ? fetchDishes(id) : Promise.resolve<Dish[]>([]),
        ]);
        setImages((Array.isArray(imageRows) ? imageRows : []).map((image) => image.url));
        setDishDrafts(
          (Array.isArray(dishRows) ? dishRows : []).map((dish) => ({
            id: dish.id,
            name: dish.name,
            category: dish.category,
            description: dish.description ?? '',
            price: String(dish.price ?? ''),
            imageUrl: dish.image_url ?? '',
          })),
        );
      } else {
        // Brouillon local d'une nouvelle annonce : il prime sur les valeurs
        // par défaut du profil. On le lit AVANT toute réinitialisation, sinon
        // l'utilisateur qui revient sur l'app (bascule d'application,
        // actualisation, reconnexion) perdait tout ce qu'il avait saisi.
        const stored = readDraft<{ form: FormState; images: string[]; dishDrafts: DishDraft[] }>(draftKey);
        if (stored?.value?.form) {
          const lockedCategory = biz?.account_type ?? profile?.account_type;
          setForm((current) => ({ ...EMPTY_FORM, ...current, ...stored.value.form, ...(!isAdmin && lockedCategory ? { category: lockedCategory } : {}) }));
          if (Array.isArray(stored.value.images)) setImages(stored.value.images);
          if (Array.isArray(stored.value.dishDrafts)) setDishDrafts(stored.value.dishDrafts);
          setDraftChecked(true);
        } else {
        const category = biz?.account_type ?? profile?.account_type ?? 'hotel';
        setForm({
          ...EMPTY_FORM,
          category,
          phone: biz?.phone ?? profile?.phone ?? '',
          whatsapp: biz?.whatsapp ?? '',
          city: biz?.city ?? profile?.city ?? '',
          district: biz?.district ?? '',
          street: biz?.street ?? '',
          address: biz?.address ?? '',
          latitude: biz?.latitude === null || biz?.latitude === undefined ? '' : String(biz.latitude),
          longitude: biz?.longitude === null || biz?.longitude === undefined ? '' : String(biz.longitude),
          openingHours: biz?.opening_hours ?? '',
          currency: getLocalCurrency(profile?.country_code ?? biz?.country_code ?? 'CG') ?? 'XAF',
        });
        }
      }
    } catch (err) {
      toast.error(`Chargement impossible : ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, [user, id, draftKey, profile?.account_type, profile?.phone, profile?.city, profile?.country_code, isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const detectedCurrency = getLocalCurrency(profile?.country_code ?? business?.country_code ?? 'CG') ?? 'XAF';
    setForm((current) => (current.currency === detectedCurrency ? current : { ...current, currency: detectedCurrency }));
  }, [profile?.country_code, business?.country_code]);

  useEffect(() => {
    if (!geo.position) return;
    setForm((current) => ({
      ...current,
      latitude: String(geo.position?.latitude ?? ''),
      longitude: String(geo.position?.longitude ?? ''),
    }));
  }, [geo.position]);

  /* Nouvelle annonce : on demande l'autorisation de géolocalisation dès l'ouverture. */
  useEffect(() => {
    if (isEdit) return;
    geo.request();
  }, [isEdit, geo.request]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const toggleIn = (key: 'amenities' | 'services', option: string) => {
    setForm((current) => {
      const list = current[key];
      return {
        ...current,
        [key]: list.includes(option) ? list.filter((item) => item !== option) : [...list, option],
      };
    });
  };

  const categoryLocked = !isAdmin && Boolean(business?.account_type ?? profile?.account_type);
  const isLodging = form.category === 'hotel' || form.category === 'apartment';
  const isRestaurant = form.category === 'restaurant';
  const isSimpleApartment = isLodging && form.category === 'apartment' && form.apartmentVariant === 'simple';
  const isCarRental = form.category === 'car_rental';

  const priceFields = useMemo(
    () =>
      [
        { key: 'priceHour' as const, label: 'Prix par heure' },
        { key: 'priceDay' as const, label: 'Prix par jour' },
        { key: 'priceNight' as const, label: 'Prix par nuitée' },
        { key: 'priceWeek' as const, label: 'Prix par semaine' },
        { key: 'priceMonth' as const, label: 'Prix par mois' },
        { key: 'priceSejour' as const, label: 'Prix par séjour' },
      ] satisfies { key: keyof FormState; label: string }[],
    [],
  );

  const openAddDish = () => {
    setDishForm(EMPTY_DISH);
    setDishIndex(null);
    setDishError(null);
    setDishDialogOpen(true);
  };

  const openEditDish = (index: number) => {
    setDishForm(dishDrafts[index]);
    setDishIndex(index);
    setDishError(null);
    setDishDialogOpen(true);
  };

  const saveDishDraft = () => {
    if (!dishForm.name.trim()) {
      setDishError('Le nom du plat est obligatoire.');
      return;
    }
    if (!dishForm.price.trim() || toNumber(dishForm.price) === null) {
      setDishError('Indiquez un prix valide.');
      return;
    }
    setDishDrafts((current) => {
      if (dishIndex === null) return [...current, dishForm];
      return current.map((dish, index) => (index === dishIndex ? dishForm : dish));
    });
    setDishDialogOpen(false);
  };

  const removeDishDraft = (index: number) => {
    const target = dishDrafts[index];
    if (target?.id) setRemovedDishIds((current) => [...current, target.id as string]);
    setDishDrafts((current) => current.filter((_, position) => position !== index));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;

    const nextErrors: Record<string, string> = {};
    if (!form.title.trim()) nextErrors.title = 'Le titre est obligatoire.';
    if (!form.description.trim()) nextErrors.description = 'La description est obligatoire.';
    if (!form.city) nextErrors.city = 'La ville est obligatoire.';
    const hasPrice = priceFields.some((field) => String(form[field.key]).trim() !== '');
    if (!isRestaurant && !isSimpleApartment && !hasPrice) nextErrors.price = 'Renseignez au moins un tarif.';
    if (isSimpleApartment) {
      if (!form.simplePropertyType) nextErrors.simplePropertyType = 'Choisissez le type de bien.';
      if (!form.amenities.includes('Douche intérieure') && !form.amenities.includes('Douche extérieure')) {
        nextErrors.shower = 'Choisissez une douche intérieure ou extérieure.';
      }
      if (!form.depositMonths) nextErrors.depositMonths = 'Choisissez le nombre de mois de caution.';
      if (toNumber(form.priceMonth) === null || toNumber(form.priceMonth)! < 0) nextErrors.priceMonth = 'Indiquez un loyer mensuel valide.';
      if (toInt(form.bedrooms) === null || toInt(form.bedrooms)! < 0) nextErrors.bedrooms = 'Choisissez le nombre de chambres.';
      if (toInt(form.bathrooms) === null || toInt(form.bathrooms)! < 0) nextErrors.bathrooms = 'Choisissez le nombre de douches.';
      if (form.agencyFee.trim() && parseAgencyFee(form.agencyFee) === null) {
        nextErrors.agencyFee = 'Saisissez un montant valide, en chiffres ou en toutes lettres (ex. 50 000 FCFA ou cinquante mille FCFA).';
      }
    }
    if (!isSimpleApartment && (!form.latitude.trim() || !form.longitude.trim())) {
      nextErrors.location = 'Capturez la position de votre établissement avant de publier.';
    }
    if (isCarRental) {
      if (!form.vehicleBrand.trim()) nextErrors.vehicleBrand = 'La marque du véhicule est obligatoire.';
      if (!form.vehicleModel.trim()) nextErrors.vehicleModel = 'Le modèle du véhicule est obligatoire.';
      const year = toInt(form.vehicleYear);
      if (year === null || year < 1950 || year > 2100) {
        nextErrors.vehicleYear = 'Indiquez une année valide (1950 à 2100).';
      }
      const seats = toInt(form.seats);
      if (seats === null || seats < 1 || seats > 60) {
        nextErrors.seats = 'Indiquez un nombre de places valide (1 à 60).';
      }
      const hasRentalPrice =
        String(form.priceHour).trim() !== '' ||
        String(form.priceDay).trim() !== '' ||
        String(form.priceWeek).trim() !== '';
      if (!hasRentalPrice) {
        nextErrors.price = 'Renseignez au moins un tarif de location : par heure, par jour ou par semaine.';
      }
    }
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      toast.error('Veuillez corriger les champs signalés.');
      return;
    }
    if (!business) {
      toast.error(isCarRental ? 'Complétez d’abord la fiche de votre agence avant d’ajouter un véhicule.' : 'Complétez d’abord votre profil professionnel avant de publier une annonce.');
      return;
    }

    setSaving(true);
    try {
      const driverLine =
        isCarRental && form.withDriver && form.driverPrice.trim()
          ? `Supplément chauffeur : ${form.driverPrice.trim()} ${form.currency} / jour`
          : '';
      const conditions = [form.conditions.trim(), driverLine].filter(Boolean).join('\n');

      const payload = {
        business_id: business.id,
        owner_id: user.id,
        title: form.title.trim(),
        category: form.category,
        description: form.description.trim(),
        video_url: form.videoUrl.trim() || null,
        city: form.city.trim() || null,
        ...(id ? {} : { country_code: profile?.country_code ?? 'CG' }),
        district: form.district || null,
        street: form.street.trim() || null,
        address: form.address.trim() || null,
        phone: form.phone.trim() || null,
        whatsapp: form.whatsapp.trim() || null,
        latitude: toNumber(form.latitude),
        longitude: toNumber(form.longitude),
        price_hour: isSimpleApartment ? null : toNumber(form.priceHour),
        price_day: isSimpleApartment ? null : toNumber(form.priceDay),
        price_night: isSimpleApartment || isCarRental ? null : toNumber(form.priceNight),
        price_week: isSimpleApartment ? null : toNumber(form.priceWeek),
        price_month: isCarRental ? null : toNumber(form.priceMonth),
        price_sejour: isSimpleApartment || isCarRental ? null : toNumber(form.priceSejour),
        currency: form.currency,
        bedrooms: isLodging ? toInt(form.bedrooms) : null,
        bathrooms: isLodging ? toInt(form.bathrooms) : null,
        living_rooms: isSimpleApartment ? toInt(form.livingRooms) : null,
        deposit_months: isSimpleApartment ? toInt(form.depositMonths) : null,
        agency_fee: isSimpleApartment ? parseAgencyFee(form.agencyFee) : null,
        apartment_variant: isLodging ? (form.apartmentVariant || (form.category === 'hotel' ? 'residential' : null)) : null,
        simple_property_type: isSimpleApartment ? form.simplePropertyType || null : null,
        restaurant_variant: isRestaurant ? (form.restaurantVariant || 'restaurant') : null,
        seats: isRestaurant || isCarRental ? toInt(form.seats) : null,
        amenities: isLodging || isCarRental ? form.amenities : [],
        services: isLodging && !isSimpleApartment || isCarRental ? form.services : [],
        conditions: isSimpleApartment ? null : conditions || null,
        opening_hours: isRestaurant ? form.openingHours.trim() || null : null,
        vehicle_brand: isCarRental ? form.vehicleBrand.trim() || null : null,
        vehicle_model: isCarRental ? form.vehicleModel.trim() || null : null,
        vehicle_year: isCarRental ? toInt(form.vehicleYear) : null,
        vehicle_body_type: isCarRental ? form.vehicleBodyType || null : null,
        fuel_type: isCarRental ? form.fuelType || null : null,
        rental_availability: isCarRental ? form.rentalAvailability || 'available' : 'available',
        transmission: isCarRental ? form.transmission || null : null,
        with_driver: isCarRental ? form.withDriver : null,
        status: form.isActive ? 'pending' : 'draft',
      };

      let listingId = id ?? '';
      if (id) {
        await updateListing(id, payload);
      } else {
        listingId = await createListing(payload);
      }

      await replaceListingImages(listingId, images);

      for (const removedId of removedDishIds) {
        await deleteDish(removedId);
      }
      for (const draft of dishDrafts) {
        if (!draft.name.trim()) continue;
        const dishPayload = {
          category: draft.category.trim() || 'Plats',
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          price: toNumber(draft.price) ?? 0,
          image_url: draft.imageUrl || null,
        };
        if (draft.id) {
          await updateDish(draft.id, dishPayload);
        } else {
          await createDish({
            listingId,
            category: dishPayload.category,
            name: dishPayload.name,
            description: dishPayload.description ?? undefined,
            price: dishPayload.price,
            imageUrl: dishPayload.image_url ?? undefined,
          });
        }
      }

      draft.clear();
      toast.success(isCarRental ? (form.isActive ? 'Véhicule soumis à validation.' : 'Véhicule enregistré en brouillon.') : (form.isActive ? 'Annonce soumise à validation.' : 'Annonce enregistrée en brouillon.'));
      navigate('/pro/listings');
    } catch (err) {
      toast.error(`Enregistrement impossible : ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="space-y-5">
        <h1 className="text-xl font-bold md:text-2xl">{isCarRental ? 'Véhicule introuvable' : 'Annonce introuvable'}</h1>
        <EmptyState
          title={isCarRental ? "Ce véhicule n'existe pas ou ne vous appartient pas" : "Cette annonce n'existe pas ou ne vous appartient pas"}
          description={isCarRental ? 'Vérifiez le lien utilisé ou revenez à votre flotte de véhicules.' : 'Vérifiez le lien utilisé ou revenez à la liste de vos annonces.'}
          action={
            <Button asChild>
              <Link to="/pro/listings">{isCarRental ? 'Retour à ma flotte' : 'Retour à mes annonces'}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-balance md:text-2xl">
            {isCarRental
              ? isEdit
                ? 'Modifier le véhicule'
                : 'Ajouter un véhicule à la flotte'
              : isEdit
                ? "Modifier l'annonce"
                : 'Nouvelle annonce'}
          </h1>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            {isCarRental
              ? isEdit
                ? 'Mettez à jour les caractéristiques, les tarifs et la disponibilité du véhicule. Toute modification repasse par la validation.'
                : 'Renseignez le véhicule, ses tarifs de location et ses conditions pour le proposer aux clients Mozice.'
              : isEdit
                ? 'Mettez à jour les informations de votre annonce. Toute modification repasse par la validation.'
                : 'Décrivez votre offre avec précision pour attirer les bons clients.'}
          </p>
          <DraftIndicator status={draft.status} savedAt={draft.savedAt} className="mt-2" />
        </div>
        <div className="flex shrink-0 flex-col gap-2 md:flex-row">
          <Button asChild variant="outline">
            <Link to="/pro/listings">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Annuler
            </Link>
          </Button>
          <Button type="submit" form="pro-listing-form" disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {saving ? 'Enregistrement…' : isEdit ? 'Enregistrer' : isCarRental ? 'Ajouter le véhicule' : "Publier l'annonce"}
          </Button>
        </div>
      </div>

      {!business && (
        <div className="rounded-lg border border-warning/40 bg-warning/15 p-4">
          <p className="text-sm font-semibold text-balance">{isCarRental ? 'Fiche agence requise' : 'Profil professionnel requis'}</p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">
            {isCarRental
              ? 'Créez d’abord la fiche de votre agence pour rattacher vos véhicules à votre flotte.'
              : "Créez d'abord votre fiche professionnelle pour rattacher vos annonces à votre établissement."}
          </p>
          <Button asChild size="sm" className="mt-3">
            <Link to="/pro/profile">Compléter mon profil</Link>
          </Button>
        </div>
      )}

      <form id="pro-listing-form" onSubmit={handleSubmit} className="space-y-4">
        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Informations générales</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="listing-title">{isCarRental ? 'Titre du véhicule *' : 'Titre de l\'annonce *'}</Label>
              <Input
                id="listing-title"
                value={form.title}
                onChange={(event) => update('title', event.target.value)}
                placeholder={isCarRental ? 'Ex. Toyota Corolla 2022 — Berline économique' : 'Ex. Suite vue fleuve avec petit-déjeuner'}
                aria-invalid={Boolean(errors.title)}
                className={errors.title ? 'border-destructive' : undefined}
              />
              {errors.title && <p className="text-xs text-destructive">{errors.title}</p>}
            </div>

            <div className="space-y-2">
              <Label>Catégorie *</Label>
              <Select
                value={form.category}
                onValueChange={(value) => {
                  const nextCategory = value as AccountType;
                  update('category', nextCategory);
                  if (nextCategory !== 'apartment') { update('apartmentVariant', ''); update('simplePropertyType', ''); }
                  if (nextCategory !== 'restaurant') update('restaurantVariant', '');
                  update('amenities', []);
                  update('services', []);
                }}
                disabled={categoryLocked}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Choisir une catégorie" />
                </SelectTrigger>
                <SelectContent>
                  {ACCOUNT_TYPES.map((type) => (
                    <SelectItem key={type.value} value={type.value}>
                      {type.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                {categoryLocked
                  ? 'La catégorie est imposée par le type de votre compte professionnel.'
                  : 'Administrateur : vous pouvez publier dans les quatre catégories disponibles.'}
              </p>
            </div>

            {form.category === 'apartment' && (
              <div className="grid gap-4 rounded-lg border border-primary/20 bg-primary/5 p-4 md:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label>Type d’appartement *</Label>
                  <Select value={form.apartmentVariant} onValueChange={(value) => update('apartmentVariant', value as FormState['apartmentVariant'])}>
                    <SelectTrigger><SelectValue placeholder="Choisir un type" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="residential">Appartement résidentiel</SelectItem>
                      <SelectItem value="simple">Appartement simple</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {isSimpleApartment && (
                  <div className="min-w-0 space-y-2">
                    <Label>Type de bien *</Label>
                    <Select value={form.simplePropertyType} onValueChange={(value) => update('simplePropertyType', value as FormState['simplePropertyType'])}>
                      <SelectTrigger><SelectValue placeholder="Maison, studio ou bureau" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="house">Maison</SelectItem>
                        <SelectItem value="studio">Studio</SelectItem>
                        <SelectItem value="office">Bureau</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            )}

            {form.category === 'restaurant' && (
              <div className="min-w-0 space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-4">
                <Label>Type d’établissement *</Label>
                <Select value={form.restaurantVariant} onValueChange={(value) => update('restaurantVariant', value as FormState['restaurantVariant'])}>
                  <SelectTrigger><SelectValue placeholder="Restaurant ou pâtisserie" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="restaurant">Restaurant</SelectItem>
                    <SelectItem value="bakery">Pâtisserie</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="listing-description">Description *</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="shrink-0"
                  onClick={() => {
                    const generated = generateListingDescription({
                      category: form.category,
                      title: form.title,
                      city: form.city,
                      district: form.district,
                      bedrooms: form.bedrooms,
                      bathrooms: form.bathrooms,
                      seats: form.seats,
                      amenities: form.amenities,
                      services: form.services,
                      vehicleBrand: form.vehicleBrand,
                      vehicleModel: form.vehicleModel,
                      vehicleYear: form.vehicleYear,
                      vehicleBodyType: form.vehicleBodyType,
                      fuelType: form.fuelType,
                      transmission: form.transmission,
                      withDriver: form.withDriver,
                      priceDay: form.priceDay,
                      priceNight: form.priceNight,
                      priceSejour: form.priceSejour,
                      currency: form.currency,
                      openingHours: form.openingHours,
                    });
                    update('description', generated);
                    setErrors((current) => {
                      const { description: _description, ...rest } = current;
                      return rest;
                    });
                    toast.success(form.description.trim() ? 'Nouvelle description générée' : 'Description générée');
                  }}
                >
                  <Sparkles className="mr-2 h-4 w-4" />
                  {form.description.trim() ? 'Générer une autre description' : 'Générer une description'}
                </Button>
              </div>
              <Textarea
                id="listing-description"
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
                rows={6}
                placeholder={isCarRental ? 'Décrivez le véhicule : état, confort, usage idéal, avantages pour le locataire…' : "Décrivez votre offre, l'ambiance, les points forts et les informations pratiques."}
                aria-invalid={Boolean(errors.description)}
                className={errors.description ? 'border-destructive' : undefined}
              />
              <p className="text-[11px] text-muted-foreground">
                Pas d’idée ? Cliquez sur le bouton pour générer une description adaptée à votre activité — recliquez pour en obtenir une autre, puis ajustez le texte si besoin.
              </p>
              {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
            </div>
          </CardContent>
        </Card>

        {isCarRental && (
          <CarRentalListingForm
            value={toCarRentalForm(form)}
            currency={form.currency}
            errors={errors}
            onChange={(key, next) => update(key as keyof FormState, next as never)}
          />
        )}

        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Photos</CardTitle>
          </CardHeader>
          <CardContent>
            <ImageUploader userId={user?.id ?? ''} images={images} onChange={setImages} max={8} purpose="listingImage" resourceId={id} />
            <p className="mt-2 text-[11px] text-pretty text-muted-foreground">
              {isCarRental
                ? 'Ajoutez des photos nettes du véhicule (avant, arrière, intérieur). La première sert de couverture dans les résultats.'
                : 'La première photo sert de photo de couverture dans les résultats de recherche.'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Vidéo de présentation (facultatif)</CardTitle>
          </CardHeader>
          <CardContent>
            <VideoUploader
              userId={user?.id ?? ''}
              value={form.videoUrl}
              onChange={(url) => update('videoUrl', url)}
              resourceId={id}
            />
          </CardContent>
        </Card>

        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Localisation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="listing-city">Ville *</Label>
                <Select value={form.city} onValueChange={(value) => { update('city', value); update('district', ''); setErrors((current) => { const next = { ...current }; delete next.city; return next; }); }}>
                  <SelectTrigger id="listing-city" aria-invalid={Boolean(errors.city)}><SelectValue placeholder="Choisir une ville" /></SelectTrigger>
                  <SelectContent>{cities.map((city) => <SelectItem key={city.id} value={city.name}>{city.name}</SelectItem>)}</SelectContent>
                </Select>
                {errors.city && <p className="text-xs text-destructive">{errors.city}</p>}
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="listing-district">Quartier</Label>
                <Input id="listing-district" value={form.district} onChange={(event) => update('district', event.target.value)} placeholder="Saisir le quartier" />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="listing-street">Nom de la ruelle</Label>
                <Input
                  id="listing-street"
                  value={form.street}
                  onChange={(event) => update('street', event.target.value)}
                  placeholder="Ex. ruelle des Manguiers"
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor="listing-address">Adresse <span className="text-muted-foreground">(facultatif)</span></Label>
                <Input
                  id="listing-address"
                  value={form.address}
                  onChange={(event) => update('address', event.target.value)}
                  placeholder="Ex. 12 avenue de la Paix"
                />
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {isCarRental ? "Point de prise en charge du véhicule" : "Position de l'établissement"}
                  </p>
                  <p className="mt-1 text-[11px] text-pretty text-muted-foreground">
                    La position est détectée automatiquement par le GPS de votre appareil. Vous devez être
                    physiquement sur place au moment de la capture.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={geo.request}
                  disabled={geo.status === 'locating'}
                  className="shrink-0 gap-2"
                >
                  {geo.status === 'locating' ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LocateFixed className="h-4 w-4" aria-hidden="true" />
                  )}
                  {geo.status === 'locating' ? 'Localisation…' : 'Capturer ma position'}
                </Button>
              </div>

              {form.latitude && form.longitude ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                  <Badge className="bg-primary/12 text-primary">Position enregistrée</Badge>
                  <span className="text-muted-foreground">
                    Lat. {form.latitude} · Long. {form.longitude}
                  </span>
                  {geo.position ? (
                    <span className="text-muted-foreground">· précision ±{geo.position.accuracy} m</span>
                  ) : null}
                </div>
              ) : (
                <p className="mt-3 text-[11px] text-muted-foreground">
                  Aucune position enregistrée pour le moment.
                </p>
              )}

              {geo.message ? (
                <p className="mt-3 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-[11px] text-destructive">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 text-pretty">{geo.message}</span>
                </p>
              ) : null}
              {errors.location ? <p className="mt-2 text-xs text-destructive">{errors.location}</p> : null}
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Contact</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="listing-phone">Téléphone</Label>
              <Input
                id="listing-phone"
                value={form.phone}
                onChange={(event) => update('phone', event.target.value)}
                placeholder="+242 06 000 00 00"
              />
            </div>
            <div className="min-w-0 space-y-2">
              <Label htmlFor="listing-whatsapp">WhatsApp</Label>
              <Input
                id="listing-whatsapp"
                value={form.whatsapp}
                onChange={(event) => update('whatsapp', event.target.value)}
                placeholder="+242 06 000 00 00"
              />
            </div>
          </CardContent>
        </Card>

        {!isCarRental && !isRestaurant && !isSimpleApartment && (
        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Tarifs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              {priceFields.map((field) => (
                <div key={field.key} className="min-w-0 space-y-2">
                  <Label htmlFor={`listing-${field.key}`}>{field.label}</Label>
                  <Input
                    id={`listing-${field.key}`}
                    type="number"
                    min="0"
                    step="any"
                    inputMode="decimal"
                    value={String(form[field.key])}
                    onChange={(event) => update(field.key, event.target.value)}
                    placeholder="0"
                  />
                </div>
              ))}
              <div className="min-w-0 space-y-2">
                <Label>Devise détectée</Label>
                <Select value={form.currency} disabled>
                  <SelectTrigger aria-label="Devise détectée automatiquement">
                    <SelectValue placeholder="Devise" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={form.currency}>{form.currency}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">La devise est déterminée automatiquement selon le pays associé à votre compte.</p>
              </div>
            </div>
            {errors.price ? (
              <p className="text-xs text-destructive">{errors.price}</p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Tous les tarifs sont facultatifs, mais au moins un doit être renseigné.
              </p>
            )}
          </CardContent>
        </Card>

        )}

        {isLodging && (
          <Card className="border-border shadow-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{isSimpleApartment ? 'Appartement simple' : 'Hébergement'}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="listing-bedrooms">Chambres{isSimpleApartment ? ' *' : ''}</Label>
                  {isSimpleApartment ? (
                    <Select value={form.bedrooms} onValueChange={(value) => update('bedrooms', value)}>
                      <SelectTrigger id="listing-bedrooms"><SelectValue placeholder="Choisir un nombre" /></SelectTrigger>
                      <SelectContent>{COUNT_OPTIONS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
                    </Select>
                  ) : (
                    <Input id="listing-bedrooms" type="number" min="0" value={form.bedrooms} onChange={(event) => update('bedrooms', event.target.value)} placeholder="2" />
                  )}
                  {errors.bedrooms && <p className="text-xs text-destructive">{errors.bedrooms}</p>}
                </div>
                {!isSimpleApartment && <div className="min-w-0 space-y-2">
                  <Label htmlFor="listing-bathrooms">Salles de bains</Label>
                  <Input
                    id="listing-bathrooms"
                    type="number"
                    min="0"
                    value={form.bathrooms}
                    onChange={(event) => update('bathrooms', event.target.value)}
                    placeholder="1"
                  />
                </div>}
                {isSimpleApartment && (
                  <>
                    <div className="min-w-0 space-y-2"><Label htmlFor="listing-living-rooms">Salons</Label><Select value={form.livingRooms} onValueChange={(value) => update('livingRooms', value)}><SelectTrigger id="listing-living-rooms"><SelectValue placeholder="Choisir un nombre" /></SelectTrigger><SelectContent>{COUNT_OPTIONS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select></div>
                    <div className="min-w-0 space-y-2"><Label htmlFor="listing-bathrooms">Douches *</Label><Select value={form.bathrooms} onValueChange={(value) => update('bathrooms', value)}><SelectTrigger id="listing-bathrooms"><SelectValue placeholder="Choisir un nombre" /></SelectTrigger><SelectContent>{COUNT_OPTIONS.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select>{errors.bathrooms && <p className="text-xs text-destructive">{errors.bathrooms}</p>}</div>
                    <div className="min-w-0 space-y-2"><Label htmlFor="listing-deposit-months">Caution mensuelle *</Label><Select value={form.depositMonths} onValueChange={(value) => update('depositMonths', value)}><SelectTrigger id="listing-deposit-months"><SelectValue placeholder="1 à 10 mois" /></SelectTrigger><SelectContent>{DEPOSIT_OPTIONS.map((value) => <SelectItem key={value} value={value}>{value} mois</SelectItem>)}</SelectContent></Select>{errors.depositMonths && <p className="text-xs text-destructive">{errors.depositMonths}</p>}</div>
                    <div className="min-w-0 space-y-2"><Label htmlFor="listing-price-month">Loyer mensuel *</Label><Input id="listing-price-month" type="number" min="0" step="any" inputMode="decimal" value={form.priceMonth} onChange={(event) => update('priceMonth', event.target.value)} placeholder="Montant" aria-invalid={Boolean(errors.priceMonth)} className={errors.priceMonth ? 'border-destructive' : undefined} />{errors.priceMonth && <p className="text-xs text-destructive">{errors.priceMonth}</p>}</div>
                    <div className="min-w-0 space-y-2"><Label htmlFor="listing-agency-fee">Frais d’agence <span className="text-muted-foreground">(facultatif)</span></Label><Input id="listing-agency-fee" type="text" inputMode="text" value={form.agencyFee} onChange={(event) => update('agencyFee', event.target.value)} placeholder="50 000 FCFA ou cinquante mille FCFA" aria-invalid={Boolean(errors.agencyFee)} className={errors.agencyFee ? 'border-destructive' : undefined} />{errors.agencyFee && <p className="text-xs text-destructive">{errors.agencyFee}</p>}</div>
                  </>
                )}
              </div>

              <div className="space-y-2">
                <Label>Équipements</Label>
                <ChipGroup
                  options={form.category === 'hotel' ? HOTEL_AMENITY_OPTIONS : APARTMENT_AMENITY_OPTIONS}
                  selected={form.amenities}
                  onToggle={(option) => toggleIn('amenities', option)}
                />
              </div>

              {isSimpleApartment && (
                <div className="space-y-2">
                  <Label htmlFor="listing-shower">Douche *</Label>
                  <Select
                    value={form.amenities.includes('Douche intérieure') ? 'indoor' : form.amenities.includes('Douche extérieure') ? 'outdoor' : ''}
                    onValueChange={(value) => {
                      setForm((current) => ({
                        ...current,
                        amenities: [...current.amenities.filter((item) => item !== 'Douche intérieure' && item !== 'Douche extérieure'), value === 'indoor' ? 'Douche intérieure' : 'Douche extérieure'],
                      }));
                    }}
                  >
                    <SelectTrigger id="listing-shower" aria-invalid={Boolean(errors.shower)} className={errors.shower ? 'border-destructive' : undefined}><SelectValue placeholder="Choisir le type de douche" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="indoor">Douche intérieure</SelectItem>
                      <SelectItem value="outdoor">Douche extérieure</SelectItem>
                    </SelectContent>
                  </Select>
                  {errors.shower && <p className="text-xs text-destructive">{errors.shower}</p>}
                </div>
              )}

              <div className="space-y-2">
                <Label>Services</Label>
                <ChipGroup
                  options={form.category === 'hotel' ? HOTEL_SERVICE_OPTIONS : APARTMENT_SERVICE_OPTIONS}
                  selected={form.services}
                  onToggle={(option) => toggleIn('services', option)}
                />
              </div>

              {!isSimpleApartment && <div className="space-y-2">
                <Label htmlFor="listing-conditions">Conditions de location</Label>
                <Textarea
                  id="listing-conditions"
                  value={form.conditions}
                  onChange={(event) => update('conditions', event.target.value)}
                  rows={3}
                  placeholder="Ex. Caution d'un mois, arrivée à partir de 14h, départ avant 11h."
                />
              </div>}
            </CardContent>
          </Card>
        )}

        {isRestaurant && (
          <Card className="border-border shadow-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Restauration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="listing-hours">Horaires d'ouverture</Label>
                  <Input
                    id="listing-hours"
                    value={form.openingHours}
                    onChange={(event) => update('openingHours', event.target.value)}
                    placeholder="Ex. Tous les jours de 11h à 23h"
                  />
                </div>
                <div className="min-w-0 space-y-2">
                  <Label htmlFor="listing-seats">Nombre de couverts</Label>
                  <Input
                    id="listing-seats"
                    type="number"
                    min="0"
                    value={form.seats}
                    onChange={(event) => update('seats', event.target.value)}
                    placeholder="40"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">Menu</p>
                    <p className="text-[11px] text-muted-foreground">
                      {isEdit
                        ? 'Les plats sont enregistrés avec l’annonce.'
                        : 'Les plats seront créés en même temps que l’annonce.'}
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={openAddDish}>
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Ajouter un plat
                  </Button>
                </div>

                {dishDrafts.length === 0 ? (
                  <EmptyState
                    title="Aucun plat au menu"
                    description="Ajoutez vos plats, boissons et desserts pour donner envie à vos clients."
                    icon={UtensilsCrossed}
                    action={
                      <Button type="button" size="sm" onClick={openAddDish}>
                        Ajouter un plat
                      </Button>
                    }
                  />
                ) : (
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {dishDrafts.map((dish, index) => (
                      <li key={dish.id ?? `draft-${index}`} className="flex items-center gap-3 p-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted">
                          {dish.imageUrl ? (
                            <img loading="lazy" decoding="async" src={dish.imageUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <UtensilsCrossed className="h-4 w-4 text-muted-foreground" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{dish.name}</p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {dish.category || 'Sans catégorie'} · {dish.price} {form.currency}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button type="button" variant="ghost" size="icon" onClick={() => openEditDish(index)}>
                            <Pencil className="h-3.5 w-3.5" />
                            <span className="sr-only">Modifier le plat</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-destructive hover:text-destructive"
                            onClick={() => removeDishDraft(index)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span className="sr-only">Supprimer le plat</span>
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Publication</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">{isCarRental ? 'Soumettre le véhicule à la validation' : "Soumettre l'annonce à la validation"}</p>
                <p className="text-[11px] text-pretty text-muted-foreground">
                  {isCarRental
                    ? 'Un véhicule validé devient visible dans les résultats de location. Désactivez pour conserver un brouillon.'
                    : 'Une annonce validée devient visible publiquement. Désactivez pour conserver un brouillon.'}
                </p>
              </div>
              <Switch
                checked={form.isActive}
                onCheckedChange={(checked) => update('isActive', checked)}
                aria-label={isCarRental ? 'Soumettre le véhicule à la validation' : "Soumettre l'annonce à la validation"}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
              <Badge className="bg-muted text-muted-foreground">Catégorie : {CATEGORY_LABEL[form.category]}</Badge>
              <span>{images.length} photo(s)</span>
              {isRestaurant && <span>· {dishDrafts.length} plat(s)</span>}
              {isCarRental && form.vehicleBrand && <span>· {form.vehicleBrand} {form.vehicleModel}</span>}
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-2 md:flex-row md:justify-end">
          <Button asChild variant="outline">
            <Link to="/pro/listings">Annuler</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {saving ? 'Enregistrement…' : isEdit ? 'Enregistrer les modifications' : isCarRental ? 'Ajouter le véhicule' : "Publier l'annonce"}
          </Button>
        </div>
      </form>

      <Dialog open={dishDialogOpen} onOpenChange={setDishDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{dishIndex === null ? 'Ajouter un plat' : 'Modifier le plat'}</DialogTitle>
            <DialogDescription className="text-pretty">
              Renseignez le nom, la catégorie et le prix du plat. La photo est facultative.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dish-name">Nom du plat *</Label>
              <Input
                id="dish-name"
                value={dishForm.name}
                onChange={(event) => setDishForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Ex. Poulet braisé"
              />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="dish-category">Catégorie</Label>
                <Input
                  id="dish-category"
                  value={dishForm.category}
                  onChange={(event) => setDishForm((current) => ({ ...current, category: event.target.value }))}
                  placeholder="Ex. Plats principaux"
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor="dish-price">Prix *</Label>
                <Input
                  id="dish-price"
                  type="number"
                  min="0"
                  step="any"
                  inputMode="decimal"
                  value={dishForm.price}
                  onChange={(event) => setDishForm((current) => ({ ...current, price: event.target.value }))}
                  placeholder="0"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dish-description">Description</Label>
              <Textarea
                id="dish-description"
                value={dishForm.description}
                onChange={(event) => setDishForm((current) => ({ ...current, description: event.target.value }))}
                rows={3}
                placeholder="Ingrédients, accompagnement, allergènes…"
              />
            </div>
            <div className="space-y-2">
              <Label>Photo du plat</Label>
              <ImageUploader
                userId={user?.id ?? ''}
                images={dishForm.imageUrl ? [dishForm.imageUrl] : []}
                onChange={(next) => setDishForm((current) => ({ ...current, imageUrl: next[0] ?? '' }))}
                max={1}
                purpose="dishImage"
                resourceId={id}
              />
            </div>
            {dishError && <p className="text-xs text-destructive">{dishError}</p>}
          </div>

          <DialogFooter className="flex-col gap-2 md:flex-row">
            <Button type="button" variant="outline" onClick={() => setDishDialogOpen(false)}>
              Annuler
            </Button>
            <Button type="button" onClick={saveDishDraft}>
              {dishIndex === null ? 'Ajouter au menu' : 'Enregistrer le plat'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
