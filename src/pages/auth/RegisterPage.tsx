import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  AtSign,
  BadgeCheck,
  Building2,
  Car,
  Check,
  HelpCircle,
  Home,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { BrandLogo } from '@/components/common/BrandLogo';
import { CountryOptionLabel } from '@/components/common/CountryOptionLabel';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { useCountryLocation } from '@/contexts/CountryContext';
import { ACCOUNT_TYPES, SECRET_QUESTIONS } from '@/lib/constants';
import { COUNTRIES, getCountry } from '@/lib/countries';
import { cn } from '@/lib/utils';
import { createBusiness, fetchCities, fetchTrialSettings } from '@/services/api';
import type { AccountType } from '@/types/types';

const TYPE_ICONS: Record<AccountType, typeof Building2> = {
  hotel: Building2,
  apartment: Home,
  restaurant: Utensils,
  car_rental: Car,
};

const STEPS = [
  { id: 1, label: 'Identité' },
  { id: 2, label: 'Compte' },
  { id: 3, label: 'Sécurité' },
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
// Nom d'utilisateur permissif : lettres accentuées, chiffres, espaces,
// tiret, apostrophe, point et tiret bas sont acceptés (2 à 40 caractères).
const USERNAME_RE = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} _.'-]{1,39}$/u;
const PHONE_RE = /^\+?[0-9\s().-]{6,20}$/;

function normalizeUsername(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

const LABEL_CLASS = 'text-[11px] font-semibold uppercase tracking-wide text-muted-foreground';
const FIELD_CLASS = 'h-9 text-[13px] md:text-[13px]';
const FIELD_ICON_CLASS =
  'pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground';

interface RegisterForm {
  firstName: string;
  lastName: string;
  username: string;
  city: string;
  countryCode: string;
  phone: string;
  email: string;
  accountType: AccountType | '';
  password: string;
  confirmPassword: string;
  secretQuestion: string;
  secretAnswer: string;
  secretPhrase: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
}

const INITIAL_FORM: RegisterForm = {
  firstName: '',
  lastName: '',
  username: '',
  city: '',
  countryCode: 'CG',
  phone: '+242 ',
  email: '',
  accountType: '',
  password: '',
  confirmPassword: '',
  secretQuestion: '',
  secretAnswer: '',
  secretPhrase: '',
  acceptTerms: false,
  acceptPrivacy: false,
};

function passwordChecks(value: string) {
  return [
    { label: '8 caractères minimum', ok: value.length >= 8 },
    { label: 'Une majuscule', ok: /[A-Z]/.test(value) },
    { label: 'Un chiffre', ok: /\d/.test(value) },
    { label: 'Un symbole', ok: /[^A-Za-z0-9]/.test(value) },
  ];
}

function validateStep(step: number, form: RegisterForm): Record<string, string> {
  const errors: Record<string, string> = {};

  if (step === 1) {
    if (form.firstName.trim().length < 2) errors.firstName = 'Indiquez votre prénom (2 caractères minimum).';
    if (form.lastName.trim().length < 2) errors.lastName = 'Indiquez votre nom (2 caractères minimum).';
    if (!form.username.trim()) {
      errors.username = "Choisissez un nom d'utilisateur.";
    } else if (!USERNAME_RE.test(normalizeUsername(form.username))) {
      errors.username =
        '2 à 40 caractères : lettres (accents acceptés), chiffres, espaces, tiret, apostrophe, point et tiret bas.';
    }
    if (!form.city) errors.city = 'Sélectionnez votre ville.';
    if (!form.phone.trim()) {
      errors.phone = 'Indiquez un numéro de téléphone.';
    } else if (!PHONE_RE.test(form.phone.trim())) {
      errors.phone = 'Numéro de téléphone invalide.';
    }
    if (!form.email.trim()) {
      errors.email = 'Indiquez votre adresse e-mail.';
    } else if (!EMAIL_RE.test(form.email.trim())) {
      errors.email = 'Adresse e-mail invalide.';
    }
  }

  if (step === 2) {
    if (!form.accountType) errors.accountType = 'Sélectionnez votre type de compte.';
    if (!form.password) {
      errors.password = 'Choisissez un mot de passe.';
    } else if (!passwordChecks(form.password).every((check) => check.ok)) {
      errors.password = 'Le mot de passe ne respecte pas encore toutes les règles.';
    }
    if (!form.confirmPassword) {
      errors.confirmPassword = 'Confirmez votre mot de passe.';
    } else if (form.confirmPassword !== form.password) {
      errors.confirmPassword = 'Les mots de passe ne correspondent pas.';
    }
  }

  if (step === 3) {
    if (!form.secretQuestion) errors.secretQuestion = 'Choisissez une question secrète.';
    if (form.secretAnswer.trim().length < 3) errors.secretAnswer = 'Réponse trop courte (3 caractères minimum).';
    if (form.secretPhrase.trim().length < 6) errors.secretPhrase = 'Phrase trop courte (6 caractères minimum).';
    if (!form.acceptTerms) errors.acceptTerms = 'Vous devez accepter les conditions générales.';
    if (!form.acceptPrivacy) errors.acceptPrivacy = 'Vous devez accepter la politique de confidentialité.';
  }

  return errors;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-[11px] font-medium leading-snug text-destructive">{message}</p>;
}

function FieldLabel({ htmlFor, children, required }: { htmlFor: string; children: ReactNode; required?: boolean }) {
  return (
    <Label htmlFor={htmlFor} className={LABEL_CLASS}>
      {children}
      {required ? (
        <span className="ml-0.5 text-destructive" aria-hidden="true">
          *
        </span>
      ) : null}
    </Label>
  );
}

function SectionTitle({ icon: Icon, title, hint }: { icon: typeof User; title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <h2 className="shrink-0 text-[13px] font-semibold text-foreground">{title}</h2>
      {hint ? <span className="min-w-0 truncate text-[11px] text-muted-foreground">{hint}</span> : null}
    </div>
  );
}

function StepIndicator({ current }: { current: number }) {
  return (
    <ol className="mt-4 flex items-center gap-1.5" aria-label="Étapes de l’inscription">
      {STEPS.map((item, index) => {
        const done = current > item.id;
        const active = current === item.id;
        return (
          <li key={item.id} className="flex min-w-0 flex-1 items-center gap-1.5">
            {index > 0 ? <span aria-hidden="true" className="h-px min-w-2 flex-1 bg-border" /> : null}
            <span
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold tabular-nums',
                done && 'border-primary bg-primary text-primary-foreground',
                active && 'border-primary bg-card text-primary',
                !done && !active && 'border-border bg-muted text-muted-foreground',
              )}
              aria-current={active ? 'step' : undefined}
            >
              {done ? <Check className="h-3 w-3" aria-hidden="true" /> : item.id}
            </span>
            <span
              className={cn(
                'min-w-0 truncate text-[11px] font-medium',
                active ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {item.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function RegisterPage() {
  const { signUp, user, refreshProfile } = useAuth();
  const location = useCountryLocation();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<RegisterForm>(INITIAL_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [trialDays, setTrialDays] = useState(7);
  const [cities, setCities] = useState<Awaited<ReturnType<typeof fetchCities>>>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [pendingSetup, setPendingSetup] = useState<{
    name: string;
    accountType: AccountType;
    city: string;
    countryCode: string;
    phone: string;
  } | null>(null);
  const setupStartedRef = useRef(false);

  useEffect(() => {
    setForm((current) => ({
      ...current,
      countryCode: location.countryCode,
      phone: !current.phone.trim() || /^\+\d{1,4}\s*$/.test(current.phone) ? `${location.country.dialingCode} ` : current.phone,
    }));
  }, [location.countryCode, location.country.dialingCode]);

  useEffect(() => {
    let active = true;
    fetchTrialSettings()
      .then((settings) => {
        if (active) setTrialDays(settings.enabled ? settings.days : 0);
      })
      .catch(() => {
        /* durée par défaut conservée */
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchCities(form.countryCode)
      .then((data) => {
        if (active) setCities(data);
      })
      .catch((error: Error) => {
        console.error('Chargement des villes impossible', error.message);
      })
      .finally(() => {
        if (active) setCitiesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [form.countryCode]);

  /* Once the session is live, create the professional record and open the dashboard. */
  useEffect(() => {
    if (!pendingSetup || !user || setupStartedRef.current) return;
    setupStartedRef.current = true;
    void (async () => {
      try {
        await createBusiness({
          ownerId: user.id,
          name: pendingSetup.name,
          accountType: pendingSetup.accountType,
          city: pendingSetup.city,
          countryCode: pendingSetup.countryCode,
          phone: pendingSetup.phone,
        });
      } catch (error) {
        console.error('Création de la fiche professionnelle impossible', error);
      }
      try {
        await refreshProfile();
      } catch (error) {
        console.error('Rafraîchissement du profil impossible', error);
      }
      navigate('/pro', { replace: true });
    })();
  }, [pendingSetup, user, refreshProfile, navigate]);

  function update<K extends keyof RegisterForm>(key: K, value: RegisterForm[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[key]) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }

  function goNext() {
    const stepErrors = validateStep(step, form);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) {
      toast.error('Corrigez les champs signalés pour continuer.');
      return;
    }
    setStep((value) => Math.min(STEPS.length, value + 1));
  }

  function goBack() {
    setErrors({});
    setSubmitError(null);
    setStep((value) => Math.max(1, value - 1));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const stepErrors = validateStep(3, form);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) {
      toast.error('Vérifiez les champs signalés avant de créer votre compte.');
      return;
    }

    setSubmitError(null);
    setSubmitting(true);

    const { error, needsConfirmation } = await signUp({
      email: form.email.trim(),
      password: form.password,
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      username: normalizeUsername(form.username),
      city: form.city,
      countryCode: form.countryCode,
      phone: form.phone.trim(),
      accountType: form.accountType as AccountType,
      secretQuestion: form.secretQuestion,
      secretAnswer: form.secretAnswer.trim(),
      secretPhrase: form.secretPhrase.trim(),
    });

    if (error) {
      setSubmitting(false);
      setSubmitError(error.message);
      toast.error(error.message);
      return;
    }

    if (needsConfirmation) {
      setSubmitting(false);
      setConfirmationEmail(form.email.trim());
      toast.success('Compte créé. Vérifiez votre boîte mail pour l’activer.');
      return;
    }

    setPendingSetup({
      name: `${form.firstName.trim()} ${form.lastName.trim()}`,
      accountType: form.accountType as AccountType,
      city: form.city,
      countryCode: form.countryCode,
      phone: form.phone.trim(),
    });
  }

  if (confirmationEmail) {
    return (
      <div className="auth-canvas flex min-h-screen flex-col items-center justify-center px-4 py-10">
        <Link to="/" className="mb-5 flex w-fit items-center" aria-label="Mozice — accueil">
          <BrandLogo className="h-9 md:h-11" />
        </Link>

        <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-border bg-card shadow-card">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-primary" />

          <div className="p-5 md:p-6">
            <div className="flex justify-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
                <MailCheck className="h-5 w-5" aria-hidden="true" />
              </span>
            </div>

            <h1 className="mt-4 text-center font-heading text-xl font-extrabold tracking-tight text-balance md:text-2xl">
              Vérifiez votre boîte mail
            </h1>
            <p className="mt-2 text-center text-[13px] leading-relaxed text-pretty text-muted-foreground">
              Un lien d’activation a été envoyé à{' '}
              <span className="font-semibold text-foreground">{confirmationEmail}</span>. Cliquez sur ce lien pour
              activer votre compte, puis connectez-vous.
            </p>
            <p className="mt-2 text-center text-[11px] leading-relaxed text-pretty text-muted-foreground">
              Pensez à vérifier vos courriers indésirables si le message n’apparaît pas dans les minutes qui suivent.
            </p>

            <Button asChild className="mt-5 min-h-11 w-full">
              <Link to="/login">Aller à la connexion</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const checks = passwordChecks(form.password);

  return (
    <div className="auth-canvas flex min-h-screen flex-col items-center justify-center px-4 py-8 md:py-12">
      <Link to="/" className="mb-5 flex w-fit items-center md:mb-6" aria-label="Mozice — accueil">
        <BrandLogo className="h-9 md:h-11" />
      </Link>

      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-primary" />

        <div className="p-4 md:p-5">
          <div className="flex justify-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground md:text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              Inscription professionnelle
            </span>
          </div>

          <h1 className="mt-3 text-center font-heading text-xl font-extrabold tracking-tight text-balance md:text-2xl">
            Créer un compte professionnel
          </h1>
          <p className="mx-auto mt-1.5 max-w-md text-center text-[12px] leading-relaxed text-pretty text-muted-foreground md:text-[13px]">
            Publiez votre établissement en trois étapes
            {trialDays > 0
              ? ` et profitez de ${trialDays} jour${trialDays > 1 ? 's' : ''} d’essai gratuit.`
              : ' et démarrez dès aujourd’hui.'}
          </p>

          <StepIndicator current={step} />

          <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
            {step === 1 ? (
              <div className="space-y-3">
                <SectionTitle icon={User} title="Identité" hint="Vos informations personnelles" />

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="reg-firstName" required>
                      Prénom
                    </FieldLabel>
                    <div className="relative">
                      <User className={FIELD_ICON_CLASS} aria-hidden="true" />
                      <Input
                        id="reg-firstName"
                        autoComplete="given-name"
                        placeholder="Amina"
                        value={form.firstName}
                        onChange={(event) => update('firstName', event.target.value)}
                        className={cn(FIELD_CLASS, 'pl-8')}
                        disabled={submitting}
                        aria-invalid={Boolean(errors.firstName)}
                        required
                      />
                    </div>
                    <FieldError message={errors.firstName} />
                  </div>

                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="reg-lastName" required>
                      Nom
                    </FieldLabel>
                    <div className="relative">
                      <User className={FIELD_ICON_CLASS} aria-hidden="true" />
                      <Input
                        id="reg-lastName"
                        autoComplete="family-name"
                        placeholder="Diallo"
                        value={form.lastName}
                        onChange={(event) => update('lastName', event.target.value)}
                        className={cn(FIELD_CLASS, 'pl-8')}
                        disabled={submitting}
                        aria-invalid={Boolean(errors.lastName)}
                        required
                      />
                    </div>
                    <FieldError message={errors.lastName} />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <FieldLabel htmlFor="reg-username" required>
                    Nom d’utilisateur
                  </FieldLabel>
                  <div className="relative">
                    <AtSign className={FIELD_ICON_CLASS} aria-hidden="true" />
                    <Input
                      id="reg-username"
                      autoComplete="username"
                      spellCheck={false}
                      placeholder="amina_diallo"
                      value={form.username}
                      onChange={(event) => update('username', event.target.value)}
                      className={cn(FIELD_CLASS, 'pl-8')}
                      disabled={submitting}
                      aria-invalid={Boolean(errors.username)}
                      aria-describedby="reg-username-hint"
                      required
                    />
                  </div>
                  <p id="reg-username-hint" className="text-[11px] leading-relaxed text-muted-foreground">
                    2 à 40 caractères : lettres (accents acceptés), chiffres, espaces, tiret, apostrophe, point et tiret bas.
                  </p>
                  <FieldError message={errors.username} />
                </div>

                <div className="h-px bg-border" />

                <SectionTitle icon={MapPin} title="Coordonnées" hint="Ville, téléphone et e-mail" />

                <div className="space-y-1.5">
                  <FieldLabel htmlFor="reg-country" required>Pays</FieldLabel>
                  <Select value={form.countryCode} onValueChange={(code) => {
                    const dial = getCountry(code).dialingCode;
                    update('countryCode', code);
                    update('phone', `${dial} `);
                    location.setCountryCode(code);
                  }} disabled={submitting}>
                    <SelectTrigger id="reg-country" className={FIELD_CLASS}><SelectValue /></SelectTrigger>
                    <SelectContent>{COUNTRIES.map((item) => <SelectItem key={item.code} value={item.code}><CountryOptionLabel code={item.code} name={item.name} dialingCode={item.dialingCode} /></SelectItem>)}</SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="reg-city" required>Ville</FieldLabel>
                    <Input id="reg-city" list="reg-city-options" autoComplete="address-level2"
                      placeholder={citiesLoading ? 'Saisissez votre ville' : 'Choisissez ou saisissez une ville'}
                      value={form.city} onChange={(event) => update('city', event.target.value)}
                      className={FIELD_CLASS} disabled={submitting} aria-invalid={Boolean(errors.city)} required />
                    <datalist id="reg-city-options">{cities.map((city) => <option key={city.id} value={city.name} />)}</datalist>
                    <p className="text-[11px] text-muted-foreground">La liste ne contient que les villes du pays choisi; une autre ville peut être saisie.</p>
                    <FieldError message={errors.city} />
                  </div>

                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="reg-phone" required>
                      Téléphone
                    </FieldLabel>
                    <div className="relative">
                      <Phone className={FIELD_ICON_CLASS} aria-hidden="true" />
                      <Input
                        id="reg-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        placeholder="+242 06 000 00 00"
                        value={form.phone}
                        onChange={(event) => update('phone', event.target.value)}
                        className={cn(FIELD_CLASS, 'pl-8')}
                        disabled={submitting}
                        aria-invalid={Boolean(errors.phone)}
                        required
                      />
                    </div>
                    <FieldError message={errors.phone} />
                  </div>
                </div>

                <p className="mb-3 text-[11px] leading-relaxed text-muted-foreground">La détection du pays est estimée par adresse IP; Mozice ne conserve pas l’adresse IP. Vous pouvez modifier ce choix ci-dessus.</p>

                <div className="space-y-1.5">
                  <FieldLabel htmlFor="reg-email" required>
                    Adresse e-mail
                  </FieldLabel>
                  <div className="relative">
                    <Mail className={FIELD_ICON_CLASS} aria-hidden="true" />
                    <Input
                      id="reg-email"
                      type="email"
                      spellCheck={false}
                      inputMode="email"
                      autoComplete="email"
                      placeholder="vous@etablissement.com"
                      value={form.email}
                      onChange={(event) => update('email', event.target.value)}
                      className={cn(FIELD_CLASS, 'pl-8')}
                      disabled={submitting}
                      aria-invalid={Boolean(errors.email)}
                      required
                    />
                  </div>
                  <FieldError message={errors.email} />
                </div>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="space-y-3">
                <SectionTitle icon={Store} title="Activité" hint="Votre secteur sur Mozice" />

                <fieldset className="space-y-1.5">
                  <legend className="sr-only">Type de compte</legend>
                  <RadioGroup
                    value={form.accountType}
                    onValueChange={(value) => update('accountType', value as AccountType)}
                    className="grid grid-cols-1 gap-2 md:grid-cols-2"
                    disabled={submitting}
                  >
                    {ACCOUNT_TYPES.map((type) => {
                      const Icon = TYPE_ICONS[type.value];
                      const active = form.accountType === type.value;
                      return (
                        <label
                          key={type.value}
                          htmlFor={`account-${type.value}`}
                          className={cn(
                            'flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 transition-colors',
                            active ? 'border-primary bg-primary/5' : 'border-border bg-card hover:bg-muted',
                          )}
                        >
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                              active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                            )}
                          >
                            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1 text-[12px] font-medium leading-tight">{type.label}</span>
                          <RadioGroupItem
                            value={type.value}
                            id={`account-${type.value}`}
                            className="h-3.5 w-3.5 shrink-0"
                          />
                        </label>
                      );
                    })}
                  </RadioGroup>
                  <FieldError message={errors.accountType} />
                </fieldset>

                <div className="h-px bg-border" />

                <SectionTitle icon={Lock} title="Sécurité" hint="Mot de passe de connexion" />

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="reg-password" required>
                      Mot de passe
                    </FieldLabel>
                    <div className="relative">
                      <Lock className={FIELD_ICON_CLASS} aria-hidden="true" />
                      <Input
                        id="reg-password"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Mot de passe solide"
                        value={form.password}
                        onChange={(event) => update('password', event.target.value)}
                        className={cn(FIELD_CLASS, 'pl-8')}
                        disabled={submitting}
                        aria-invalid={Boolean(errors.password)}
                        aria-describedby="reg-password-rules"
                        required
                      />
                    </div>
                    <FieldError message={errors.password} />
                  </div>

                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="reg-confirmPassword" required>
                      Confirmation
                    </FieldLabel>
                    <div className="relative">
                      <Lock className={FIELD_ICON_CLASS} aria-hidden="true" />
                      <Input
                        id="reg-confirmPassword"
                        type="password"
                        autoComplete="new-password"
                        placeholder="Répétez le mot de passe"
                        value={form.confirmPassword}
                        onChange={(event) => update('confirmPassword', event.target.value)}
                        className={cn(FIELD_CLASS, 'pl-8')}
                        disabled={submitting}
                        aria-invalid={Boolean(errors.confirmPassword)}
                        required
                      />
                    </div>
                    <FieldError message={errors.confirmPassword} />
                  </div>
                </div>

                <ul id="reg-password-rules" className="grid grid-cols-2 gap-x-3 gap-y-1">
                  {checks.map((check) => (
                    <li
                      key={check.label}
                      className={cn(
                        'flex items-center gap-1.5 text-[11px]',
                        check.ok ? 'text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {check.ok ? (
                        <Check className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                      ) : (
                        <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      <span className="min-w-0">{check.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="space-y-3">
                <SectionTitle icon={ShieldCheck} title="Sécurité" hint="Récupération de votre compte" />

                <div className="space-y-1.5">
                  <FieldLabel htmlFor="reg-secretQuestion" required>
                    Question secrète
                  </FieldLabel>
                  <Select
                    value={form.secretQuestion}
                    onValueChange={(value) => update('secretQuestion', value)}
                    disabled={submitting}
                  >
                    <SelectTrigger
                      id="reg-secretQuestion"
                      className={FIELD_CLASS}
                      aria-invalid={Boolean(errors.secretQuestion)}
                    >
                      <SelectValue placeholder="Choisissez une question" />
                    </SelectTrigger>
                    <SelectContent>
                      {SECRET_QUESTIONS.map((question) => (
                        <SelectItem key={question} value={question}>
                          {question}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError message={errors.secretQuestion} />
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="reg-secretAnswer" required>
                      Réponse secrète
                    </FieldLabel>
                    <div className="relative">
                      <HelpCircle className={FIELD_ICON_CLASS} aria-hidden="true" />
                      <Input
                        id="reg-secretAnswer"
                        autoComplete="off"
                        placeholder="Votre réponse"
                        value={form.secretAnswer}
                        onChange={(event) => update('secretAnswer', event.target.value)}
                        className={cn(FIELD_CLASS, 'pl-8')}
                        disabled={submitting}
                        aria-invalid={Boolean(errors.secretAnswer)}
                        required
                      />
                    </div>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Demandée par le support pour vérifier votre identité.
                    </p>
                    <FieldError message={errors.secretAnswer} />
                  </div>

                  <div className="space-y-1.5">
                    <FieldLabel htmlFor="reg-secretPhrase" required>
                      Phrase secrète
                    </FieldLabel>
                    <div className="relative">
                      <KeyRound className={FIELD_ICON_CLASS} aria-hidden="true" />
                      <Input
                        id="reg-secretPhrase"
                        autoComplete="off"
                        placeholder="Une phrase facile à retenir"
                        value={form.secretPhrase}
                        onChange={(event) => update('secretPhrase', event.target.value)}
                        className={cn(FIELD_CLASS, 'pl-8')}
                        disabled={submitting}
                        aria-invalid={Boolean(errors.secretPhrase)}
                        required
                      />
                    </div>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      6 caractères minimum. Ne la partagez avec personne.
                    </p>
                    <FieldError message={errors.secretPhrase} />
                  </div>
                </div>

                <div className="h-px bg-border" />

                <SectionTitle icon={BadgeCheck} title="Validation" hint="Conditions d’utilisation" />

                <div className="space-y-2 rounded-lg border border-border bg-muted p-2.5">
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id="reg-terms"
                      checked={form.acceptTerms}
                      onCheckedChange={(checked) => update('acceptTerms', checked === true)}
                      disabled={submitting}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <Label htmlFor="reg-terms" className="text-[12px] font-normal leading-snug">
                        J’accepte les conditions générales
                      </Label>
                      <Link
                        to="/legal"
                        className="block text-[11px] font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Lire les conditions générales
                      </Link>
                      <FieldError message={errors.acceptTerms} />
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Checkbox
                      id="reg-privacy"
                      checked={form.acceptPrivacy}
                      onCheckedChange={(checked) => update('acceptPrivacy', checked === true)}
                      disabled={submitting}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <Label htmlFor="reg-privacy" className="text-[12px] font-normal leading-snug">
                        J’accepte la politique de confidentialité
                      </Label>
                      <Link
                        to="/legal#privacy"
                        className="block text-[11px] font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Lire la politique de confidentialité
                      </Link>
                      <FieldError message={errors.acceptPrivacy} />
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {submitError ? (
              <Alert variant="destructive" className="py-2.5">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <AlertDescription className="text-[12px]">{submitError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-2 pt-1 md:flex-row md:items-center">
              {step > 1 ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={goBack}
                  className="min-h-11 w-full md:w-auto"
                  disabled={submitting}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Retour
                </Button>
              ) : null}

              {step < STEPS.length ? (
                <Button type="button" onClick={goNext} className="min-h-11 w-full md:w-auto md:flex-1">
                  Continuer
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : (
                <Button type="submit" className="min-h-11 w-full md:w-auto md:flex-1" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Création du compte…
                    </>
                  ) : (
                    <>
                      Créer mon compte
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </Button>
              )}
            </div>
          </form>

          <div className="mt-4 border-t border-border pt-3 text-center">
            <p className="text-[12px] text-muted-foreground">
              Déjà un compte ?{' '}
              <Link to="/login" className="font-semibold text-primary underline-offset-4 hover:underline">
                Se connecter
              </Link>
            </p>
            <p className="mt-1 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
              <Link to="/pricing" className="underline-offset-4 hover:text-foreground hover:underline">
                Découvrir nos tarifs
              </Link>
              <span aria-hidden="true">·</span>
              <Link to="/" className="underline-offset-4 hover:text-foreground hover:underline">
                Retour au site public
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
