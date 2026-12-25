import { CheckCircle2, Flag, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState } from '@/components/common/EmptyState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime } from '@/lib/format';
import {
  type AdminReportRow,
  fetchAllReports,
  logAdminAction,
  setReportStatus,
} from '@/services/api';

const STATUS_LABEL: Record<string, string> = {
  pending: 'En attente',
  reviewed: 'Traité',
  resolved: 'Résolu',
  rejected: 'Rejeté',
};

const STATUS_CLASS: Record<string, string> = {
  pending: 'bg-warning/15 text-warning',
  reviewed: 'bg-primary/12 text-primary',
  resolved: 'bg-primary/12 text-primary',
  rejected: 'bg-muted text-muted-foreground',
};

export default function AdminReportsPage() {
  const { user } = useAuth();
  const [reports, setReports] = useState<AdminReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReports(await fetchAllReports());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return reports.filter((report) => {
      const matchesStatus = statusFilter === 'all' || report.status === statusFilter;
      const matchesSearch =
        !term ||
        (report.listing_title ?? '').toLowerCase().includes(term) ||
        report.reason.toLowerCase().includes(term) ||
        (report.reporter_label ?? '').toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [reports, search, statusFilter]);

  const pendingCount = reports.filter((report) => report.status === 'pending').length;

  const handleStatus = async (report: AdminReportRow, status: string) => {
    setBusyId(report.id);
    try {
      await setReportStatus(report.id, status);
      if (user?.id) {
        await logAdminAction({
          adminId: user.id,
          action: `report.${status}`,
          targetType: 'report',
          targetId: report.id,
          details: { listing_id: report.listing_id, reason: report.reason },
        });
      }
      toast.success('Signalement mis à jour.');
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="h-4 w-96" />
        </div>
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-balance md:text-2xl">Signalements d’annonces</h1>
          <p className="mt-1 text-sm text-pretty text-muted-foreground">
            Signalements envoyés par les visiteurs et les utilisateurs depuis les pages d’annonces.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge className="bg-muted text-muted-foreground">{pendingCount} en attente</Badge>
          <Button variant="outline" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Actualiser
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4">
          <p className="text-sm font-medium text-destructive">Impossible de charger les signalements.</p>
          <p className="mt-1 text-xs text-pretty text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => void load()}>
            Réessayer
          </Button>
        </div>
      )}

      <Card className="min-w-0 border-border shadow-card">
        <CardContent className="space-y-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Rechercher par annonce, motif ou auteur…"
              className="pl-9"
            />
          </div>
          <div className="w-full md:w-56">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="pending">En attente</SelectItem>
                <SelectItem value="reviewed">Traité</SelectItem>
                <SelectItem value="resolved">Résolu</SelectItem>
                <SelectItem value="rejected">Rejeté</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className="min-w-0 border-border shadow-card">
        <CardContent className="min-w-0 p-0">
          {filtered.length === 0 ? (
            <div className="p-4">
              <EmptyState
                title="Aucun signalement trouvé"
                description="Aucun visiteur n’a encore signalé d’annonce, ou ajustez vos filtres."
                icon={Flag}
              />
            </div>
          ) : (
            <div className="min-w-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <th className="whitespace-nowrap px-4 py-2 font-medium">Annonce</th>
                    <th className="whitespace-nowrap px-4 py-2 font-medium">Motif</th>
                    <th className="whitespace-nowrap px-4 py-2 font-medium">Signalé par</th>
                    <th className="whitespace-nowrap px-4 py-2 font-medium">Date</th>
                    <th className="whitespace-nowrap px-4 py-2 font-medium">Statut</th>
                    <th className="whitespace-nowrap px-4 py-2 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((report) => (
                    <tr key={report.id} className="border-b border-border last:border-0">
                      <td className="max-w-56 px-4 py-3">
                        {report.listing_id ? (
                          <Link to={`/listing/${report.listing_id}`} className="font-medium hover:underline">
                            {report.listing_title ?? 'Annonce supprimée'}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="max-w-72 px-4 py-3 text-muted-foreground">
                        <span className="line-clamp-3">{report.reason}</span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                        {report.reporter_label ?? 'Visiteur anonyme'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">
                        {formatDateTime(report.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <Badge className={STATUS_CLASS[report.status] ?? 'bg-muted text-muted-foreground'}>
                          {STATUS_LABEL[report.status] ?? report.status}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={busyId === report.id || report.status === 'reviewed'}
                            onClick={() => void handleStatus(report, 'reviewed')}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Traité
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={busyId === report.id || report.status === 'rejected'}
                            onClick={() => void handleStatus(report, 'rejected')}
                          >
                            Rejeter
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
