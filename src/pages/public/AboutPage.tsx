import { Building2, Car, Heart, MapPin, ShieldCheck, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { fetchPlatformSettings } from '@/services/api';

const GUIDE_ASSET = (name: string) => `${import.meta.env.BASE_URL}images/mozice-guide/${name}`;

const VALUES = [
  { icon: Users, title: 'Une plateforme simple', description: 'Mozice rassemble les voyageurs, les habitants et les professionnels sur une interface claire, pensée pour être utilisée sur téléphone comme sur ordinateur.' },
  { icon: ShieldCheck, title: 'Des informations utiles', description: 'Les annonces présentent les photos, équipements, services, tarifs et coordonnées nécessaires pour comparer et contacter un établissement.' },
  { icon: Heart, title: 'Une expérience locale', description: 'Notre objectif est de faciliter la découverte des hôtels, appartements, restaurants et véhicules disponibles autour de vous.' },
];

export default function AboutPage() {
  // Tant que les réglages administrateur ne sont pas chargés, on n'affiche
  // aucune image : cela évite de voir d'abord l'ancienne image par défaut,
  // puis la nouvelle image ajoutée par l'administrateur.
  const [images, setImages] = useState<{ hero: string; housing: string; local: string; mobility: string } | null>(null);

  useEffect(() => {
    let active = true;
    fetchPlatformSettings().then((settings) => {
      if (!active) return;
      setImages({
        hero: typeof settings.about_hero_image_url === 'string' && settings.about_hero_image_url ? settings.about_hero_image_url : GUIDE_ASSET('hospitality.jpg'),
        housing: typeof settings.about_housing_image_url === 'string' && settings.about_housing_image_url ? settings.about_housing_image_url : GUIDE_ASSET('apartment.jpg'),
        local: typeof settings.about_local_image_url === 'string' && settings.about_local_image_url ? settings.about_local_image_url : GUIDE_ASSET('hospitality.jpg'),
        mobility: typeof settings.about_mobility_image_url === 'string' && settings.about_mobility_image_url ? settings.about_mobility_image_url : GUIDE_ASSET('cars.webp'),
      });
    }).catch(() => {
      if (!active) return;
      setImages({ hero: GUIDE_ASSET('hospitality.jpg'), housing: GUIDE_ASSET('apartment.jpg'), local: GUIDE_ASSET('hospitality.jpg'), mobility: GUIDE_ASSET('cars.webp') });
    });
    return () => { active = false; };
  }, []);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 md:px-6 md:py-10">
      <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="grid gap-0 md:grid-cols-2">
          <div className="flex flex-col justify-center p-5 md:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">À propos de nous</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-balance md:text-4xl">Mozice, tout ce qu’il vous faut au même endroit.</h1>
            <p className="mt-4 text-sm leading-relaxed text-pretty text-muted-foreground md:text-base">Mozice est une plateforme de découverte et de mise en relation. Nous aidons les utilisateurs à trouver un hébergement, un restaurant ou une voiture de location, puis à contacter directement le professionnel.</p>
            <div className="mt-5 flex flex-wrap gap-2"><Button asChild><Link to="/hotels">Explorer les annonces</Link></Button><Button asChild variant="outline"><Link to="/how-it-works">Voir comment ça marche</Link></Button></div>
          </div>
          <div className="min-h-64 bg-muted">{images ? <img loading="lazy" decoding="async" src={images.hero} alt="Établissement accueillant présenté sur Mozice" className="h-full w-full object-cover" /> : null}</div>
        </div>
      </section>
      <section className="mt-8 grid gap-4 md:grid-cols-3">{VALUES.map(({ icon: Icon, title, description }) => <article key={title} className="rounded-xl border border-border bg-card p-5 shadow-card"><span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span><h2 className="mt-4 text-base font-semibold">{title}</h2><p className="mt-2 text-sm leading-relaxed text-pretty text-muted-foreground">{description}</p></article>)}</section>
      <section className="mt-8 grid gap-4 md:grid-cols-3">
        <article className="overflow-hidden rounded-xl border border-border bg-card shadow-card">{images ? <img loading="lazy" decoding="async" src={images.housing} alt="Appartement proposé à la location" className="h-44 w-full object-cover" /> : <div className="h-44 w-full bg-muted" />}<div className="p-4"><div className="flex items-center gap-2 font-semibold"><Building2 className="h-4 w-4 text-primary" /> Hébergements</div><p className="mt-2 text-sm text-muted-foreground">Trouvez un hôtel ou un appartement selon votre destination et vos besoins.</p></div></article>
        <article className="overflow-hidden rounded-xl border border-border bg-card shadow-card">{images ? <img loading="lazy" decoding="async" src={images.local} alt="Restaurant et services locaux" className="h-44 w-full object-cover" /> : <div className="h-44 w-full bg-muted" />}<div className="p-4"><div className="flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4 text-primary" /> Sorties et proximité</div><p className="mt-2 text-sm text-muted-foreground">Explorez les restaurants et les établissements accessibles autour de vous.</p></div></article>
        <article className="overflow-hidden rounded-xl border border-border bg-card shadow-card">{images ? <img loading="lazy" decoding="async" src={images.mobility} alt="Véhicules disponibles à la location" className="h-44 w-full object-cover" /> : <div className="h-44 w-full bg-muted" />}<div className="p-4"><div className="flex items-center gap-2 font-semibold"><Car className="h-4 w-4 text-primary" /> Mobilité</div><p className="mt-2 text-sm text-muted-foreground">Comparez les véhicules de location, leurs caractéristiques et leurs conditions.</p></div></article>
      </section>
      <p className="mt-6 text-center text-xs text-muted-foreground">Les visuels de cette page sont illustratifs. Les disponibilités et informations réelles sont celles publiées par chaque professionnel.</p>
    </div>
  );
}
