import { Loader2, Send, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatDate } from '@/lib/format';
import { getVisitorGender, getVisitorId, getVisitorName, setVisitorGender, setVisitorName, type VisitorGender } from '@/lib/visitor';
import { addVideoComment, fetchVideoComments } from '@/services/api';
import type { VideoComment, VideoFeedItem } from '@/types/types';
import { cn } from '@/lib/utils';

/** Visage humain stylisé (vue 24x24) : peau, cheveux et traits différenciés femme/homme. */
function HumanFaceAvatar({ gender, className }: { gender: 'femme' | 'homme'; className?: string }) {
  if (gender === 'femme') {
    return (
      <svg viewBox="0 0 24 24" className={className} role="img" aria-label="Avatar d'une femme" aria-hidden={false}>
        {/* Cheveux longs */}
        <path d="M12 2.5c-4 0-6.5 2.8-6.5 7v9.5h3.2v-8.2c0-2 .6-3.6 1.6-4.7-.2 1-.3 2.1-.3 3.3 0 1 .1 2 .4 3 .4 1.3 1 2.1 1.6 2.1s1.2-.8 1.6-2.1c.3-1 .4-2 .4-3 0-1.2-.1-2.3-.3-3.3 1 1.1 1.6 2.7 1.6 4.7v8.2h3.2V9.5c0-4.2-2.5-7-6.5-7z" fill="#5b3a29" />
        {/* Visage */}
        <ellipse cx="12" cy="10.2" rx="4.6" ry="5.2" fill="#f3c79b" />
        {/* Yeux */}
        <circle cx="10.2" cy="10.3" r="0.55" fill="#2f2f2f" />
        <circle cx="13.8" cy="10.3" r="0.55" fill="#2f2f2f" />
        {/* Sourcils */}
        <path d="M9.4 9.2c.5-.4 1.1-.4 1.6 0M13 9.2c.5-.4 1.1-.4 1.6 0" stroke="#5b3a29" strokeWidth="0.45" strokeLinecap="round" fill="none" />
        {/* Nez */}
        <path d="M12 11.2v1.6" stroke="#d9a06b" strokeWidth="0.5" strokeLinecap="round" />
        {/* Bouche */}
        <path d="M10.8 13.7c.7.5 1.7.5 2.4 0" stroke="#b5524a" strokeWidth="0.55" strokeLinecap="round" fill="none" />
        {/* Joues */}
        <circle cx="9" cy="12.4" r="0.85" fill="#f2a18e" opacity="0.55" />
        <circle cx="15" cy="12.4" r="0.85" fill="#f2a18e" opacity="0.55" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} role="img" aria-label="Avatar d'un homme" aria-hidden={false}>
      {/* Cheveux courts */}
      <path d="M6.8 10.5c-.3-4.6 2-7.5 5.2-7.5s5.5 2.9 5.2 7.5c-.1 1.5-.5 2.4-1 3.1-.6-1.6-1.2-2.9-2-3.8-.8-.9-1.4-1.2-2.2-1.2s-1.4.3-2.2 1.2c-.8.9-1.4 2.2-2 3.8-.5-.7-.9-1.6-1-3.1z" fill="#2e2a26" />
      {/* Visage */}
      <ellipse cx="12" cy="11.6" rx="4.8" ry="5.6" fill="#eab68a" />
      {/* Barbe */}
      <path d="M7.6 12.8c.5 3.1 2.2 5 4.4 5s3.9-1.9 4.4-5c-1 .6-1.8.8-2.6.5-.5-.2-1.1-.6-1.8-.6s-1.3.4-1.8.6c-.8.3-1.6.1-2.6-.5z" fill="#3a332c" opacity="0.9" />
      {/* Yeux */}
      <circle cx="10.2" cy="11.4" r="0.55" fill="#2f2f2f" />
      <circle cx="13.8" cy="11.4" r="0.55" fill="#2f2f2f" />
      {/* Sourcils */}
      <path d="M9.3 10.2h1.8M12.9 10.2h1.8" stroke="#2e2a26" strokeWidth="0.55" strokeLinecap="round" />
      {/* Nez */}
      <path d="M12 12.1v1.5" stroke="#cf9457" strokeWidth="0.5" strokeLinecap="round" />
      {/* Bouche */}
      <path d="M11 15.6c.6.4 1.4.4 2 0" stroke="#8a5a3b" strokeWidth="0.55" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/** Avatar d'un commentaire : visage de femme ou d'homme selon le genre choisi, initiale sinon. */
function CommentAvatar({ gender, authorName }: { gender?: 'femme' | 'homme' | null; authorName: string }) {
  if (gender === 'femme') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600" role="img" aria-label="Commentaire d'une visiteuse">
        <HumanFaceAvatar gender="femme" className="h-7 w-7" />
      </span>
    );
  }
  if (gender === 'homme') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sky-600" role="img" aria-label="Commentaire d'un visiteur">
        <HumanFaceAvatar gender="homme" className="h-7 w-7" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground" role="img" aria-label={`Commentaire de ${authorName}`}>
      {authorName.slice(0, 1).toUpperCase()}
    </span>
  );
}

interface CommentsPanelProps {
  video: VideoFeedItem | null;
  onClose: () => void;
  onCommentAdded: (videoId: string, count: number) => void;
}

export function CommentsPanel({ video, onClose, onCommentAdded }: CommentsPanelProps) {
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [content, setContent] = useState('');
  const [authorName, setAuthorName] = useState(() => getVisitorName());
  const [authorGender, setAuthorGender] = useState<VisitorGender | null>(() => getVisitorGender());
  const [sending, setSending] = useState(false);
  // Nom + genre masqués au départ : ils s'affichent quand le visiteur clique
  // sur le champ de saisie, et se referment après une publication réussie.
  const [identityExpanded, setIdentityExpanded] = useState(false);

  const load = useCallback(async (videoId: string) => {
    setLoading(true);
    try {
      const rows = await fetchVideoComments(videoId);
      setComments(rows);
    } catch {
      setComments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!video) return;
    void load(video.id);
  }, [video, load]);

  useEffect(() => {
    if (!video) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [video, onClose]);

  if (!video) return null;

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const value = content.trim();
    if (value.length < 2) {
      toast.error('Votre commentaire est trop court.');
      return;
    }
    setSending(true);
    try {
      const created = await addVideoComment(video.id, getVisitorId(), authorName.trim() || 'Visiteur', value, authorGender);
      setVisitorName(authorName.trim());
      setVisitorGender(authorGender);
      setComments((previous) => [
        { id: created.id, author_name: created.author_name, content: created.content, created_at: created.created_at, author_gender: created.author_gender },
        ...previous,
      ]);
      setContent('');
      setIdentityExpanded(false);
      onCommentAdded(video.id, created.comment_count);
      toast.success('Votre commentaire est publié.');
    } catch (error) {
      toast.error((error as Error).message || 'La publication du commentaire a échoué.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="overlay-scroll fixed inset-0 z-[110] flex items-end justify-center bg-black/60 md:items-center" role="dialog" aria-modal="true" aria-label="Commentaires">
      <button type="button" className="absolute inset-0 cursor-default" onClick={onClose} aria-label="Fermer les commentaires" />
      <div className="relative flex max-h-[85dvh] w-full flex-col rounded-t-xl border border-border bg-card md:max-w-lg md:rounded-xl">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{video.comment_count} commentaires</p>
            <p className="truncate text-xs text-muted-foreground">{video.listing_title}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fermer">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : comments.length === 0 ? (
            <p className="py-8 text-center text-sm text-pretty text-muted-foreground">
              Aucun commentaire pour le moment. Soyez le premier à réagir.
            </p>
          ) : (
            <ul className="space-y-3">
              {comments.map((comment) => (
                <li key={comment.id} className="flex items-start gap-2.5">
                  <CommentAvatar gender={comment.author_gender} authorName={comment.author_name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <p className="truncate text-sm font-semibold">{comment.author_name}</p>
                      <span className="text-xs text-muted-foreground">{formatDate(comment.created_at)}</span>
                    </div>
                    <p className="mt-0.5 whitespace-pre-line break-words text-sm text-pretty text-muted-foreground">
                      {comment.content}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <form onSubmit={submit} className="space-y-2 border-t border-border p-4">
          <div className="space-y-1.5">
            <Label htmlFor="comment-content" className="text-xs text-muted-foreground">
              Votre commentaire
            </Label>
            <Textarea
              id="comment-content"
              value={content}
              onChange={(event) => setContent(event.target.value)}
              onFocus={() => setIdentityExpanded(true)}
              placeholder="Partagez votre avis…"
              rows={2}
              maxLength={500}
              className="resize-none"
            />
          </div>
          {identityExpanded && (
            <div className="space-y-2">
              <div className="space-y-1.5">
                <Label htmlFor="comment-name" className="text-xs text-muted-foreground">
                  Votre nom (facultatif)
                </Label>
                <Input
                  id="comment-name"
                  value={authorName}
                  onChange={(event) => setAuthorName(event.target.value)}
                  placeholder="Visiteur"
                  maxLength={40}
                  className="min-h-11"
                />
              </div>
              <fieldset className="space-y-1.5">
                <legend className="text-xs text-muted-foreground">Votre genre (pour votre avatar)</legend>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Genre pour l'avatar du commentaire">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={authorGender === 'femme'}
                    onClick={() => setAuthorGender(authorGender === 'femme' ? null : 'femme')}
                    className={cn(
                      'flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors',
                      authorGender === 'femme'
                        ? 'border-rose-500 bg-rose-50 text-rose-700'
                        : 'border-input bg-background text-foreground hover:bg-muted',
                    )}
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                      <HumanFaceAvatar gender="femme" className="h-5 w-5" />
                    </span>
                    Femme
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={authorGender === 'homme'}
                    onClick={() => setAuthorGender(authorGender === 'homme' ? null : 'homme')}
                    className={cn(
                      'flex min-h-11 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors',
                      authorGender === 'homme'
                        ? 'border-sky-500 bg-sky-50 text-sky-700'
                        : 'border-input bg-background text-foreground hover:bg-muted',
                    )}
                  >
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-100 text-sky-600">
                      <HumanFaceAvatar gender="homme" className="h-5 w-5" />
                    </span>
                    Homme
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Votre commentaire affichera le visage femme ou homme correspondant. Sans choix, l’initiale de votre nom s’affiche.
                </p>
              </fieldset>
            </div>
          )}
          <Button type="submit" disabled={sending} className="min-h-11 w-full gap-2">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Publier
          </Button>
          <p className="text-center text-[11px] text-muted-foreground">
            Aucun compte requis. Les commentaires abusifs peuvent être signalés et supprimés.
          </p>
        </form>
      </div>
    </div>
  );
}
