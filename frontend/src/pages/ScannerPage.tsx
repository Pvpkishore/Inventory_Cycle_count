import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Hash,
  ScanLine,
  Sparkles,
  Radio,
  Send,
  Layers,
  RotateCcw,
  Eraser,
  Eye,
  Package,
  Barcode,
  Activity,
} from 'lucide-react';
import { inventoryApi, scansApi, type InventoryItem } from '../services/api';
import { isValidBarcode, startBarcodeScanner, stopBarcodeScanner } from '../utils/barcodeScanner';

interface AlertMessage {
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

interface SubmittedCycle {
  batchNo: string;
  stockNos: string[];
  scannedQuantity: number;
  closingQuantity: string;
}

type ScanMatch =
  | { type: 'batch'; batchNo: string }
  | { type: 'stock'; item: InventoryItem; matchedBy: 'stockNo' | 'barcode' }
  | { type: 'unknown' };

const normalizeValue = (value: string) => {
  let normalized = String(value || '').trim().toUpperCase();
  // Handle O/0 confusion (OCR/QR common issue) by normalizing both to 0
  normalized = normalized.replace(/O/g, '0');
  return normalized;
};

const normalizeLooseValue = (value: string) => {
  let normalized = normalizeValue(value)
    .replace(/^\*+|\*+$/g, '') // Remove Code39 guard stars
    .replace(/[^A-Z0-9]+/g, '') // Remove non-alphanumeric
    .substring(0, 50); // Limit length for performance
  
  // Handle O/0 confusion (OCR/QR common issue) by normalizing both to 0
  normalized = normalized.replace(/O/g, '0');
  return normalized;
};

const getUniqueLooseMatch = <T,>(items: T[], value: string, selector: (item: T) => string) => {
  const target = normalizeLooseValue(value);
  if (!target) {
    return null;
  }

  const matches = items.filter((item) => normalizeLooseValue(selector(item)) === target);
  if (matches.length !== 1) {
    return null;
  }

  return matches[0];
};

const triggerFeedback = (success: boolean) => {
  if (navigator.vibrate) {
    navigator.vibrate(success ? [80] : [120, 80, 120]);
  }
};

const playBeep = (success: boolean) => {
  const AudioContextClass = window.AudioContext || (window as typeof window & {
    webkitAudioContext?: typeof AudioContext;
  }).webkitAudioContext;

  if (!AudioContextClass) {
    return;
  }

  const audioContext = new AudioContextClass();
  const oscillator = audioContext.createOscillator();
  const gainNode = audioContext.createGain();

  oscillator.type = 'sine';
  oscillator.frequency.value = success ? 920 : 320;
  gainNode.gain.setValueAtTime(0.001, audioContext.currentTime);
  gainNode.gain.exponentialRampToValueAtTime(0.18, audioContext.currentTime + 0.01);
  gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + (success ? 0.12 : 0.18));

  oscillator.connect(gainNode);
  gainNode.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + (success ? 0.12 : 0.18));
  oscillator.onended = () => {
    void audioContext.close();
  };
};

const findMatchingBatchNo = (inventory: InventoryItem[], value: string) => {
  const normalizedValue = normalizeValue(value);
  return inventory.find((item) => normalizeValue(item.batchNo) === normalizedValue)?.batchNo ?? null;
};

const findMatchingStockItem = (inventory: InventoryItem[], value: string) => {
  const normalizedValue = normalizeValue(value);

  return inventory.find((item) => normalizeValue(item.stackNo) === normalizedValue) ?? null;
};

const findMatchingBarcodeItem = (inventory: InventoryItem[], value: string) => {
  const normalizedValue = normalizeValue(value);
  return inventory.find((item) => normalizeValue(item.barcode) === normalizedValue) ?? null;
};

const findMatchingBatchFromBarcode = (inventory: InventoryItem[], value: string) => {
  const normalizedValue = normalizeValue(value);
  const matchingItems = inventory.filter((item) => normalizeValue(item.barcode) === normalizedValue);

  if (matchingItems.length === 0) {
    return null;
  }

  const uniqueBatchNos = Array.from(
    new Set(matchingItems.map((item) => item.batchNo.trim()).filter(Boolean))
  );

  return uniqueBatchNos.length === 1 ? uniqueBatchNos[0] : null;
};

const findMatchingBatchNoLoose = (inventory: InventoryItem[], value: string) => {
  return getUniqueLooseMatch(inventory, value, (item) => item.batchNo)?.batchNo ?? null;
};

const findMatchingStockItemLoose = (inventory: InventoryItem[], value: string) => {
  return getUniqueLooseMatch(inventory, value, (item) => item.stackNo) ?? null;
};

const findMatchingBarcodeItemLoose = (inventory: InventoryItem[], value: string) => {
  return getUniqueLooseMatch(inventory, value, (item) => item.barcode) ?? null;
};

const findMatchingBatchFromBarcodeLoose = (inventory: InventoryItem[], value: string) => {
  const target = normalizeLooseValue(value);
  if (!target) {
    return null;
  }

  const matchingItems = inventory.filter((item) => normalizeLooseValue(item.barcode) === target);
  if (matchingItems.length === 0) {
    return null;
  }

  const uniqueBatchNos = Array.from(
    new Set(matchingItems.map((item) => item.batchNo.trim()).filter(Boolean))
  );

  return uniqueBatchNos.length === 1 ? uniqueBatchNos[0] : null;
};

const resolveScanMatch = (
  inventory: InventoryItem[],
  batchLookup: Map<string, string>,
  batchBarcodeLookup: Map<string, string>,
  stockLookup: Map<string, InventoryItem>,
  barcodeLookup: Map<string, InventoryItem>,
  value: string
): ScanMatch => {
  const normalizedScannedValue = normalizeValue(value);
  const matchedBatchNo =
    batchLookup.get(normalizedScannedValue) ||
    batchBarcodeLookup.get(normalizedScannedValue) ||
    findMatchingBatchNo(inventory, value) ||
    findMatchingBatchFromBarcode(inventory, value);

  if (matchedBatchNo) {
    return { type: 'batch', batchNo: matchedBatchNo };
  }

  const matchedStockItem = stockLookup.get(normalizedScannedValue) || findMatchingStockItem(inventory, value);
  if (matchedStockItem) {
    return { type: 'stock', item: matchedStockItem, matchedBy: 'stockNo' };
  }

  const matchedBarcodeItem = barcodeLookup.get(normalizedScannedValue) || findMatchingBarcodeItem(inventory, value);
  if (matchedBarcodeItem) {
    return { type: 'stock', item: matchedBarcodeItem, matchedBy: 'barcode' };
  }

  const matchedBatchNoLoose =
    findMatchingBatchNoLoose(inventory, value) || findMatchingBatchFromBarcodeLoose(inventory, value);
  if (matchedBatchNoLoose) {
    return { type: 'batch', batchNo: matchedBatchNoLoose };
  }

  const matchedStockItemLoose = findMatchingStockItemLoose(inventory, value);
  if (matchedStockItemLoose) {
    return { type: 'stock', item: matchedStockItemLoose, matchedBy: 'stockNo' };
  }

  const matchedBarcodeItemLoose = findMatchingBarcodeItemLoose(inventory, value);
  if (matchedBarcodeItemLoose) {
    return { type: 'stock', item: matchedBarcodeItemLoose, matchedBy: 'barcode' };
  }

  return { type: 'unknown' };
};

const resolveStockMatchForBatch = (inventory: InventoryItem[], batchNo: string, value: string) => {
  const normalizedBatch = normalizeValue(batchNo);
  const normalizedValue = normalizeValue(value);
  const looseValue = normalizeLooseValue(value);

  const rowsInBatch = inventory.filter(
    (item) => normalizeValue(item.batchNo) === normalizedBatch
  );

  if (rowsInBatch.length === 0) {
    return null;
  }

  const exactStock = rowsInBatch.find((item) => normalizeValue(item.stackNo) === normalizedValue);
  if (exactStock) {
    return { item: exactStock, matchedBy: 'stockNo' as const };
  }

  const exactBarcode = rowsInBatch.find((item) => normalizeValue(item.barcode) === normalizedValue);
  if (exactBarcode) {
    return { item: exactBarcode, matchedBy: 'barcode' as const };
  }

  const looseStockMatches = rowsInBatch.filter(
    (item) => normalizeLooseValue(item.stackNo) === looseValue
  );
  if (looseStockMatches.length === 1) {
    return { item: looseStockMatches[0], matchedBy: 'stockNo' as const };
  }

  const looseBarcodeMatches = rowsInBatch.filter(
    (item) => normalizeLooseValue(item.barcode) === looseValue
  );
  if (looseBarcodeMatches.length === 1) {
    return { item: looseBarcodeMatches[0], matchedBy: 'barcode' as const };
  }

  // Handle AUTO-<batch>-<stock> style QR values from other batch labels by extracting stock suffix.
  const suffixMatches = rowsInBatch.filter((item) => {
    const normalizedStock = normalizeValue(item.stackNo);
    const looseStock = normalizeLooseValue(item.stackNo);
    return (
      normalizedValue.endsWith(normalizedStock) ||
      looseValue.endsWith(looseStock)
    );
  });

  if (suffixMatches.length === 1) {
    return { item: suffixMatches[0], matchedBy: 'stockNo' as const };
  }

  return null;
};

export default function ScannerPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanLockRef = useRef(false);
  const pendingScansRef = useRef<string[]>([]);
  const drainingQueueRef = useRef(false);
  const scanningHintTimeoutRef = useRef<number | null>(null);
  const processScannedValueRef = useRef<(raw: string) => void>(() => {});

  // Live refs — always hold the latest value so ANY closure (even stale ones
  // captured by the barcode scanner callback) can read fresh state.
  const batchNoInputRef = useRef('');
  const inventoryRef = useRef<InventoryItem[]>([]);
  const scannedStockNosRef = useRef<string[]>([]);

  const [scanValue, setScanValue] = useState('');
  const [lastDecodedValue, setLastDecodedValue] = useState('');
  const [batchNoInput, setBatchNoInput] = useState('');
  const [scannedStockNos, setScannedStockNos] = useState<string[]>([]);
  const [closingQuantityInput, setClosingQuantityInput] = useState('0');
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [lastDetectedItem, setLastDetectedItem] = useState<InventoryItem | null>(null);
  const [lastSubmittedCycle, setLastSubmittedCycle] = useState<SubmittedCycle | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraInfo, setCameraInfo] = useState('');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [alert, setAlert] = useState<AlertMessage | null>(null);

  const stockNoInput = scannedStockNos.join(', ');

  const { batchLookup, batchBarcodeLookup, stockLookup, barcodeLookup } = useMemo(() => {
    const nextBatchLookup = new Map<string, string>();
    const nextBatchBarcodeLookup = new Map<string, string>();
    const ambiguousBatchBarcodeKeys = new Set<string>();
    const nextStockLookup = new Map<string, InventoryItem>();
    const nextBarcodeLookup = new Map<string, InventoryItem>();

    inventory.forEach((item) => {
      nextBatchLookup.set(normalizeValue(item.batchNo), item.batchNo);
      nextStockLookup.set(normalizeValue(item.stackNo), item);
      nextBarcodeLookup.set(normalizeValue(item.barcode), item);

      const normalizedBarcode = normalizeValue(item.barcode);
      if (!normalizedBarcode || ambiguousBatchBarcodeKeys.has(normalizedBarcode)) {
        return;
      }

      const existingBatchForBarcode = nextBatchBarcodeLookup.get(normalizedBarcode);
      if (!existingBatchForBarcode) {
        nextBatchBarcodeLookup.set(normalizedBarcode, item.batchNo);
      } else if (normalizeValue(existingBatchForBarcode) !== normalizeValue(item.batchNo)) {
        nextBatchBarcodeLookup.delete(normalizedBarcode);
        ambiguousBatchBarcodeKeys.add(normalizedBarcode);
      }
    });

    return {
      batchLookup: nextBatchLookup,
      batchBarcodeLookup: nextBatchBarcodeLookup,
      stockLookup: nextStockLookup,
      barcodeLookup: nextBarcodeLookup,
    };
  }, [inventory]);

  // Sync live refs on every render so stale closures always read fresh values.
  batchNoInputRef.current = batchNoInput;
  inventoryRef.current = inventory;
  scannedStockNosRef.current = scannedStockNos;

  const loadInventory = async () => {
    try {
      const response = await inventoryApi.getAll();
      setInventory(response.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInventory().catch(() => {
      setAlert({ type: 'error', message: 'Failed to load inventory records.' });
      setLoading(false);
    });

    return () => {
      if (scanningHintTimeoutRef.current !== null) {
        window.clearTimeout(scanningHintTimeoutRef.current);
      }
      if (videoRef.current) {
        stopBarcodeScanner(videoRef.current);
      }
    };
  }, []);

  // closingQuantityInput is set from the inventory expectedQuantity per stock item,
  // NOT from the scan count. Scan count is simply scannedStockNos.length.

  const clearScanningTimeouts = () => {
    if (scanningHintTimeoutRef.current !== null) {
      window.clearTimeout(scanningHintTimeoutRef.current);
      scanningHintTimeoutRef.current = null;
    }
  };

  const scheduleScanningMessage = (delay = 0) => {
    if (scanningHintTimeoutRef.current !== null) {
      window.clearTimeout(scanningHintTimeoutRef.current);
    }

    scanningHintTimeoutRef.current = window.setTimeout(() => {
      setAlert((currentAlert) => {
        if (currentAlert && currentAlert.type !== 'info') {
          return currentAlert;
        }
        return { type: 'info', message: 'Scanning... Please align QR code inside box' };
      });
    }, delay);
  };

  const finishScanAttempt = () => {
    setScanValue('');
    inputRef.current?.focus();
    window.setTimeout(() => {
      scanLockRef.current = false;

      // Deduplicate the pending queue: collapse consecutive identical values
      // so the same QR seen on multiple frames doesn't count multiple times.
      const queue = pendingScansRef.current;
      while (queue.length > 0) {
        const nextScan = queue.shift()!;
        // Skip if the remaining head is the same value (keep collapsing)
        if (queue.length > 0 && queue[0] === nextScan) {
          continue;
        }
        drainingQueueRef.current = true;
        processScannedValueRef.current(nextScan);
        return;
      }

      drainingQueueRef.current = false;
    }, 1);
  };

  const appendScannedStock = (item: InventoryItem, matchedBy: 'stockNo' | 'barcode', autoLockedBatch = false) => {
    setScannedStockNos((currentStockNos) => {
      const nextStockNos = [...currentStockNos, item.stackNo];
      const nextCount =
        currentStockNos.filter((stockNo) => normalizeValue(stockNo) === normalizeValue(item.stackNo)).length + 1;
      
      // Sync ref immediately so subsequent scans see fresh count
      scannedStockNosRef.current = nextStockNos;

      // Closing quantity = expectedQuantity from inventory for this item
      setClosingQuantityInput(String(item.expectedQuantity));
      
      // Show alert with correct count
      const stockReference = matchedBy === 'barcode' ? `QR Value ${item.barcode}` : `Stock No ${item.stackNo}`;
      const autoLockedMessage = autoLockedBatch ? ` Batch ${item.batchNo} locked automatically.` : '';
      
      setAlert({
        type: 'success',
        message:
          nextCount > 1
            ? `${stockReference} scanned ${nextCount} times.${autoLockedMessage}`
            : `${stockReference} stored successfully.${autoLockedMessage}`,
      });
      
      return nextStockNos;
    });

    setLastDetectedItem(item);
    triggerFeedback(true);
    playBeep(true);
    scheduleScanningMessage(1200);
    finishScanAttempt();
  };

  const processScannedValue = (rawValue: string) => {
    const nextValue = rawValue.trim();
    if (!nextValue || loading || scanLockRef.current) {
      return;
    }

    scanLockRef.current = true;
    setLastDecodedValue(nextValue);
    setAlert(null);
    setCameraError('');

    // Read from REFS so we always get the latest values even from stale closures.
    const liveInventory = inventoryRef.current;
    const liveBatchNo = batchNoInputRef.current.trim();
    const liveStockNos = scannedStockNosRef.current;

    if (!isValidBarcode(nextValue)) {
      setLastDetectedItem(null);
      setAlert({ type: 'error', message: 'Data not found in file' });
      triggerFeedback(false);
      playBeep(false);
      scheduleScanningMessage(800);
      finishScanAttempt();
      return;
    }

    // ── FAST PATH: If a batch is already locked, try stock match in that batch FIRST ──
    // This completely avoids the global resolveScanMatch which can misroute stock codes
    // that also appear in other batches.
    if (liveBatchNo) {
      const stockMatchInCurrentBatch = resolveStockMatchForBatch(liveInventory, liveBatchNo, nextValue);
      if (stockMatchInCurrentBatch) {
        appendScannedStock(stockMatchInCurrentBatch.item, stockMatchInCurrentBatch.matchedBy);
        return;
      }
    }

    const scanMatch = resolveScanMatch(
      liveInventory,
      batchLookup,
      batchBarcodeLookup,
      stockLookup,
      barcodeLookup,
      nextValue
    );

    if (scanMatch.type === 'batch') {
      const { batchNo: matchedBatchNo } = scanMatch;

      const isSameBatch = Boolean(liveBatchNo) && normalizeValue(liveBatchNo) === normalizeValue(matchedBatchNo);

      if (isSameBatch) {
        setLastDetectedItem(null);
        setAlert({ type: 'info', message: `Batch ${matchedBatchNo} is already selected.` });
        scheduleScanningMessage(800);
        finishScanAttempt();
        return;
      }

      const isSwitchingBatch = Boolean(liveBatchNo) && normalizeValue(liveBatchNo) !== normalizeValue(matchedBatchNo);

      if (isSwitchingBatch && liveStockNos.length > 0) {
        setLastDetectedItem(null);
        setAlert({
          type: 'warning',
          message: `Batch ${liveBatchNo} already has scanned stock numbers. Submit it before scanning batch ${matchedBatchNo}.`,
        });
        triggerFeedback(false);
        playBeep(false);
        scheduleScanningMessage(800);
        finishScanAttempt();
        return;
      }

      setBatchNoInput(matchedBatchNo);
      batchNoInputRef.current = matchedBatchNo; // Sync ref immediately
      setScannedStockNos([]);
      scannedStockNosRef.current = []; // Sync ref immediately
      setLastDetectedItem(null);
      setClosingQuantityInput('0');
      setAlert({
        type: 'success',
        message: isSwitchingBatch
          ? `Batch changed to ${matchedBatchNo}. You can scan this batch's stock numbers now.`
          : `Batch ${matchedBatchNo} locked successfully.`,
      });
      triggerFeedback(true);
      playBeep(true);
      scheduleScanningMessage(800);
      finishScanAttempt();
      return;
    }

    if (scanMatch.type === 'unknown') {
      setLastDetectedItem(null);
      setAlert({
        type: 'error',
        message: 'Data not found in file',
      });
      triggerFeedback(false);
      playBeep(false);
      scheduleScanningMessage(800);
      finishScanAttempt();
      return;
    }

    const { item: resolvedStockItem, matchedBy } = scanMatch;

    if (!liveBatchNo) {
      setLastDetectedItem(resolvedStockItem);
      setAlert({
        type: 'warning',
        message: `Scan batch QR first. Suggested batch: ${resolvedStockItem.batchNo}`,
      });
      triggerFeedback(false);
      playBeep(false);
      scheduleScanningMessage(800);
      finishScanAttempt();
      return;
    }

    const matchedInCurrentBatch = resolveStockMatchForBatch(liveInventory, liveBatchNo, nextValue);
    if (!matchedInCurrentBatch) {
      setLastDetectedItem(null);
      setAlert({
        type: 'warning',
        message: `${resolvedStockItem.stackNo} does not belong to batch ${liveBatchNo}.`,
      });
      triggerFeedback(false);
      playBeep(false);
      scheduleScanningMessage(800);
      finishScanAttempt();
      return;
    }

    appendScannedStock(matchedInCurrentBatch.item, matchedInCurrentBatch.matchedBy || matchedBy);
  };

  // Keep ref always pointing to the latest processScannedValue so that
  // the camera callback (captured once) always uses fresh React state.
  processScannedValueRef.current = processScannedValue;

  const handleDetectedBarcode = (detectedBarcode: string) => {
    const nextValue = detectedBarcode.trim();
    if (!nextValue) {
      return;
    }

    setLastDecodedValue(nextValue);
    setCameraError('');

    if (scanLockRef.current) {
      // Don't queue the same value that's already pending or being processed
      const lastPending = pendingScansRef.current[pendingScansRef.current.length - 1];
      if (lastPending === nextValue) {
        return; // Already queued — skip duplicate
      }
      pendingScansRef.current.push(nextValue);
      return;
    }

    drainingQueueRef.current = true;
    processScannedValueRef.current(nextValue);
  };

  const startCamera = async () => {
    try {
      clearScanningTimeouts();
      setCameraError('');
      setCameraInfo('');
      if (videoRef.current && canvasRef.current) {
        const result = await startBarcodeScanner(videoRef.current, canvasRef.current, handleDetectedBarcode);
        setIsCameraActive(true);
        setCameraInfo(
          result.autoDetectSupported
            ? 'Camera is active. Native QR detection is running.'
            : result.fallbackDecodeSupported
              ? 'Camera is active. Using fallback QR decoder, so scans may be a little slower.'
              : ''
        );
        setAlert({ type: 'info', message: 'Scanning... Please align QR code inside box' });
      }
    } catch (err: any) {
      const message =
        err?.message === 'Camera permission is required'
          ? 'Camera permission is required'
          : err?.message || 'Unable to access camera. Please try again';
      setCameraError(message);
      setIsCameraActive(false);
    }
  };

  const stopCamera = () => {
    clearScanningTimeouts();
    if (videoRef.current) {
      stopBarcodeScanner(videoRef.current);
    }
    setCameraInfo('');
    setCameraError('');
    setAlert(null);
    setIsCameraActive(false);
  };

  const submitScannedCycle = async () => {
    // Read from refs for fresh values
    const liveBatchNo = batchNoInputRef.current.trim();
    const liveStockNos = scannedStockNosRef.current;

    if (liveStockNos.length === 0) {
      setAlert({ type: 'error', message: 'Scan at least one stock number before submitting.' });
      triggerFeedback(false);
      inputRef.current?.focus();
      return;
    }

    try {
      setSubmitting(true);
      setAlert(null);

      const response = await scansApi.submitBatchScan(liveBatchNo, liveStockNos);
      const savedCycle = response.data;

      setLastSubmittedCycle({
        batchNo: savedCycle.batchNo,
        stockNos: savedCycle.stockNos,
        scannedQuantity: savedCycle.scannedQuantity,
        closingQuantity: closingQuantityInput,
      });
      setLastDetectedItem(null);

      // Reset state + refs together
      setScannedStockNos([]);
      scannedStockNosRef.current = [];
      setBatchNoInput('');
      batchNoInputRef.current = '';
      setScanValue('');
      setClosingQuantityInput('0');

      setAlert({
        type: 'success',
        message: `Saved batch ${savedCycle.batchNo} with ${savedCycle.scannedQuantity} scanned stock number(s).`,
      });
      triggerFeedback(true);
      playBeep(true);
      await loadInventory();
      inputRef.current?.focus();
    } catch (err: any) {
      const message = err?.response?.data?.error || 'Failed to submit scanned batch';
      setAlert({ type: 'error', message });
      triggerFeedback(false);
      playBeep(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* ── Top Bar ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
            Scanner Console
          </h1>
          <p className="mt-0.5 text-[13px] text-slate-500 dark:text-slate-400">
            Scan batch QR &rarr; scan stock QR codes &rarr; auto-submit
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${
            isCameraActive
              ? 'bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
              : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
          }`}>
            <span className={`h-2 w-2 rounded-full ${isCameraActive ? 'animate-pulse bg-emerald-500' : 'bg-slate-400'}`} />
            {isCameraActive ? 'Camera Active' : 'Camera Off'}
          </span>
        </div>
      </div>

      {/* ── Alert ── */}
      <AnimatePresence mode="wait">
        {alert && (
          <motion.div
            key={alert.type + alert.message}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className={
              alert.type === 'success' ? 'alert-success'
                : alert.type === 'info' ? 'alert-info'
                : alert.type === 'warning' ? 'alert-warning'
                : 'alert-error'
            }
          >
            {alert.type === 'success' ? <CheckCircle2 size={16} />
              : alert.type === 'info' ? <ScanLine size={16} />
              : alert.type === 'warning' ? <AlertTriangle size={16} />
              : <AlertCircle size={16} />}
            <span className="text-[13px]">{alert.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Main Grid: Camera + Info Panel ── */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.4fr,1fr]">
        {/* Camera Panel */}
        <div className="section-card overflow-hidden">
          {/* Camera viewport */}
          <div className="relative bg-slate-950">
            <div
              className="relative mx-auto overflow-hidden"
              style={{ width: '100%', maxWidth: '820px', height: '340px' }}
            >
              <video
                ref={videoRef}
                className={`h-full w-full object-cover ${isCameraActive ? 'block' : 'hidden'}`}
                autoPlay
                playsInline
                muted
              />
              {isCameraActive ? (
                <>
                  <div className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/50" />
                  {/* Scan zone frame */}
                  <div className="absolute inset-y-8 left-1/2 w-64 max-w-[78%] -translate-x-1/2">
                    {/* Corner markers */}
                    <div className="absolute -left-0.5 -top-0.5 h-5 w-5 rounded-tl-lg border-l-2 border-t-2 border-cyan-400" />
                    <div className="absolute -right-0.5 -top-0.5 h-5 w-5 rounded-tr-lg border-r-2 border-t-2 border-cyan-400" />
                    <div className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-lg border-b-2 border-l-2 border-cyan-400" />
                    <div className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-br-lg border-b-2 border-r-2 border-cyan-400" />
                    {/* Scanning line */}
                    <div className="absolute inset-x-0 top-0 h-px animate-pulse bg-gradient-to-r from-transparent via-cyan-400 to-transparent" style={{ animation: 'scanline 2s ease-in-out infinite' }} />
                  </div>
                  {/* Bottom overlay info */}
                  <div className="absolute bottom-0 inset-x-0 flex items-center justify-between px-4 py-2.5 bg-black/60 backdrop-blur-sm">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                      <Radio size={12} className="animate-pulse" /> Live scan zone
                    </span>
                    {lastDecodedValue && (
                      <span className="max-w-[50%] truncate font-mono text-[11px] text-white/60">
                        {lastDecodedValue}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-900">
                  <div className="grid h-16 w-16 place-items-center rounded-2xl bg-slate-800 text-slate-600">
                    <Camera size={28} />
                  </div>
                  <p className="text-[13px] text-slate-500">Click "Start Camera" to begin</p>
                </div>
              )}
            </div>
            <canvas ref={canvasRef} className="hidden" />
          </div>

          {/* Camera controls */}
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 p-3 dark:border-slate-800/60">
            {!isCameraActive ? (
              <button onClick={startCamera} className="btn-primary gap-1.5 py-2.5 text-[13px]">
                <Camera size={15} /> Start Camera
              </button>
            ) : (
              <button onClick={stopCamera} className="btn-danger gap-1.5 py-2.5 text-[13px]">
                <Camera size={15} /> Stop Camera
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setScannedStockNos([]);
                setClosingQuantityInput('0');
                setLastDetectedItem(null);
                setAlert({ type: 'info', message: 'Stock number box cleared.' });
                inputRef.current?.focus();
              }}
              className="btn-secondary gap-1.5 py-2.5 text-[13px]"
            >
              <Eraser size={14} /> Clear Stocks
            </button>
            <button
              type="button"
              onClick={() => {
                setBatchNoInput('');
                setScannedStockNos([]);
                setClosingQuantityInput('0');
                setLastDetectedItem(null);
                setAlert({ type: 'info', message: 'Batch and stock boxes reset.' });
                inputRef.current?.focus();
              }}
              className="btn-secondary gap-1.5 py-2.5 text-[13px]"
            >
              <RotateCcw size={14} /> Reset All
            </button>
            {cameraInfo && <p className="ml-auto text-[11px] text-cyan-600 dark:text-cyan-400">{cameraInfo}</p>}
            {cameraError && <p className="ml-auto text-[11px] text-red-500">{cameraError}</p>}
          </div>
        </div>

        {/* Right Side Info Panel */}
        <div className="space-y-4">
          {/* Status cards grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="metric-card">
              <div className="flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-lg bg-cyan-500/10 text-cyan-600 dark:bg-cyan-500/15 dark:text-cyan-400">
                  <Layers size={15} />
                </div>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Batch</p>
              </div>
              <p className="mt-2 truncate text-lg font-extrabold">{batchNoInput || '—'}</p>
            </div>
            <div className="metric-card">
              <div className="flex items-center gap-2">
                <div className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                  <Activity size={15} />
                </div>
                <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Scans</p>
              </div>
              <p className="mt-2 text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">{scannedStockNos.length}</p>
            </div>
          </div>

          {/* Last decoded */}
          <div className="metric-card">
            <div className="flex items-center gap-2">
              <div className="grid h-8 w-8 place-items-center rounded-lg bg-violet-500/10 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400">
                <Eye size={15} />
              </div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">Last Decoded</p>
            </div>
            <p className="mt-2 break-all font-mono text-xs text-slate-700 dark:text-slate-300">{lastDecodedValue || '—'}</p>
          </div>

          {/* Process guide */}
          <div className="rounded-xl border border-cyan-200/40 bg-cyan-50/40 p-4 dark:border-cyan-800/30 dark:bg-cyan-950/15">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">Workflow</p>
            <div className="mt-2.5 space-y-2">
              {[
                { step: '1', text: 'Scan batch QR to lock Batch No' },
                { step: '2', text: 'Scan stock QR codes one by one' },
                { step: '3', text: 'Closing Qty auto-fills from file' },
                { step: '4', text: 'Submit when done scanning' },
              ].map((s) => (
                <div key={s.step} className="flex items-center gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-cyan-500/15 text-[10px] font-bold text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300">
                    {s.step}
                  </span>
                  <span className="text-[12px] text-cyan-800 dark:text-cyan-200">{s.text}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Input Fields ── */}
      <div className="section-card p-4 md:p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="scanner-batchno-input" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              <Layers size={12} className="mr-1 inline" />
              Batch No
            </label>
            <input
              id="scanner-batchno-input"
              value={batchNoInput}
              placeholder="Scan batch QR code"
              className="field-premium font-semibold"
              readOnly
            />
          </div>

          <div>
            <label htmlFor="scanner-closing-quantity-input" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              <Hash size={12} className="mr-1 inline" />
              Closing Qty (from file)
            </label>
            <input
              id="scanner-closing-quantity-input"
              value={closingQuantityInput}
              placeholder="0"
              className="field-premium text-lg font-extrabold"
              readOnly
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
              <Package size={12} className="mr-1 inline" />
              Scan Count
            </label>
            <div className="grid h-[46px] place-items-center rounded-xl border bg-emerald-50/50 text-lg font-extrabold text-emerald-600 dark:border-slate-700 dark:bg-emerald-950/20 dark:text-emerald-400" style={{ borderColor: 'var(--card-border)' }}>
              {scannedStockNos.length}
            </div>
          </div>
        </div>

        {/* Stock Nos textarea */}
        <div className="mt-4">
          <label htmlFor="scanner-stockno-input" className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            <Barcode size={12} className="mr-1 inline" />
            Stock No Box (comma-separated)
          </label>
          <textarea
            id="scanner-stockno-input"
            value={stockNoInput}
            placeholder="Scanned stock numbers will appear here"
            className="field-premium min-h-[80px] text-[13px]"
            readOnly
          />
        </div>

        {/* Manual entry + Submit */}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            processScannedValue(scanValue);
          }}
          className="mt-4"
        >
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">
            Manual entry
          </label>
          <div className="flex gap-2">
            <input
              ref={inputRef}
              value={scanValue}
              onChange={(event) => setScanValue(event.target.value)}
              placeholder="Scan or type batch no / stock no / QR value"
              className="field-premium flex-1"
              disabled={loading || submitting}
            />
            <button
              type="submit"
              disabled={submitting || loading || !scanValue.trim()}
              className="btn-primary disabled:opacity-50"
            >
              <ScanLine size={15} /> Capture
            </button>
          </div>
        </form>

        <button
          type="button"
          onClick={() => void submitScannedCycle()}
          disabled={submitting || loading || !batchNoInput.trim() || scannedStockNos.length === 0}
          className="btn-primary mt-4 w-full gap-2 py-3 text-[15px] disabled:opacity-50"
        >
          <Send size={16} />
          {submitting ? 'Submitting...' : 'Submit Cycle Count'}
        </button>
      </div>

      {/* ── Scanned / Submitted Data Cards ── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AnimatePresence>
          {lastDetectedItem && (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="section-card overflow-hidden"
            >
              <div className="border-b border-slate-200/60 bg-cyan-50/50 px-4 py-3 dark:border-slate-800/50 dark:bg-cyan-950/20">
                <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-cyan-700 dark:text-cyan-300">Last Scanned Item</p>
              </div>
              <div className="grid grid-cols-2 gap-px bg-slate-200/50 dark:bg-slate-800/50 sm:grid-cols-4">
                {[
                  { label: 'Stock', value: lastDetectedItem.stackNo },
                  { label: 'Batch', value: lastDetectedItem.batchNo },
                  { label: 'Closing Q', value: lastDetectedItem.expectedQuantity },
                  { label: 'QR Value', value: lastDetectedItem.barcode, mono: true },
                ].map((d) => (
                  <div key={d.label} className="bg-white p-3 dark:bg-[#0b1021]">
                    <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">{d.label}</p>
                    <p className={`mt-0.5 text-[13px] font-semibold ${d.mono ? 'font-mono text-[12px]' : ''}`}>{d.value}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {lastSubmittedCycle && (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              className="section-card overflow-hidden"
            >
              <div className="border-b border-slate-200/60 bg-emerald-50/50 px-4 py-3 dark:border-slate-800/50 dark:bg-emerald-950/20">
                <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-emerald-700 dark:text-emerald-300">Last Submitted Cycle</p>
              </div>
              <div className="grid grid-cols-2 gap-px bg-slate-200/50 dark:bg-slate-800/50 sm:grid-cols-4">
                {[
                  { label: 'Stock', value: lastSubmittedCycle.stockNos.join(', ') },
                  { label: 'Batch', value: lastSubmittedCycle.batchNo },
                  { label: 'Closing Q', value: lastSubmittedCycle.closingQuantity },
                  { label: 'Scanned', value: lastSubmittedCycle.scannedQuantity },
                ].map((d) => (
                  <div key={d.label} className="bg-white p-3 dark:bg-[#0b1021]">
                    <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400 dark:text-slate-500">{d.label}</p>
                    <p className="mt-0.5 text-[13px] font-semibold">{d.value}</p>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
