import { AlertCircle, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { IMAGE_MAX_BYTES, removeStorageImage, uploadImage } from '@/services/api';
import type { MediaPurpose } from '@/services/r2Media';

interface ImageUploaderProps {
  userId: string;
  images: string[];
  onChange: (images: string[]) => void;
  max?: number;
  className?: string;
  purpose?: MediaPurpose;
  resourceId?: string;
}

const ACCEPTED = 'image/png,image/jpeg,image/webp';

function formatMo(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

export function ImageUploader({ userId, images, onChange, max = 8, className, purpose = 'listingImage', resourceId }: ImageUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const uploadController = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rejected, setRejected] = useState<string[]>([]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setRejected([]);

    const remaining = max - images.length;
    if (remaining <= 0) {
      toast.error(`Maximum ${max} photos par annonce.`);
      return;
    }

    const selected = Array.from(files);
    const tooHeavy = selected.filter((file) => file.size > IMAGE_MAX_BYTES);
    const wrongType = selected.filter((file) => !file.type.startsWith('image/'));
    const accepted = selected.filter((file) => file.size <= IMAGE_MAX_BYTES && file.type.startsWith('image/'));

    if (tooHeavy.length > 0) {
      const names = tooHeavy.map((file) => `« ${file.name} » (${formatMo(file.size)})`).join(', ');
      setRejected(tooHeavy.map((file) => file.name));
      toast.error(`La taille de l'image ne doit pas dépasser 2 Mo : ${names}.`);
    }
    if (wrongType.length > 0) {
      toast.error('Seules les images JPG, PNG et WEBP sont acceptées.');
    }
    if (accepted.length === 0) {
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setBusy(true);
    const controller = new AbortController();
    uploadController.current = controller;
    const uploaded: string[] = [];
    try {
      for (const file of accepted.slice(0, remaining)) {
        setProgress(0);
        const url = await uploadImage(file, userId, { purpose, resourceId, onProgress: setProgress, signal: controller.signal });
        uploaded.push(url);
      }
      onChange([...images, ...uploaded]);
      toast.success(`${uploaded.length} photo(s) ajoutée(s).`);
    } catch (error) {
      const cleanup = await Promise.allSettled(uploaded.map((url) => removeStorageImage(url)));
      if (cleanup.some((result) => result.status === 'rejected')) {
        console.warn('Certaines photos importées avant l’échec n’ont pas pu être nettoyées.');
      }
      toast.error((error as Error).message);
    } finally {
      uploadController.current = null;
      setBusy(false);
      setProgress(0);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className={cn('space-y-3', className)}>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {images.map((url, index) => (
          <div key={`${url}-${index}`} className="group relative aspect-[4/3] overflow-hidden rounded-md border border-border bg-muted">
            <img loading="lazy" decoding="async" src={url} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Supprimer la photo"
              onClick={() => onChange(images.filter((_, i) => i !== index))}
              className="absolute right-1 top-1 h-7 w-7 rounded-full bg-card/90 text-destructive hover:bg-card"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
            {index === 0 && (
              <span className="absolute bottom-1 left-1 rounded bg-card/90 px-1.5 py-0.5 text-[10px] font-medium">
                Principale
              </span>
            )}
          </div>
        ))}
        {images.length < max && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-border bg-muted/50 text-xs text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
            <span>{busy ? `Envoi… ${progress}%` : 'Ajouter'}</span>
          </button>
        )}
      </div>
      {busy && (
        <Button type="button" variant="outline" size="sm" onClick={() => uploadController.current?.abort()}>
          Annuler l’envoi
        </Button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        multiple
        className="hidden"
        onChange={(event) => void handleFiles(event.target.files)}
      />
      {rejected.length > 0 ? (
        <p className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-[11px] text-destructive">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 text-pretty">
            La taille de l'image ne doit pas dépasser 2 Mo. Fichier(s) refusé(s) : {rejected.join(', ')}.
          </span>
        </p>
      ) : (
        <p className="text-[11px] text-muted-foreground">
          JPG, PNG ou WEBP · 2 Mo maximum par image · {images.length}/{max} photos
        </p>
      )}
    </div>
  );
}
