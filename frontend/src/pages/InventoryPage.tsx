import { useEffect, useRef, useState } from 'react';
import { AxiosError } from 'axios';
import { Download, Upload } from 'lucide-react';
import { inventoryApi, type InventoryItem, type UploadValidationError } from '../services/api';

const TEMPLATE_CONTENT = `Stock No,Batch No,Closing Qty
BC01963,BCT002,45
BC01964,BCT003,79
BC01965,BCT004,15
BC01962,BCT001,100
SEC-1,SECOND,106
SEC-1,SECONDS,294`;

export default function InventoryPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [tableLoading, setTableLoading] = useState(true);
  const [error, setError] = useState('');
  const [tableMessage, setTableMessage] = useState('');
  const [success, setSuccess] = useState('');
  const [fileName, setFileName] = useState('');
  const [savedFilePath, setSavedFilePath] = useState('');
  const [validationErrors, setValidationErrors] = useState<UploadValidationError[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [batchNoInput, setBatchNoInput] = useState('');

  const loadInventory = async () => {
    try {
      setTableLoading(true);
      const response = await inventoryApi.getAll();
      setInventory(response.data);
      setTableMessage('');
    } catch {
      setInventory([]);
      setTableMessage('Inventory data is not available yet. You can still upload a file.');
    } finally {
      setTableLoading(false);
    }
  };

  useEffect(() => {
    loadInventory();
  }, []);

  const normalizedBatchNoInput = batchNoInput.trim().toLowerCase();
  const batchSuggestions = Array.from(new Set(inventory.map((item) => item.batchNo.trim()).filter(Boolean)))
    .filter((batchNo) => batchNo.toLowerCase().includes(normalizedBatchNoInput))
    .sort((left, right) => {
      const leftStartsWith = left.toLowerCase().startsWith(normalizedBatchNoInput);
      const rightStartsWith = right.toLowerCase().startsWith(normalizedBatchNoInput);

      if (leftStartsWith !== rightStartsWith) {
        return leftStartsWith ? -1 : 1;
      }

      return left.localeCompare(right);
    })
    .slice(0, 12);

  const filteredInventory = normalizedBatchNoInput
    ? inventory.filter((item) => item.batchNo.toLowerCase().includes(normalizedBatchNoInput))
    : inventory;

  const handleDownloadTemplate = () => {
    const blob = new Blob([TEMPLATE_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'inventory-cycle-count-template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setError('');
    setSuccess('');
    setValidationErrors([]);

    try {
      const response = await inventoryApi.uploadFile(file, (progress) => {
        setUploadProgress(progress);
      });
      setSuccess(`Imported ${response.data.recordsInserted} inventory rows successfully.`);
      setFileName(response.data.fileName || file.name);
      setSavedFilePath(response.data.savedFilePath || '');
      await loadInventory();
    } catch (err) {
      const axiosError = err as AxiosError<{
        error?: string;
        errors?: UploadValidationError[];
        fileName?: string;
        savedFilePath?: string;
      }>;

      if (!axiosError.response) {
        setError('Cannot connect to the backend. Start the backend server and try again.');
      } else {
        setError(axiosError.response.data?.error || 'Failed to upload file');
        setValidationErrors(axiosError.response.data?.errors || []);
        setFileName(axiosError.response.data?.fileName || file.name);
        setSavedFilePath(axiosError.response.data?.savedFilePath || '');
      }
    } finally {
      setLoading(false);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Header ── */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Inventory Control Center</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Upload inventory: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">Stock No</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">Batch No</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">Closing Qty</code>.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={handleDownloadTemplate} className="btn-secondary">
            <Download size={16} /> Download Template
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
            className="btn-primary disabled:opacity-50"
          >
            <Upload size={16} className={loading ? 'animate-spin' : ''} />
            {loading ? 'Uploading...' : 'Upload Excel'}
          </button>
        </div>
      </div>

      {/* ── Upload Zone ── */}
      <div className="section-card p-6">
        <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 p-8 text-center dark:border-slate-700 dark:bg-slate-800/30">
          <Upload className="mx-auto mb-3 h-12 w-12 text-slate-400 dark:text-slate-500" />
          <p className="text-base font-semibold">
            Upload <code className="text-sm">.xlsx</code>, <code className="text-sm">.xls</code>, or <code className="text-sm">.csv</code> inventory data
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Required columns: Stock No, Batch No, Closing Qty</p>
          {uploadProgress > 0 && uploadProgress < 100 && (
            <div className="mx-auto mt-5 max-w-sm">
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${uploadProgress}%` }} />
              </div>
              <p className="mt-2 text-sm text-slate-500">Uploading: {uploadProgress}%</p>
            </div>
          )}
          {fileName && <p className="mt-3 text-sm text-slate-500">Last processed: {fileName}</p>}
          {savedFilePath && <p className="mt-1 break-all text-xs text-slate-400">{savedFilePath}</p>}
        </div>
        <input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" onChange={handleFileUpload} disabled={loading} className="hidden" />
      </div>

      {/* ── Alerts ── */}
      {error && (
        <div className="alert-error">
          <div>
            <p className="font-semibold">{error}</p>
            {validationErrors.length > 0 && (
              <ul className="mt-2 space-y-1 text-sm opacity-90">
                {validationErrors.map((item, index) => (
                  <li key={`${item.rowNumber}-${index}`}>Row {item.rowNumber}: {item.message}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {success && <div className="alert-success">{success}</div>}
      {tableMessage && <div className="alert-info">{tableMessage}</div>}

      {/* ── Table ── */}
      <div className="section-card">
        <div className="flex flex-col gap-4 border-b p-5 lg:flex-row lg:items-end lg:justify-between" style={{ borderColor: 'var(--card-border)' }}>
          <div>
            <h2 className="text-lg font-bold">Inventory Records ({filteredInventory.length})</h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Stock No, Batch No, and Closing Qty columns</p>
          </div>
          <div className="w-full max-w-sm">
            <label htmlFor="inventory-batchno-input" className="mb-1 block text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Batch No</label>
            <input
              id="inventory-batchno-input"
              list="inventory-batchno-suggestions"
              value={batchNoInput}
              onChange={(event) => setBatchNoInput(event.target.value)}
              placeholder="Type batch no like 2F-D-R4-115"
              className="field-premium"
            />
            <datalist id="inventory-batchno-suggestions">
              {batchSuggestions.map((batchNo) => (
                <option key={batchNo} value={batchNo} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="table-premium">
            <thead>
              <tr>
                <th>Stock No</th>
                <th>Batch No</th>
                <th>Closing Qty</th>
              </tr>
            </thead>
            <tbody>
              {tableLoading ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center"><div className="spinner mx-auto" /></td>
                </tr>
              ) : filteredInventory.length === 0 ? (
                <tr>
                  <td colSpan={3} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    {normalizedBatchNoInput ? 'No records match that Batch No.' : tableMessage || 'No inventory records uploaded yet.'}
                  </td>
                </tr>
              ) : (
                filteredInventory.map((item) => (
                  <tr key={item.id}>
                    <td className="font-medium">{item.stackNo}</td>
                    <td>{item.batchNo}</td>
                    <td className="font-semibold">{item.expectedQuantity}</td>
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
