import { useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Drapeau en image (PNG embarqué dans public/flags), jamais en emoji Unicode :
 * Windows et certains navigateurs desktop ne composent pas les emojis
 * régionaux et affichent alors les lettres du code pays (ex. « CG »).
 * Le PNG s’affiche donc de façon identique sur ordinateur, tablette,
 * smartphone et dans l’application Android, même hors ligne.
 */
export function countryFlagSrc(code: string): string {
  return `${import.meta.env.BASE_URL}flags/${code.trim().toLowerCase()}.png`;
}

export function CountryFlag({
  code,
  name,
  className,
}: {
  code: string;
  /** Nom du pays, utilisé comme libellé accessible. */
  name?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const normalized = code.trim().toUpperCase();

  if (!/^[A-Z]{2}$/.test(normalized) || failed) {
    return (
      <span
        role="img"
        aria-label={name ? `Drapeau : ${name}` : undefined}
        title={name}
        className={cn(
          'inline-flex h-4 w-6 shrink-0 select-none items-center justify-center rounded-[2px] border border-border bg-muted text-[8px] font-bold leading-none text-muted-foreground',
          className,
        )}
      >
        {/^[A-Z]{2}$/.test(normalized) ? normalized : '••'}
      </span>
    );
  }

  return (
    <img
      src={countryFlagSrc(normalized)}
      alt={name ? `Drapeau : ${name}` : ''}
      role={name ? undefined : 'img'}
      aria-label={name ? undefined : `Drapeau : ${normalized}`}
      title={name}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailed(true)}
      className={cn('inline-block h-4 w-6 shrink-0 select-none rounded-[2px] object-cover ring-1 ring-black/10', className)}
    />
  );
}
