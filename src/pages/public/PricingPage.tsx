import { ArrowRight, Building2, Car, Check, Home, Sparkles, UtensilsCrossed } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import PageMeta from '@/components/common/PageMeta';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ACCOUNT_TYPES } from '@/lib/constants';
import { formatCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';
import { fetchPlans, fetchPlatformSettings } from '@/services/api';
import type { AccountType, BillingPeriod, SubscriptionPlan } from '@/types/types';

const CATEGORY_ICON: Record<AccountType, typeof Building2> = {
  hotel: Building2,
  apartment: Home,
  restaurant: UtensilsCrossed,
  car_rental: Car,
};

const CATEGORY_TAGLINE: Record<AccountType, string> = {
  hotel: 'Hôtels et établissements hôteliers',
  apartment: 'Appartements et résidences meublées',
  restaurant: 'Restaurants, bars et restauration',
  car_rental: 'Agences de location de véhicules',
};

const INCLUDED = [
  'Annonces illimitées avec photos et vidéos',
  'Géolocalisation automatique de votre établissement',
  'Bouton WhatsApp et contacts directs',
  'Messagerie client centralisée',
  'Avis clients et réponses publiques',
  'Statistiques de visibilité et de contacts',
];

const FAQ = [
  {
    question: "Comment fonctionne l'essai gratuit ?",
    answer:
      "Chaque nouveau compte professionnel bénéficie d'une période d'essai complète, sans engagement et sans carte bancaire. À la fin de l'essai, vous choisissez la formule adaptée à votre activité pour continuer à publier.",
  },
  {
    question: 'Puis-je changer de formule ou de secteur ?',
    answer:
      "Oui. Vous pouvez passer de la formule mensuelle à la formule annuelle à tout moment depuis votre espace Abonnement. Le changement prend effet immédiatement, au prorata de la période restante.",
  },
  {
    question: 'Quels moyens de paiement acceptez-vous ?',
    answer:
      "Les paiements sont réglés en francs CFA (XAF) par mobile money ou virement, directement depuis votre espace professionnel. Une facture est générée pour chaque règlement.",
  },
  {
    question: 'Que se passe-t-il si mon abonnement expire ?',
    answer:
      "Vos annonces restent enregistrées mais sont suspendues et masquées du site public jusqu'au renouvellement. Vous recevez une alerte avant l'échéance pour éviter toute interruption.",
  },
];

export default function PricingPage() {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [trialDays, setTrialDays] = useState(7);
  const [freeMode, setFreeMode] = useState(false);
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [planRows, settings] = await Promise.all([fetchPlans(), fetchPlatformSettings()]);
      setPlans(Array.isArray(planRows) ? planRows : []);
      const days = Number(settings.trial_days ?? 7);
      setTrialDays(Number.isFinite(days) ? days : 7);
      setFreeMode(String(settings.platform_mode ?? 'paid') === 'free');
    } catch {
      setPlans([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const byCategory = useMemo(() => {
    const map = new Map<AccountType, SubscriptionPlan>();
    plans
      .filter((plan) => plan.billing_period === period)
      .forEach((plan) => {
        if (!map.has(plan.account_type)) map.set(plan.account_type, plan);
      });
    return map;
  }, [plans, period]);

  const yearlySaving = useMemo(() => {
    const monthly = plans.find((plan) => plan.billing_period === 'monthly');
    const yearly = plans.find((plan) => plan.billing_period === 'yearly');
    if (!monthly || !yearly) return null;
    const fullYear = Number(monthly.price) * 12;
    if (!fullYear) return null;
    const saving = Math.round(((fullYear - Number(yearly.price)) / fullYear) * 100);
    return saving > 0 ? saving : null;
  }, [plans]);

  return (
    <div className="bg-background">
      <PageMeta
        title="Tarifs et abonnements professionnels | Mozice"
        description="Découvrez les formules d'abonnement Mozice pour les hôtels, appartements, restaurants et agences de location de voitures au Congo. Essai gratuit sans engagement."
      />

      {/* En-tête */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto w-full max-w-5xl px-4 py-12 md:px-6 md:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Tarifs professionnels
            </span>
            <h1 className="mt-4 font-heading text-2xl font-extrabold tracking-tight text-balance md:text-4xl">
              Une formule claire pour chaque établissement
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-sm text-pretty leading-relaxed text-muted-foreground md:text-base">
              Publiez vos annonces, recevez des contacts directs et suivez votre visibilité. Sans commission sur vos
              réservations, sans engagement de durée.
            </p>
          </div>

          <div className="mt-8 flex flex-col items-center gap-3">
            <div
              role="group"
              aria-label="Période de facturation"
              className="inline-flex rounded-full border border-border bg-muted p-1"
            >
              <button
                type="button"
                onClick={() => setPeriod('monthly')}
                aria-pressed={period === 'monthly'}
                className={cn(
                  'min-h-10 rounded-full px-4 text-sm font-medium transition-colors',
                  period === 'monthly' ? 'bg-card text-foreground shadow-card' : 'text-muted-foreground',
                )}
              >
                Mensuel
              </button>
              <button
                type="button"
                onClick={() => setPeriod('yearly')}
                aria-pressed={period === 'yearly'}
                className={cn(
                  'min-h-10 rounded-full px-4 text-sm font-medium transition-colors',
                  period === 'yearly' ? 'bg-card text-foreground shadow-card' : 'text-muted-foreground',
                )}
              >
                Annuel
              </button>
            </div>
            {yearlySaving ? (
              <p className="text-xs font-medium text-primary">Jusqu'à {yearlySaving} % d'économie sur la formule annuelle</p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Formules */}
      <section className="mx-auto w-full max-w-5xl px-4 py-10 md:px-6 md:py-14">
        {freeMode ? (
          <div className="mb-6 rounded-lg border border-primary/30 bg-primary/10 p-4">
            <p className="text-sm font-semibold text-balance">La plateforme est actuellement en accès gratuit</p>
            <p className="mt-1 text-xs text-pretty text-muted-foreground">
              Toutes les annonces validées sont publiées sans abonnement. Les formules ci-dessous s'appliqueront dès le
              retour au mode payant.
            </p>
          </div>
        ) : null}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-80 w-full rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {ACCOUNT_TYPES.map((category) => {
              const plan = byCategory.get(category.value);
              const Icon = CATEGORY_ICON[category.value];
              const highlighted = category.value === 'hotel';
              return (
                <div
                  key={category.value}
                  className={cn(
                    'relative flex h-full flex-col overflow-hidden rounded-xl border bg-card p-5 shadow-card md:p-6',
                    highlighted ? 'border-primary/40' : 'border-border',
                  )}
                >
                  <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-primary" />

                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="truncate font-heading text-base font-bold">{category.plural}</h2>
                        <p className="truncate text-[11px] text-muted-foreground">{CATEGORY_TAGLINE[category.value]}</p>
                      </div>
                    </div>
                    {highlighted ? (
                      <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
                        Populaire
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-5">
                    {plan ? (
                      <>
                        <p className="flex flex-wrap items-baseline gap-1.5">
                          <span className="font-heading text-2xl font-extrabold tracking-tight md:text-3xl">
                            {formatCurrency(Number(plan.price), plan.currency)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            / {period === 'monthly' ? 'mois' : 'an'}
                          </span>
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {trialDays > 0 ? `${trialDays} jours d'essai gratuit inclus` : 'Sans période d’essai'}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-muted-foreground">Formule bientôt disponible.</p>
                    )}
                  </div>

                  <ul className="mt-5 flex-1 space-y-2">
                    {(plan?.features && plan.features.length > 0 ? plan.features : INCLUDED).map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-xs text-muted-foreground">
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                        <span className="min-w-0 text-pretty">{feature}</span>
                      </li>
                    ))}
                  </ul>

                  <Button asChild className="mt-6 min-h-11 w-full gap-2">
                    <Link to="/register">
                      Choisir cette formule
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        <p className="mt-6 text-center text-xs text-pretty text-muted-foreground">
          Les tarifs sont exprimés en francs CFA (XAF). Aucune commission n'est prélevée sur vos réservations.
        </p>
      </section>

      {/* Inclus dans toutes les formules */}
      <section className="border-y border-border bg-card">
        <div className="mx-auto w-full max-w-5xl px-4 py-10 md:px-6 md:py-14">
          <h2 className="font-heading text-xl font-extrabold tracking-tight text-balance md:text-2xl">
            Inclus dans toutes les formules
          </h2>
          <p className="mt-2 max-w-xl text-sm text-pretty text-muted-foreground">
            Les outils essentiels pour publier, être contacté et mesurer votre visibilité.
          </p>
          <ul className="mt-6 grid gap-3 md:grid-cols-2">
            {INCLUDED.map((item) => (
              <li key={item} className="flex items-start gap-2.5 rounded-lg border border-border bg-background p-3">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <span className="min-w-0 text-sm text-pretty">{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Questions fréquentes */}
      <section className="mx-auto w-full max-w-3xl px-4 py-10 md:px-6 md:py-14">
        <h2 className="font-heading text-xl font-extrabold tracking-tight text-balance md:text-2xl">
          Questions fréquentes
        </h2>
        <div className="mt-5 space-y-3">
          {FAQ.map((item) => (
            <details key={item.question} className="group rounded-lg border border-border bg-card p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">
                <span className="min-w-0 text-pretty">{item.question}</span>
                <span
                  aria-hidden="true"
                  className="shrink-0 text-lg leading-none text-muted-foreground transition-transform group-open:rotate-45"
                >
                  +
                </span>
              </summary>
              <p className="mt-2 text-xs text-pretty leading-relaxed text-muted-foreground">{item.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Appel à l'action */}
      <section className="mx-auto w-full max-w-5xl px-4 pb-14 md:px-6">
        <div className="rounded-xl border border-border bg-card p-6 text-center shadow-card md:p-10">
          <h2 className="font-heading text-xl font-extrabold tracking-tight text-balance md:text-2xl">
            Prêt à être trouvé par vos clients ?
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-sm text-pretty text-muted-foreground">
            Créez votre compte professionnel en quelques minutes et publiez votre première annonce dès aujourd'hui.
          </p>
          <div className="mt-5 flex flex-col items-center justify-center gap-2 md:flex-row">
            <Button asChild className="min-h-11 w-full gap-2 md:w-auto">
              <Link to="/register">
                Créer mon compte professionnel
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild variant="outline" className="min-h-11 w-full md:w-auto">
              <Link to="/login">J'ai déjà un compte</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
