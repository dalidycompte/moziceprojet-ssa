import { AlertCircle, Building2, Loader2, LocateFixed, MapPin, Save } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { DraftIndicator } from '@/components/common/DraftIndicator';
import { ImageUploader } from '@/components/common/ImageUploader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/AuthContext';
import { readDraft, useFormDraft } from '@/hooks/use-form-draft';
import { useGeolocation } from '@/hooks/use-geolocation';
import { ACCOUNT_TYPES, CATEGORY_LABEL } from '@/lib/constants';
import { getCountry } from '@/lib/countries';
import { createBusiness, fetchCities, fetchMyBusiness, updateBusiness } from '@/services/api';
import type { AccountType, Business } from '@/types/types';

interface FormState {
  name: string;
  description: string;
  address: string;
  city: string;
  district: string;
  street: string;
  phone: string;
  whatsapp: string;
  latitude: string;
  longitude: string;
  openingHours: string;
  accountType: AccountType;
  logoUrl: string;
  bannerUrl: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  description: '',
  address: '',
  city: '',
  district: '',
  street: '',
  phone: '',
  whatsapp: '',
  latitude: '',
  longitude: '',
  openingHours: '',
  accountType: 'hotel',
  logoUrl: '',
  bannerUrl: '',
};

function toForm(business: Business): FormState {
  return {
    name: business.name ?? '',
    description: business.description ?? '',
    address: business.address ?? '',
    city: business.city ?? '',
    district: business.district ?? '',
    street: business.street ?? '',
    phone: business.phone ?? '',
    whatsapp: business.whatsapp ?? '',
    latitude: business.latitude === null ? '' : String(business.latitude),
    longitude: business.longitude === null ? '' : String(business.longitude),
    openingHours: business.opening_hours ?? '',
    accountType: business.account_type,
    logoUrl: business.logo_url ?? '',
    bannerUrl: business.banner_url ?? '',
  };
}

export default function ProProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const [business, setBusiness] = useState<Business | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [cities, setCities] = useState<{ id: string; name: string; country: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const geo = useGeolocation();

  const draftKey = `profile-${user?.id ?? 'invite'}`;
  const [draftChecked, setDraftChecked] = useState(false);
  const draft = useFormDraft(draftKey, form, { enabled: !loading });

  /* Restauration des informations non enregistrées au retour sur la page. */
  useEffect(() => {
    if (loading || draftChecked) return;
    setDraftChecked(true);
    const stored = readDraft<FormState>(draftKey);
    if (!stored?.value) return;
    const lockedAccountType = business?.account_type ?? profile?.account_type;
    setForm((current) => ({ ...current, ...stored.value, ...(lockedAccountType ? { accountType: lockedAccountType } : {}) }));
    toast.success('Brouillon restauré : vos informations non enregistrées ont été récupérées.');
  }, [loading, draftChecked, draftKey]);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [biz, cityRows] = await Promise.all([fetchMyBusiness(user.id), fetchCities(profile?.country_code ?? undefined)]);
      setCities(Array.isArray(cityRows) ? cityRows : []);
      setBusiness(biz);
      // Le brouillon local (saisie non encore enregistrée) prime sur les
      // valeurs enregistrées : on le lit avant toute réinitialisation, sinon
      // un retour sur l'app après bascule effaçait tout ce qui avait été saisi.
      const stored = readDraft<FormState>(draftKey);
      if (stored?.value) {
        const lockedAccountType = biz?.account_type ?? profile?.account_type;
        setForm((current) => ({ ...current, ...stored.value, ...(lockedAccountType ? { accountType: lockedAccountType } : {}) }));
        setDraftChecked(true);
      } else if (biz) {
        setForm(toForm(biz));
      } else {
        setForm({
          ...EMPTY_FORM,
          accountType: profile?.account_type ?? 'hotel',
          phone: profile?.phone ?? '',
          city: profile?.city ?? '',
        });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [user, draftKey, profile?.account_type, profile?.phone, profile?.city, profile?.country_code]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!geo.position) return;
    setForm((current) => ({
      ...current,
      latitude: String(geo.position?.latitude ?? ''),
      longitude: String(geo.position?.longitude ?? ''),
    }));
  }, [geo.position]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user) return;
    if (!form.name.trim()) {
      setNameError('Le nom professionnel est obligatoire.');
      return;
    }
    setNameError(null);
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        address: form.address.trim() || null,
        city: form.city || null,
        country_code: profile?.country_code ?? 'CG',
        district: form.district || null,
        street: form.street.trim() || null,
        phone: form.phone.trim() || null,
        whatsapp: form.whatsapp.trim() || null,
        latitude: form.latitude.trim() ? Number(form.latitude) : null,
        longitude: form.longitude.trim() ? Number(form.longitude) : null,
        opening_hours: form.openingHours.trim() || null,
        logo_url: form.logoUrl || null,
        banner_url: form.bannerUrl || null,
      };

      if (business) {
        await updateBusiness(business.id, payload);
      } else {
        const created = await createBusiness({
          ownerId: user.id,
          name: payload.name,
          accountType: form.accountType,
          city: payload.city ?? undefined,
          countryCode: profile?.country_code ?? 'CG',
          phone: payload.phone ?? undefined,
        });
        await updateBusiness(created.id, payload);
        setBusiness(created);
      }

      await refreshProfile();
      draft.clear();
      toast.success('Profil professionnel enregistré.');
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
          <Skeleton className="h-7 w-64" />
          <Skeleton className="h-4 w-80" />
        </div>
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const accountTypeLocked = Boolean(business) || Boolean(profile?.account_type);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-balance md:text-2xl">Mon profil professionnel</h1>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            Ces informations apparaissent sur vos annonces et aident vos clients à vous contacter.
          </p>
          <DraftIndicator status={draft.status} savedAt={draft.savedAt} className="mt-2" />
        </div>
        <div className="flex shrink-0 flex-col gap-2 md:flex-row">
          <Button type="submit" form="pro-profile-form" disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {saving ? 'Enregistrement…' : 'Enregistrer'}
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
          <p className="text-sm font-medium text-destructive">Impossible de charger votre profil.</p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}>
            Réessayer
          </Button>
        </div>
      )}

      {!business && (
        <div className="rounded-lg border border-primary/30 bg-primary/10 p-4">
          <p className="text-sm font-semibold text-balance">Votre fiche professionnelle n'existe pas encore</p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">
            Remplissez le formulaire ci-dessous : la fiche sera créée automatiquement à l'enregistrement.
          </p>
        </div>
      )}

      <form id="pro-profile-form" onSubmit={handleSubmit} className="space-y-4">
        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4 text-primary" />
              Identité de l'établissement
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label>Logo</Label>
                <ImageUploader
                  userId={user?.id ?? ''}
                  images={form.logoUrl ? [form.logoUrl] : []}
                  onChange={(images) => update('logoUrl', images[0] ?? '')}
                  max={1}
                  purpose="businessLogo"
                  resourceId={business?.id}
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label>Bannière</Label>
                <ImageUploader
                  userId={user?.id ?? ''}
                  images={form.bannerUrl ? [form.bannerUrl] : []}
                  onChange={(images) => update('bannerUrl', images[0] ?? '')}
                  max={1}
                  purpose="businessBanner"
                  resourceId={business?.id}
                />
              </div>
            </div>

            {/* Aperçu fidèle : exactement le cadrage vu par les visiteurs sur
                la fiche publique — image entière, centrée, jamais coupée. */}
            {(form.bannerUrl || form.logoUrl) && (
              <div className="space-y-2">
                <Label>Aperçu sur votre fiche publique</Label>
                <div className="relative overflow-hidden rounded-lg border border-border">
                  <div className="aspect-[16/10] w-full bg-muted md:aspect-[21/9]">
                    {form.bannerUrl ? (
                      <img
                        src={form.bannerUrl}
                        alt="Aperçu de votre bannière"
                        className="h-full w-full object-contain object-center"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-primary/25 via-muted to-accent/25" />
                    )}
                  </div>
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end gap-3 p-4 md:gap-4 md:p-6">
                    {form.logoUrl ? (
                      <img
                        src={form.logoUrl}
                        alt="Aperçu de votre logo"
                        className="h-16 w-16 shrink-0 rounded-full border-2 border-white/80 bg-white object-contain object-center p-1 shadow-lg md:h-20 md:w-20"
                      />
                    ) : (
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-white/80 bg-primary text-xl font-bold text-primary-foreground shadow-lg md:h-20 md:w-20 md:text-2xl">
                        {(form.name.trim().slice(0, 1) || 'M').toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xl font-bold text-white md:text-3xl">
                        {form.name.trim() || 'Nom de votre établissement'}
                      </p>
                      <p className="mt-1 text-xs text-white/85 md:text-sm">
                        {CATEGORY_LABEL[form.accountType]}
                        {form.city ? ` · ${form.city}` : ''}
                      </p>
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Voici exactement comment vos visiteurs verront votre bannière et votre logo : l’image est affichée en entier, centrée dans l’encadrement, sans être coupée.
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="pro-name">Nom professionnel *</Label>
              <Input
                id="pro-name"
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Ex. Hôtel Brazza Riviera"
                aria-invalid={Boolean(nameError)}
                className={nameError ? 'border-destructive' : undefined}
              />
              {nameError && <p className="text-xs text-destructive">{nameError}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="pro-description">Description</Label>
              <Textarea
                id="pro-description"
                value={form.description}
                onChange={(event) => update('description', event.target.value)}
                rows={5}
                placeholder="Présentez votre établissement, vos points forts et ce qui vous distingue."
              />
              <p className="text-[11px] text-muted-foreground">{form.description.length} caractère(s)</p>
            </div>

            <div className="space-y-2">
              <Label>Type de compte</Label>
              {accountTypeLocked ? (
                <div className="flex h-9 items-center rounded-md border border-border bg-muted px-3 text-sm text-muted-foreground">
                  {CATEGORY_LABEL[form.accountType]}
                </div>
              ) : (
                <Select value={form.accountType} onValueChange={(value) => update('accountType', value as AccountType)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choisir un type de compte" />
                  </SelectTrigger>
                  <SelectContent>
                    {ACCOUNT_TYPES.map((type) => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <p className="text-[11px] text-muted-foreground">
                Le type de compte détermine les catégories d'annonces disponibles. Il ne peut plus être modifié après
                la création de la fiche.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-primary" />
              Localisation
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">Pays : <span className="font-medium text-foreground">{getCountry(profile?.country_code).name}</span></p>
            <div className="space-y-2">
              <Label htmlFor="pro-address">Adresse</Label>
              <Input
                id="pro-address"
                value={form.address}
                onChange={(event) => update('address', event.target.value)}
                placeholder="Ex. 12 avenue de la Paix"
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="pro-city">Ville</Label>
                <Input id="pro-city" list="pro-cities" value={form.city} onChange={(event) => { update('city', event.target.value); update('district', ''); }} placeholder="Choisir ou saisir une ville" />
                <datalist id="pro-cities">{cities.map((city) => <option key={city.id} value={city.name} />)}</datalist>
              </div>

              <div className="min-w-0 space-y-2">
                <Label htmlFor="pro-district">Quartier</Label>
                <Input id="pro-district" value={form.district} onChange={(event) => update('district', event.target.value)} placeholder="Saisir le quartier" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="pro-street">Nom de la ruelle</Label>
              <Input
                id="pro-street"
                value={form.street}
                onChange={(event) => update('street', event.target.value)}
                placeholder="Ex. ruelle des Manguiers"
              />
            </div>

            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <MapPin className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    Position de l'établissement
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
                  <span className="rounded-full bg-primary/12 px-2 py-0.5 font-medium text-primary">
                    Position enregistrée
                  </span>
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
            </div>
          </CardContent>
        </Card>

        <Card className="border-border shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Contact et horaires</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0 space-y-2">
                <Label htmlFor="pro-phone">Téléphone</Label>
                <Input
                  id="pro-phone"
                  value={form.phone}
                  onChange={(event) => update('phone', event.target.value)}
                  placeholder="+242 06 000 00 00"
                />
              </div>
              <div className="min-w-0 space-y-2">
                <Label htmlFor="pro-whatsapp">WhatsApp</Label>
                <Input
                  id="pro-whatsapp"
                  value={form.whatsapp}
                  onChange={(event) => update('whatsapp', event.target.value)}
                  placeholder="+242 06 000 00 00"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="pro-hours">Horaires d'ouverture</Label>
              <Textarea
                id="pro-hours"
                value={form.openingHours}
                onChange={(event) => update('openingHours', event.target.value)}
                rows={3}
                placeholder="Ex. Lundi au samedi : 08h00 – 20h00 · Dimanche : 10h00 – 16h00"
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
            {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
          </Button>
        </div>
      </form>
    </div>
  );
}
