import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Download, Search, ShieldCheck } from 'lucide-react';
import { inventoryApi, reportsApi, type InventoryItem } from '../services/api';

interface ReportSummary {
  accuracyPercent: number;
  completedCount: number;
  pendingCount: number;
  mismatchCount: number;
  totalInventory: number;
  overScannedCount: number;
  underScannedCount: number;
  exactMatchCount: number;
}

export default function ReportPage() {
  const [rows, setRows] = useState<InventoryItem[]>([]);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'matched' | 'mismatch'>('all');

  useEffect(() => {
    const loadReport = async () => {
      try {
        setLoading(true);
        setError('');
        const response = await reportsApi.getReport();
        setRows(response.data.rows);
        setSummary(response.data.summary);
      } catch {
        setError('Failed to load report data');
      } finally {
        setLoading(false);
      }
    };

    loadReport();
  }, []);

  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        const matchesSearch =
          row.barcode.toLowerCase().includes(searchTerm.toLowerCase()) ||
          row.batchNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
          row.stackNo.toLowerCase().includes(searchTerm.toLowerCase());

        if (!matchesSearch) return false;
        if (filter === 'all') return true;
        if (filter === 'pending') return row.scannedQuantity === 0;
        if (filter === 'matched') return row.difference === 0 && row.scannedQuantity > 0;
        return row.difference !== 0 && row.scannedQuantity > 0;
      }),
    [filter, rows, searchTerm]
  );

  const handleExport = async () => {
    try {
      const response = await inventoryApi.exportAll();
      const blob = new Blob([response.data], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'inventory-cycle-count.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('Failed to export Excel report');
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Variance Intelligence Report</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Compare expected vs scanned quantities and export to Excel.
          </p>
        </div>
        <button onClick={handleExport} className="btn-primary">
          <Download size={16} /> Export to Excel
        </button>
      </div>

      {error && <div className="alert-error">{error}</div>}

      {/* ── Summary Metrics ── */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="metric-card">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Total Inventory</p>
            <p className="mt-1 text-2xl font-extrabold">{summary.totalInventory}</p>
          </div>
          <div className="metric-card">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Pending</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-500 dark:text-amber-400">{summary.pendingCount}</p>
          </div>
          <div className="metric-card">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Matched</p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{summary.completedCount}</p>
          </div>
          <div className="metric-card">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Mismatch</p>
            <p className="mt-1 text-2xl font-extrabold text-rose-500 dark:text-rose-400">{summary.mismatchCount}</p>
          </div>
        </div>
      )}

      {/* ── Accuracy & Variance ── */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="metric-card flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400">
              <ShieldCheck size={20} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Accuracy</p>
              <p className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{summary.accuracyPercent}%</p>
            </div>
          </div>
          <div className="metric-card flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400">
              <AlertTriangle size={20} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Variance Pressure</p>
              <p className="text-2xl font-extrabold text-amber-600 dark:text-amber-400">{summary.overScannedCount + summary.underScannedCount}</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Filters ── */}
      <div className="section-card p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_auto]">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-3 text-slate-400" />
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search barcode, batch no, or stack no"
              className="field-premium pl-10"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {(['all', 'pending', 'matched', 'mismatch'] as const).map((option) => (
              <button
                key={option}
                onClick={() => setFilter(option)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  filter === option
                    ? 'bg-gradient-to-r from-cyan-500 to-emerald-500 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {option.charAt(0).toUpperCase() + option.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Table ── */}
      <div className="section-card">
        <div className="border-b p-5" style={{ borderColor: 'var(--card-border)' }}>
          <h2 className="text-lg font-bold">Report Records ({filteredRows.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="table-premium">
            <thead>
              <tr>
                <th>Barcode</th>
                <th>Batch No</th>
                <th>Stack No</th>
                <th>Expected</th>
                <th>Scanned</th>
                <th>Difference</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center"><div className="spinner mx-auto" /></td>
                </tr>
              ) : filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">No report rows found.</td>
                </tr>
              ) : (
                filteredRows.map((row) => (
                  <tr key={row.id}>
                    <td className="font-mono text-xs text-cyan-600 dark:text-cyan-400">{row.barcode}</td>
                    <td>{row.batchNo}</td>
                    <td>{row.stackNo}</td>
                    <td>{row.expectedQuantity}</td>
                    <td>{row.scannedQuantity}</td>
                    <td className={`font-semibold ${
                      row.difference === 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : row.difference > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-red-500 dark:text-red-400'
                    }`}>
                      {row.difference}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
