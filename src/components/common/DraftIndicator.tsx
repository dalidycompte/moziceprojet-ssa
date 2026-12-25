import { AlertCircle, Check, CloudUpload, Loader2 } from 'lucide-react';
import type { DraftStatus } from '@/hooks/use-form-draft';
import { cn } from '@/lib/utils';

interface DraftIndicatorProps {
  status: DraftStatus;
  savedAt: number | null;
  className?: string;
}

function formatTime(stamp: number): string {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(stamp));
}

/** Indicateur discret confirmant que la saisie est sauvegardée automatiquement. */
export function DraftIndicator({ status, savedAt, className }: DraftIndicatorProps) {
  const label =
    status === 'saving'
      ? 'Enregistrement…'
      : status === 'saved' && savedAt
        ? `Brouillon enregistré à ${formatTime(savedAt)}`
        : status === 'error'
          ? 'Sauvegarde locale indisponible'
          : 'Sauvegarde automatique activée';

  const Icon = status === 'saving' ? Loader2 : status === 'saved' ? Check : status === 'error' ? AlertCircle : CloudUpload;

  return (
    <p
      aria-live="polite"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-[11px] text-muted-foreground',
        status === 'saved' && 'border-primary/30 bg-primary/5 text-primary',
        status === 'error' && 'border-destructive/30 bg-destructive/5 text-destructive',
        className,
      )}
    >
      <Icon className={cn('h-3.5 w-3.5 shrink-0', status === 'saving' && 'animate-spin')} aria-hidden="true" />
      <span className="min-w-0 truncate">{label}</span>
    </p>
  );
}
