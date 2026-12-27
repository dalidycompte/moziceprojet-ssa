import { ArrowRight, Camera, CheckCircle2, ClipboardList, Compass, LogIn, MessageCircle, Search, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { fetchPlatformSettings } from '@/services/api';

const GUIDE_ASSET = (name: string) => `${import.meta.env.BASE_URL}images/mozice-guide/${name}`;
const USER_STEPS = [
  { icon: Search, title: 'Recherchez', text: 'Depuis l’accueil, choisissez Hôtels, Appartements, Restaurants ou Location de voitures. Utilisez la ville, les filtres et les catégories pour affiner votre recherche.' },
  { icon: Compass, title: 'Comparez', text: 'Ouvrez une annonce pour consulter les photos, tarifs, équipements, services, localisation et informations de contact.' },
  { icon: MessageCircle, title: 'Contactez', text: 'Utilisez le téléphone ou WhatsApp affiché sur l’annonce pour poser vos questions et organiser directement votre réservation avec le professionnel.' },
];
const ACCOUNT_STEPS = [
  { icon: UserPlus, title: 'Créez votre compte', text: 'Ouvrez Plus, choisissez Inscription professionnelle, renseignez vos informations et sélectionnez votre activité : hôtel, appartement, restaurant ou location de voitures.' },
  { icon: LogIn, title: 'Connectez-vous', text: 'Après confirmation de votre adresse e-mail, connectez-vous à votre espace professionnel pour compléter votre fiche et accéder à vos annonces.' },
  { icon: ClipboardList, title: 'Complétez votre profil', text: 'Ajoutez le nom de votre établissement, la ville, les coordonnées, le logo et les informations utiles qui seront visibles par les clients.' },
  { icon: Camera, title: 'Publiez votre annonce', text: 'Ajoutez une description, des photos, les tarifs, les équipements et les services adaptés à votre catégorie. Envoyez l’annonce pour validation.' },
];
function StepCard({ step, index }: { step: (typeof USER_STEPS)[number]; index: number }) { const Icon = step.icon; return <article className="relative rounded-xl border border-border bg-card p-4 shadow-card md:p-5"><span className="absolute right-4 top-4 text-xs font-bold text-primary">0{index + 1}</span><span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span><h3 className="mt-4 text-base font-semibold">{step.title}</h3><p className="mt-2 text-sm leading-relaxed text-pretty text-muted-foreground">{step.text}</p></article>; }

export default function HowItWorksPage() {
  // Tant que les réglages administrateur ne sont pas chargés, on n'affiche
  // aucune image : cela évite de voir d'abord l'ancienne image par défaut,
  // puis la nouvelle image ajoutée par l'administrateur.
  const [images, setImages] = useState<{ hero: string; advice: string } | null>(null);
  useEffect(() => { let active = true; fetchPlatformSettings().then((settings) => { if (active) setImages({ hero: typeof settings.how_it_works_hero_image_url === 'string' && settings.how_it_works_hero_image_url ? settings.how_it_works_hero_image_url : GUIDE_ASSET('mobile-account.png'), advice: typeof settings.how_it_works_advice_image_url === 'string' && settings.how_it_works_advice_image_url ? settings.how_it_works_advice_image_url : GUIDE_ASSET('cars.webp') }); }).catch(() => { if (active) setImages({ hero: GUIDE_ASSET('mobile-account.png'), advice: GUIDE_ASSET('cars.webp') }); }); return () => { active = false; }; }, []);
  return <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-6 md:py-10">
    <section className="grid overflow-hidden rounded-2xl border border-border bg-card shadow-card md:grid-cols-[1.1fr_0.9fr]"><div className="p-5 md:p-10"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Guide Mozice</p><h1 className="mt-2 text-2xl font-bold tracking-tight text-balance md:text-4xl">Comment ça marche ?</h1><p className="mt-4 text-sm leading-relaxed text-pretty text-muted-foreground md:text-base">Découvrez comment trouver un établissement, créer un compte professionnel et publier une annonce en quelques étapes.</p><div className="mt-5 flex flex-wrap gap-2"><Button asChild><Link to="/hotels">Commencer à explorer <ArrowRight className="ml-2 h-4 w-4" /></Link></Button><Button asChild variant="outline"><Link to="/register">Créer un compte</Link></Button></div></div><div className="bg-muted p-3 md:p-5">{images ? <img src={images.hero} alt="Exemple de parcours de création de compte sur téléphone" className="h-full max-h-80 w-full rounded-xl object-cover object-center md:max-h-full" /> : null}</div></section>
    <section className="mt-8"><div className="mb-4"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Pour les visiteurs</p><h2 className="mt-1 text-xl font-bold md:text-2xl">Trouver et contacter un professionnel</h2></div><div className="grid gap-4 md:grid-cols-3">{USER_STEPS.map((step, index) => <StepCard key={step.title} step={index === 0 ? { ...step, icon: Compass } : step} index={index} />)}</div></section>
    <section className="mt-8"><div className="mb-4"><p className="text-xs font-semibold uppercase tracking-wide text-primary">Pour les professionnels</p><h2 className="mt-1 text-xl font-bold md:text-2xl">Créer un compte et publier une annonce</h2></div><div className="grid gap-4 md:grid-cols-2">{ACCOUNT_STEPS.map((step, index) => <StepCard key={step.title} step={step} index={index} />)}</div></section>
    <section className="mt-8 overflow-hidden rounded-xl border border-border bg-card shadow-card md:grid md:grid-cols-2">{images ? <img src={images.advice} alt="Véhicules présentés sur une annonce de location" className="h-56 w-full object-cover md:h-full" /> : <div className="h-56 w-full bg-muted md:h-full" />}<div className="p-5 md:p-8"><h2 className="text-xl font-bold">Conseils pour une bonne annonce</h2><ul className="mt-4 space-y-3 text-sm leading-relaxed text-pretty text-muted-foreground"><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Utilisez des photos nettes, bien éclairées et prises sous plusieurs angles.</li><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Renseignez les tarifs, équipements, services et coordonnées avec précision.</li><li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Choisissez la bonne catégorie pour afficher le formulaire adapté à votre activité.</li></ul></div></section>
    <p className="mt-6 text-center text-xs text-muted-foreground">Les visuels sont illustratifs. Les fonctionnalités disponibles peuvent évoluer avec les mises à jour de Mozice.</p>
  </div>;
}
