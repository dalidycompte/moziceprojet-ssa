import { AlertCircle, Clock, Loader2, Trash2, Upload, Video } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { VIDEO_MAX_BYTES, uploadVideo } from '@/services/api';

interface VideoUploaderProps {
  userId: string;
  value: string;
  onChange: (url: string) => void;
  className?: string;
  resourceId?: string;
}

const ACCEPTED = 'video/mp4,video/webm,video/quicktime';
/** Durée maximale autorisée pour une vidéo d'annonce : 5 minutes. */
export const VIDEO_MAX_DURATION_SECONDS = 5 * 60;

function formatMo(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes} min ${String(rest).padStart(2, '0')} s`;
}

/** Lit la durée réelle du fichier vidéo via ses métadonnées locales. */
function readVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const element = document.createElement('video');
    element.preload = 'metadata';
    element.muted = true;
    const cleanup = () => {
      element.removeAttribute('src');
      element.load();
      URL.revokeObjectURL(url);
    };
    element.onloadedmetadata = () => {
      const duration = element.duration;
      cleanup();
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('La durée de cette vidéo est illisible. Choisissez un autre fichier.'));
        return;
      }
      resolve(duration);
    };
    element.onerror = () => {
      cleanup();
      reject(new Error('Ce fichier vidéo ne peut pas être lu. Choisissez une vidéo MP4, WEBM ou MOV.'));
    };
    element.src = url;
  });
}

export function VideoUploader({ userId, value, onChange, className, resourceId }: VideoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadController = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [fileName, setFileName] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resetInput = () => {
    if (inputRef.current) inputRef.current.value = '';
  };

  const fail = (message: string) => {
    setError(message);
    toast.error(message);
    resetInput();
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);

    if (!file.type.startsWith('video/')) {
      fail(`« ${file.name} » n'est pas un fichier vidéo valide. Choisissez une vidéo MP4, WEBM ou MOV.`);
      return;
    }

    if (file.size > VIDEO_MAX_BYTES) {
      fail(`« ${file.name} » pèse ${formatMo(file.size)} : la vidéo ne doit pas dépasser 50 Mo.`);
      return;
    }

    setBusy(true);
    const controller = new AbortController();
    uploadController.current = controller;
    setFileName(file.name);
    try {
      const seconds = await readVideoDuration(file);
      if (controller.signal.aborted) throw new Error('Envoi annulé.');
      if (seconds > VIDEO_MAX_DURATION_SECONDS) {
        setDuration(seconds);
        fail(
          `« ${file.name} » dure ${formatDuration(seconds)} : la durée maximale d'une vidéo est de 5 minutes.`,
        );
        return;
      }
      setDuration(seconds);
      const url = await uploadVideo(file, userId, {
        purpose: 'listingVideo',
        resourceId,
        onProgress: setProgress,
        signal: controller.signal,
      });
      onChange(url);
      toast.success(`Vidéo importée (${formatDuration(seconds)}).`);
    } catch (err) {
      fail((err as Error).message || "L'importation de la vidéo a échoué.");
    } finally {
      uploadController.current = null;
      setBusy(false);
      setProgress(0);
      resetInput();
    }
  };

  return (
    <div className={cn('space-y-3', className)}>
      {value ? (
        <div className="space-y-2">
          <div className="relative w-full max-w-56 overflow-hidden rounded-md border border-border bg-black">
            <video
              src={value}
              controls
              playsInline
              preload="metadata"
              className="aspect-[9/16] w-full object-contain"
            />
          </div>
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {duration ? `Durée : ${formatDuration(duration)}` : 'Vidéo prête à être publiée'}
            <span className="text-primary">· 5 min maximum</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              className="gap-2"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
              {busy ? `Envoi… ${progress}%` : 'Remplacer la vidéo'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange('');
                setFileName(null);
                setDuration(null);
                setError(null);
              }}
              disabled={busy}
              className="gap-2 text-destructive hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
              Retirer la vidéo
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-4 py-8 text-center transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Video className="h-5 w-5" />
            </span>
          )}
          <span className="text-sm font-medium">
            {busy ? `Vérification et importation… ${progress}%` : 'Choisir une vidéo dans ma galerie'}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {busy && fileName ? fileName : 'MP4, WEBM ou MOV · 5 minutes et 50 Mo maximum'}
          </span>
        </button>
      )}

      {busy && (
        <Button type="button" variant="outline" size="sm" onClick={() => uploadController.current?.abort()}>
          Annuler l’envoi
        </Button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />

      {error ? (
        <p className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-[11px] text-destructive">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 text-pretty">{error}</span>
        </p>
      ) : (
        <p className="text-[11px] text-pretty text-muted-foreground">
          Sélectionnez la vidéo directement depuis la galerie de votre téléphone ou de votre appareil. La durée est
          vérifiée automatiquement avant l'envoi : 5 minutes maximum. Format vertical recommandé.
        </p>
      )}
    </div>
  );
}
