import { useDashboardData } from '@/hooks/useDashboardData';
import type { AbcabcErfassung } from '@/types/app';
import { LOOKUP_OPTIONS } from '@/types/app';
import { LivingAppsService } from '@/services/livingAppsService';
import { formatDate } from '@/lib/formatters';
import { useState, useMemo } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { StatCard } from '@/components/StatCard';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AbcabcErfassungDialog } from '@/components/dialogs/AbcabcErfassungDialog';
import { AI_PHOTO_SCAN, AI_PHOTO_LOCATION } from '@/config/ai-features';
import {
  IconPlus, IconPencil, IconTrash, IconAlertCircle,
  IconTool, IconRefresh, IconCheck, IconClipboardList,
  IconClockHour4, IconCircleCheck, IconCalendar,
} from '@tabler/icons-react';

const APPGROUP_ID = '6a0daff173f7511f33ba205b';
const REPAIR_ENDPOINT = '/claude/build/repair';

const STATUS_COLUMNS = [
  { key: 'offen', label: 'Offen', color: 'bg-amber-50 border-amber-200', headerColor: 'bg-amber-100 text-amber-800', badgeClass: 'bg-amber-100 text-amber-700 border-amber-200' },
  { key: 'in_bearbeitung', label: 'In Bearbeitung', color: 'bg-blue-50 border-blue-200', headerColor: 'bg-blue-100 text-blue-800', badgeClass: 'bg-blue-100 text-blue-700 border-blue-200' },
  { key: 'abgeschlossen', label: 'Abgeschlossen', color: 'bg-emerald-50 border-emerald-200', headerColor: 'bg-emerald-100 text-emerald-800', badgeClass: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
] as const;

type StatusKey = 'offen' | 'in_bearbeitung' | 'abgeschlossen';

export default function DashboardOverview() {
  const {
    abcabcErfassung,
    loading, error, fetchAll,
  } = useDashboardData();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editRecord, setEditRecord] = useState<AbcabcErfassung | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AbcabcErfassung | null>(null);
  const [defaultStatus, setDefaultStatus] = useState<StatusKey | null>(null);

  const byStatus = useMemo(() => {
    const map: Record<StatusKey, AbcabcErfassung[]> = { offen: [], in_bearbeitung: [], abgeschlossen: [] };
    for (const e of abcabcErfassung) {
      const key = (e.fields.status?.key ?? 'offen') as StatusKey;
      if (key in map) map[key].push(e);
      else map['offen'].push(e);
    }
    return map;
  }, [abcabcErfassung]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await LivingAppsService.deleteAbcabcErfassungEntry(deleteTarget.record_id);
    setDeleteTarget(null);
    fetchAll();
  };

  const openCreate = (status: StatusKey) => {
    setEditRecord(null);
    setDefaultStatus(status);
    setDialogOpen(true);
  };

  const openEdit = (record: AbcabcErfassung) => {
    setEditRecord(record);
    setDefaultStatus(null);
    setDialogOpen(true);
  };

  if (loading) return <DashboardSkeleton />;
  if (error) return <DashboardError error={error} onRetry={fetchAll} />;

  const statusOpts = LOOKUP_OPTIONS['abcabc_erfassung']?.status ?? [];
  const defaultStatusLookup = defaultStatus ? statusOpts.find(o => o.key === defaultStatus) : undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Erfassungen</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{abcabcErfassung.length} Einträge gesamt</p>
        </div>
        <Button onClick={() => openCreate('offen')} className="shrink-0">
          <IconPlus size={16} className="mr-1.5 shrink-0" />
          Neuer Eintrag
        </Button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          title="Gesamt"
          value={String(abcabcErfassung.length)}
          description="Alle Einträge"
          icon={<IconClipboardList size={18} className="text-muted-foreground" />}
        />
        <StatCard
          title="Offen"
          value={String(byStatus.offen.length)}
          description="Ausstehend"
          icon={<IconCalendar size={18} className="text-amber-500" />}
        />
        <StatCard
          title="In Bearbeitung"
          value={String(byStatus.in_bearbeitung.length)}
          description="Aktiv"
          icon={<IconClockHour4 size={18} className="text-blue-500" />}
        />
        <StatCard
          title="Abgeschlossen"
          value={String(byStatus.abgeschlossen.length)}
          description="Fertig"
          icon={<IconCircleCheck size={18} className="text-emerald-500" />}
        />
      </div>

      {/* Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {STATUS_COLUMNS.map((col) => {
          const entries = byStatus[col.key];
          return (
            <div key={col.key} className={`rounded-2xl border ${col.color} overflow-hidden flex flex-col`}>
              {/* Column Header */}
              <div className={`px-4 py-3 ${col.headerColor} flex items-center justify-between`}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-sm truncate">{col.label}</span>
                  <span className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-xs font-bold border ${col.badgeClass}`}>
                    {entries.length}
                  </span>
                </div>
                <button
                  onClick={() => openCreate(col.key)}
                  className="p-1 rounded-lg hover:bg-black/10 transition-colors"
                  title={`Neuen Eintrag in "${col.label}" erstellen`}
                >
                  <IconPlus size={16} className="shrink-0" />
                </button>
              </div>

              {/* Cards */}
              <div className="flex-1 p-3 space-y-2 min-h-[120px]">
                {entries.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <p className="text-sm text-muted-foreground">Keine Einträge</p>
                    <button
                      onClick={() => openCreate(col.key)}
                      className="mt-2 text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 transition-colors"
                    >
                      + Eintrag hinzufügen
                    </button>
                  </div>
                ) : (
                  entries.map((entry) => (
                    <KanbanCard
                      key={entry.record_id}
                      entry={entry}
                      onEdit={() => openEdit(entry)}
                      onDelete={() => setDeleteTarget(entry)}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Dialogs */}
      <AbcabcErfassungDialog
        open={dialogOpen}
        onClose={() => { setDialogOpen(false); setEditRecord(null); setDefaultStatus(null); }}
        onSubmit={async (fields) => {
          if (editRecord) {
            await LivingAppsService.updateAbcabcErfassungEntry(editRecord.record_id, fields);
          } else {
            await LivingAppsService.createAbcabcErfassungEntry(fields);
          }
          fetchAll();
        }}
        defaultValues={editRecord
          ? editRecord.fields
          : defaultStatus && defaultStatusLookup
            ? { status: defaultStatusLookup }
            : undefined}
        enablePhotoScan={AI_PHOTO_SCAN['AbcabcErfassung']}
        enablePhotoLocation={AI_PHOTO_LOCATION['AbcabcErfassung']}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Eintrag löschen"
        description={`Eintrag "${deleteTarget?.fields.titel ?? 'Unbenannt'}" wirklich löschen?`}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}

function KanbanCard({
  entry,
  onEdit,
  onDelete,
}: {
  entry: AbcabcErfassung;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="bg-white rounded-xl border border-border/60 p-3 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <h3 className="font-medium text-sm text-foreground truncate min-w-0 flex-1">
          {entry.fields.titel || <span className="text-muted-foreground italic">Ohne Titel</span>}
        </h3>
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={onEdit}
            className="p-1 rounded-lg hover:bg-accent transition-colors"
            title="Bearbeiten"
          >
            <IconPencil size={14} className="text-muted-foreground" />
          </button>
          <button
            onClick={onDelete}
            className="p-1 rounded-lg hover:bg-destructive/10 transition-colors"
            title="Löschen"
          >
            <IconTrash size={14} className="text-muted-foreground hover:text-destructive" />
          </button>
        </div>
      </div>

      {entry.fields.beschreibung && (
        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
          {entry.fields.beschreibung}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1.5 mt-2">
        {entry.fields.datum && (
          <Badge variant="outline" className="text-xs px-1.5 py-0 font-normal gap-1">
            <IconCalendar size={10} className="shrink-0" />
            {formatDate(entry.fields.datum)}
          </Badge>
        )}
      </div>

      {entry.fields.anmerkungen && (
        <p className="text-xs text-muted-foreground mt-1.5 border-t border-border/40 pt-1.5 line-clamp-1 italic">
          {entry.fields.anmerkungen}
        </p>
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-9 w-36" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
      </div>
    </div>
  );
}

function DashboardError({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const [repairing, setRepairing] = useState(false);
  const [repairStatus, setRepairStatus] = useState('');
  const [repairDone, setRepairDone] = useState(false);
  const [repairFailed, setRepairFailed] = useState(false);

  const handleRepair = async () => {
    setRepairing(true);
    setRepairStatus('Reparatur wird gestartet...');
    setRepairFailed(false);

    const errorContext = JSON.stringify({
      type: 'data_loading',
      message: error.message,
      stack: (error.stack ?? '').split('\n').slice(0, 10).join('\n'),
      url: window.location.href,
    });

    try {
      const resp = await fetch(REPAIR_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ appgroup_id: APPGROUP_ID, error_context: errorContext }),
      });

      if (!resp.ok || !resp.body) {
        setRepairing(false);
        setRepairFailed(true);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith('data: ')) continue;
          const content = line.slice(6);
          if (content.startsWith('[STATUS]')) {
            setRepairStatus(content.replace(/^\[STATUS]\s*/, ''));
          }
          if (content.startsWith('[DONE]')) {
            setRepairDone(true);
            setRepairing(false);
          }
          if (content.startsWith('[ERROR]') && !content.includes('Dashboard-Links')) {
            setRepairFailed(true);
          }
        }
      }
    } catch {
      setRepairing(false);
      setRepairFailed(true);
    }
  };

  if (repairDone) {
    return (
      <div className="flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-12 h-12 rounded-2xl bg-green-500/10 flex items-center justify-center">
          <IconCheck size={22} className="text-green-500" />
        </div>
        <div className="text-center">
          <h3 className="font-semibold text-foreground mb-1">Dashboard repariert</h3>
          <p className="text-sm text-muted-foreground max-w-xs">Das Problem wurde behoben. Bitte laden Sie die Seite neu.</p>
        </div>
        <Button size="sm" onClick={() => window.location.reload()}>
          <IconRefresh size={14} className="mr-1" />Neu laden
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-24 gap-4">
      <div className="w-12 h-12 rounded-2xl bg-destructive/10 flex items-center justify-center">
        <IconAlertCircle size={22} className="text-destructive" />
      </div>
      <div className="text-center">
        <h3 className="font-semibold text-foreground mb-1">Fehler beim Laden</h3>
        <p className="text-sm text-muted-foreground max-w-xs">
          {repairing ? repairStatus : error.message}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onRetry} disabled={repairing}>Erneut versuchen</Button>
        <Button size="sm" onClick={handleRepair} disabled={repairing}>
          {repairing
            ? <span className="inline-block w-3.5 h-3.5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-1" />
            : <IconTool size={14} className="mr-1" />}
          {repairing ? 'Reparatur läuft...' : 'Dashboard reparieren'}
        </Button>
      </div>
      {repairFailed && <p className="text-sm text-destructive">Automatische Reparatur fehlgeschlagen. Bitte kontaktieren Sie den Support.</p>}
    </div>
  );
}
