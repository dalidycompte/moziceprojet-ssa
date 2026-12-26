import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { VideoFeed } from '@/components/videos/VideoFeed';

export default function VideosPage() {
  return (
    <div className="fixed inset-0 z-50 bg-black">
      <div className="pointer-events-none absolute left-3 top-3 z-30 flex items-center gap-3">
        <Link
          to="/"
          className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/65"
          aria-label="Retour à l’accueil"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-sm font-semibold text-white drop-shadow">Vidéos Mozice</h1>
      </div>
      <VideoFeed title="" />
    </div>
  );
}
