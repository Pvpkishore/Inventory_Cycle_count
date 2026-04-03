import { useEffect, useCallback, useState } from 'react';
import { BarChart3, CheckCircle, Clock3, Package, RefreshCw, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { inventoryApi, scansApi, type InventoryItem } from '../services/api';
import { useAuthStore } from '../store/authStore';

interface Summary {
  totalScans: number;
  uniqueBarcodes: number;
  pendingCount: number;
  completedCount: number;
  mismatchCount: number;
  totalInventory: number;
  completionPercent: number;
  accuracyPercent: number;
  overScannedCount: number;
  underScannedCount: number;
  exactMatchCount: number;
}

interface ScanRecord {
  barcode: string;
  scanned_qty: number;
  difference: number;
  batch_no: string;
  stack_no: string;
  expected_quantity: number;
}

const EMPTY_SUMMARY: Summary = {
  totalScans: 0,
  uniqueBarcodes: 0,
  pendingCount: 0,
  completedCount: 0,
  mismatchCount: 0,
  totalInventory: 0,
  completionPercent: 0,
  accuracyPercent: 0,
  overScannedCount: 0,
  underScannedCount: 0,
  exactMatchCount: 0,
};

export default function DashboardPage() {
  const { user } = useAuthStore();
  const [summary, setSummary] = useState<Summary>(EMPTY_SUMMARY);
  const [lastScannedRecord, setLastScannedRecord] = useState<ScanRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [resetting, setResetting] = useState(false);

  const buildFallbackSummary = useCallback(async (): Promise<Summary> => {
    const response = await inventoryApi.getAll();
    const rows: InventoryItem[] = response.data;

    const totalInventory = rows.length;
    const pendingCount = rows.filter((row) => row.scannedQuantity === 0).length;
    const completedCount = rows.filter(
      (row) => row.scannedQuantity > 0 && row.difference === 0
    ).length;
    const mismatchCount = rows.filter(
      (row) => row.scannedQuantity > 0 && row.difference !== 0
    ).length;
    const overScannedCount = rows.filter((row) => row.scannedQuantity > row.expectedQuantity).length;
    const underScannedCount = rows.filter(
      (row) => row.scannedQuantity > 0 && row.scannedQuantity < row.expectedQuantity
    ).length;
    const exactMatchCount = completedCount;
    const totalScans = rows.reduce((sum, row) => sum + row.scannedQuantity, 0);
    const uniqueBarcodes = rows.filter((row) => row.scannedQuantity > 0).length;

    return {
      totalScans,
      uniqueBarcodes,
      pendingCount,
      completedCount,
      mismatchCount,
      totalInventory,
      completionPercent:
        totalInventory === 0 ? 0 : Math.round(((totalInventory - pendingCount) / totalInventory) * 100),
      accuracyPercent:
        totalInventory === 0 ? 0 : Math.round((exactMatchCount / totalInventory) * 100),
      overScannedCount,
      underScannedCount,
      exactMatchCount,
    };
  }, []);

  const fetchSummary = useCallback(async () => {
    try {
      try {
        const [summaryResponse, scansResponse] = await Promise.all([
          scansApi.getSummary(),
          scansApi.getUserScans(),
        ]);
        setSummary(summaryResponse.data);
        const scans = (scansResponse.data || []) as ScanRecord[];
        setLastScannedRecord(scans.length > 0 ? scans[scans.length - 1] : null);
        setStatusMessage('');
        setLastRefreshed(new Date());
      } catch {
        const fallbackSummary = await buildFallbackSummary();
        setSummary(fallbackSummary);
        try {
          const scansResponse = await scansApi.getUserScans();
          const scans = (scansResponse.data || []) as ScanRecord[];
          setLastScannedRecord(scans.length > 0 ? scans[scans.length - 1] : null);
        } catch {
          setLastScannedRecord(null);
        }
        setLastRefreshed(new Date());
        setStatusMessage('Showing dashboard data from inventory records.');
      }
    } catch {
      setSummary(EMPTY_SUMMARY);
      setLastScannedRecord(null);
      setStatusMessage('No dashboard data available yet. Upload inventory or start scanning to see live numbers.');
    } finally {
      setLoading(false);
    }
  }, [buildFallbackSummary]);

  const handleManualRefresh = () => {
    setLoading(true);
    fetchSummary();
  };

  const handleResetScans = async () => {
    if (!window.confirm('Are you sure you want to reset ALL scan data? This cannot be undone.')) {
      return;
    }
    try {
      setResetting(true);
      await scansApi.resetAll();
      await fetchSummary();
      setStatusMessage('All scan data has been reset successfully.');
    } catch {
      setStatusMessage('Failed to reset scan data.');
    } finally {
      setResetting(false);
    }
  };

  useEffect(() => {
    fetchSummary();
    const interval = window.setInterval(fetchSummary, 3000);
    return () => window.clearInterval(interval);
  }, [fetchSummary]);

  return (
    <div className="space-y-6">
      {/* ── Banner ── */}
      <div className="banner-gradient flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Operations Dashboard</h1>
          <p className="mt-1 text-sm text-white/80">
            Welcome back, {user?.username || 'User'}. Real-time cycle-count health &amp; variance.
          </p>
          {lastRefreshed && (
            <p className="mt-1 text-xs text-white/60">
              Updated {lastRefreshed.toLocaleTimeString()} &middot; Auto-refreshes every 3s
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleManualRefresh}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/20 text-white transition hover:bg-white/30"
            title="Refresh now"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={handleResetScans}
            disabled={resetting}
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/20 text-white transition hover:bg-red-500/60"
            title="Reset all scans"
          >
            <Trash2 size={18} className={resetting ? 'animate-pulse' : ''} />
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="alert-info">{statusMessage}</div>
      )}

      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="spinner" />
        </div>
      ) : (
        <>
          {/* ── Key Metrics Row ── */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="metric-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Accuracy</p>
                  <p className="mt-1 text-2xl font-extrabold text-cyan-600 dark:text-cyan-400">{summary.accuracyPercent}%</p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-100 text-cyan-600 dark:bg-cyan-900/40 dark:text-cyan-400">
                  <BarChart3 size={20} />
                </div>
              </div>
            </div>

            <div className="metric-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Exact Match</p>
                  <p className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{summary.exactMatchCount}</p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400">
                  <CheckCircle size={20} />
                </div>
              </div>
            </div>

            <div className="metric-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Under Scanned</p>
                  <p className="mt-1 text-2xl font-extrabold text-red-500 dark:text-red-400">{summary.underScannedCount}</p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-500 dark:bg-red-900/40 dark:text-red-400">
                  <TrendingDown size={20} />
                </div>
              </div>
            </div>

            <div className="metric-card">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Over Scanned</p>
                  <p className="mt-1 text-2xl font-extrabold text-indigo-600 dark:text-indigo-400">{summary.overScannedCount}</p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-400">
                  <TrendingUp size={20} />
                </div>
              </div>
            </div>
          </div>

          {/* ── Secondary Metrics ── */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="metric-card">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Total Inventory</p>
              <p className="mt-1 text-2xl font-extrabold">{summary.totalInventory}</p>
            </div>
            <div className="metric-card">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Pending Items</p>
              <p className="mt-1 text-2xl font-extrabold text-amber-500 dark:text-amber-400">{summary.pendingCount}</p>
            </div>
            <div className="metric-card">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Completed</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{summary.completedCount}</p>
            </div>
            <div className="metric-card">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Mismatch</p>
              <p className="mt-1 text-2xl font-extrabold text-rose-500 dark:text-rose-400">{summary.mismatchCount}</p>
            </div>
          </div>

          {/* ── Progress Card ── */}
          <div className="section-card p-6">
            <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold">Cycle Count Progress</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Based on items with scanned quantity greater than zero.</p>
              </div>
              <span className="pill pill-brand text-lg font-extrabold">{summary.completionPercent}%</span>
            </div>

            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${summary.completionPercent}%` }} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-500 dark:text-slate-400 md:grid-cols-4">
              <div className="flex items-center gap-2"><Clock3 size={15} /> Pending: {summary.pendingCount}</div>
              <div className="flex items-center gap-2"><CheckCircle size={15} /> Completed: {summary.completedCount}</div>
              <div className="flex items-center gap-2"><Package size={15} /> Total Scans: {summary.totalScans}</div>
              <div className="flex items-center gap-2"><BarChart3 size={15} /> Unique: {summary.uniqueBarcodes}</div>
            </div>
          </div>

          {/* ── Last Scanned Record ── */}
          <div className="section-card p-6">
            <h2 className="text-lg font-bold">Last Scanned Data</h2>
            <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">Most recent scanned record details.</p>

            {lastScannedRecord ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[
                  { label: 'Barcode', value: lastScannedRecord.barcode, mono: true },
                  { label: 'Batch No', value: lastScannedRecord.batch_no },
                  { label: 'Stack No', value: lastScannedRecord.stack_no },
                  { label: 'Closing Qty (Expected)', value: lastScannedRecord.expected_quantity },
                  { label: 'Scanned Qty (Verified)', value: lastScannedRecord.scanned_qty },
                  { label: 'Difference', value: lastScannedRecord.difference },
                ].map((field) => (
                  <div key={field.label} className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/60">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">{field.label}</p>
                    <p className={`mt-1 text-sm font-semibold ${field.mono ? 'font-mono text-cyan-600 dark:text-cyan-400' : ''}`}>
                      {field.value}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                No scan data available yet.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
