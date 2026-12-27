import { cn } from '@/lib/utils';

/**
 * Logo officiel Mozice (emblème + mot-symbole) — à utiliser sur les surfaces claires.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}images/logo/mozice-logo.png`}
      alt="Mozice"
      width={1629}
      height={573}
      className={cn('w-auto object-contain', className)}
    />
  );
}

/**
 * Emblème seul — pour les surfaces sombres, posé sur une pastille blanche.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src={`${import.meta.env.BASE_URL}images/logo/mozice-mark.png`}
      alt=""
      aria-hidden="true"
      width={592}
      height={573}
      className={cn('object-contain', className)}
    />
  );
}

/**
 * Marque sur fond encre : pastille blanche + emblème + nom de l'espace.
 */
export function BrandLockup({
  label,
  className,
  markClassName,
  labelClassName,
}: {
  label: string;
  className?: string;
  markClassName?: string;
  labelClassName?: string;
}) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white p-1">
        <BrandMark className={cn('h-full w-full', markClassName)} />
      </span>
      <span className={cn('font-heading text-sm font-extrabold leading-tight', labelClassName)}>{label}</span>
    </span>
  );
}
