type BarcodeScannerResult = {
  autoDetectSupported: boolean;
  fallbackDecodeSupported: boolean;
};

type BarcodeDetectedCallback = (value: string) => void;

type ScanRegion = {
  left: number;
  top: number;
  width: number;
  height: number;
};

declare global {
  interface Window {
    BarcodeDetector?: {
      new (options?: { formats?: string[] }): {
        detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
      };
      getSupportedFormats?: () => Promise<string[]>;
    };
  }
}

let nativeScanIntervalId: number | null = null;
let fallbackScanIntervalId: number | null = null;
let nativeAnimationFrameId: number | null = null;
let fallbackAnimationFrameId: number | null = null;
let detectorBusy = false;
let fallbackBusy = false;
let lastDetectedValue = '';
let lastDetectedAt = 0;
let nativeFrameCanvas: HTMLCanvasElement | null = null;
let fallbackFrameCanvas: HTMLCanvasElement | null = null;
let fallbackFrameCounter = 0;

const NATIVE_SCAN_INTERVAL_MS = 32;
const FALLBACK_SCAN_INTERVAL_MS = 42;
const DUPLICATE_SUPPRESSION_MS = 1500;
const MAX_NATIVE_FRAME_DIMENSION = 960;
const MAX_FALLBACK_FRAME_DIMENSION = 720;
const QR_FORMAT = 'qr_code';

const getNativeFrameCanvas = () => {
  if (!nativeFrameCanvas) {
    nativeFrameCanvas = document.createElement('canvas');
  }

  return nativeFrameCanvas;
};

const getFallbackFrameCanvas = () => {
  if (!fallbackFrameCanvas) {
    fallbackFrameCanvas = document.createElement('canvas');
  }

  return fallbackFrameCanvas;
};

const normalizeDetectedValue = (value?: string | null) => {
  const normalized = String(value || '').replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return null;
  }

  const now = Date.now();
  // Ultra-aggressive: Allow instant rescans for different QR codes
  if (normalized === lastDetectedValue && Math.abs(now - lastDetectedAt) < DUPLICATE_SUPPRESSION_MS) {
    return null;
  }

  lastDetectedValue = normalized;
  lastDetectedAt = now;
  return normalized;
};

const buildScanRegions = (sourceWidth: number, sourceHeight: number): ScanRegion[] => {
  const centerWidth = Math.floor(sourceWidth * 0.78);
  const centerHeight = Math.floor(sourceHeight * 0.78);

  return [
    {
      left: Math.floor((sourceWidth - centerWidth) / 2),
      top: Math.floor((sourceHeight - centerHeight) / 2),
      width: centerWidth,
      height: centerHeight,
    },
  ].filter((region) => region.width > 0 && region.height > 0);
};

const getScaledDimensions = (width: number, height: number, maxDimension: number) => {
  const largestSide = Math.max(width, height);
  if (largestSide <= maxDimension) {
    return { width, height };
  }

  const scale = maxDimension / largestSide;
  return {
    width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)),
  };
};

const drawRegionToCanvas = (
  videoElement: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
  region: ScanRegion,
  maxDimension: number
) => {
  const scaled = getScaledDimensions(region.width, region.height, maxDimension);

  if (canvas.width !== scaled.width || canvas.height !== scaled.height) {
    canvas.width = scaled.width;
    canvas.height = scaled.height;
  }

  context.imageSmoothingEnabled = true;

  context.drawImage(
    videoElement,
    region.left,
    region.top,
    region.width,
    region.height,
    0,
    0,
    canvas.width,
    canvas.height
  );
};

const stopDetectionLoop = () => {
  if (nativeScanIntervalId !== null) {
    window.clearInterval(nativeScanIntervalId);
    nativeScanIntervalId = null;
  }
  if (fallbackScanIntervalId !== null) {
    window.clearInterval(fallbackScanIntervalId);
    fallbackScanIntervalId = null;
  }
  if (nativeAnimationFrameId !== null) {
    window.cancelAnimationFrame(nativeAnimationFrameId);
    nativeAnimationFrameId = null;
  }
  if (fallbackAnimationFrameId !== null) {
    window.cancelAnimationFrame(fallbackAnimationFrameId);
    fallbackAnimationFrameId = null;
  }

  detectorBusy = false;
  fallbackBusy = false;
  fallbackFrameCounter = 0;
};

const getQrDetector = async () => {
  if (!window.BarcodeDetector) {
    return null;
  }

  if (!window.BarcodeDetector.getSupportedFormats) {
    return new window.BarcodeDetector({ formats: [QR_FORMAT] });
  }

  const supportedFormats = await window.BarcodeDetector.getSupportedFormats();
  if (!supportedFormats.includes(QR_FORMAT)) {
    return null;
  }

  return new window.BarcodeDetector({ formats: [QR_FORMAT] });
};

const getCameraStream = async () => {
  const attempts: MediaStreamConstraints[] = [
    {
      video: {
        facingMode: { exact: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    {
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
    {
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
      },
      audio: false,
    },
  ];

  let lastError: unknown = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError ?? new Error('Unable to access camera.');
};

const beginQrDetectionLoop = async (
  videoElement: HTMLVideoElement,
  onDetected?: BarcodeDetectedCallback
) => {
  const detector = await getQrDetector();
  if (!detector) {
    return false;
  }

  const nativeCanvas = getNativeFrameCanvas();
  const context = nativeCanvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return false;
  }

  let lastScanAt = 0;

  const runDetection = async (frameTime: number) => {
    nativeAnimationFrameId = window.requestAnimationFrame(runDetection);

    if (videoElement.readyState < 2 || videoElement.videoWidth === 0 || videoElement.videoHeight === 0) {
      return;
    }

    if (frameTime - lastScanAt < NATIVE_SCAN_INTERVAL_MS) {
      return;
    }

    if (detectorBusy) {
      return;
    }

    try {
      detectorBusy = true;
      lastScanAt = frameTime;

      const fullFrameResults = await detector.detect(videoElement);
      for (const qr of fullFrameResults) {
        const normalized = normalizeDetectedValue(qr?.rawValue);
        if (normalized) {
          onDetected?.(normalized);
          return;
        }
      }
      const regions = buildScanRegions(videoElement.videoWidth, videoElement.videoHeight);
      for (const region of regions) {
        drawRegionToCanvas(videoElement, nativeCanvas, context, region, MAX_NATIVE_FRAME_DIMENSION);
        const regionResults = await detector.detect(nativeCanvas);

        for (const qr of regionResults) {
          const normalized = normalizeDetectedValue(qr?.rawValue);
          if (normalized) {
            onDetected?.(normalized);
            return;
          }
        }
      }
    } finally {
      detectorBusy = false;
    }
  };

  nativeAnimationFrameId = window.requestAnimationFrame(runDetection);

  return true;
};

const beginFallbackDecodeLoop = async (
  videoElement: HTMLVideoElement,
  onDetected?: BarcodeDetectedCallback
) => {
  const { default: jsQR } = await import('jsqr');

  const fallbackCanvas = getFallbackFrameCanvas();
  const context = fallbackCanvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return false;
  }

  let lastScanAt = 0;

  const runDecode = (frameTime: number) => {
    fallbackAnimationFrameId = window.requestAnimationFrame(runDecode);

    if (videoElement.readyState < 2 || videoElement.videoWidth === 0 || videoElement.videoHeight === 0) {
      return;
    }

    if (frameTime - lastScanAt < FALLBACK_SCAN_INTERVAL_MS) {
      return;
    }

    if (fallbackBusy) {
      return;
    }

    try {
      fallbackBusy = true;
      lastScanAt = frameTime;
      fallbackFrameCounter += 1;

      const fullWidth = videoElement.videoWidth;
      const fullHeight = videoElement.videoHeight;
      const regions = buildScanRegions(fullWidth, fullHeight);

      // Fast path: center crop every frame, full-frame only every 4th frame.
      drawRegionToCanvas(videoElement, fallbackCanvas, context, regions[0], MAX_FALLBACK_FRAME_DIMENSION);

      let imageData = context.getImageData(0, 0, fallbackCanvas.width, fallbackCanvas.height);
      let qr = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'attemptBoth',
      });

      let normalized = normalizeDetectedValue(qr?.data);
      if (normalized) {
        onDetected?.(normalized);
        return;
      }

      if (fallbackFrameCounter % 4 === 0) {
        drawRegionToCanvas(
          videoElement,
          fallbackCanvas,
          context,
          {
            left: 0,
            top: 0,
            width: fullWidth,
            height: fullHeight,
          },
          MAX_FALLBACK_FRAME_DIMENSION
        );
        imageData = context.getImageData(0, 0, fallbackCanvas.width, fallbackCanvas.height);
        qr = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });

        normalized = normalizeDetectedValue(qr?.data);
        if (normalized) {
          onDetected?.(normalized);
        }
      }
    } finally {
      fallbackBusy = false;
    }
  };

  fallbackAnimationFrameId = window.requestAnimationFrame(runDecode);

  return true;
};

export const startBarcodeScanner = async (
  videoElement: HTMLVideoElement,
  _canvasElement: HTMLCanvasElement,
  onDetected?: BarcodeDetectedCallback
): Promise<BarcodeScannerResult> => {
  if (!window.isSecureContext && window.location.hostname !== 'localhost') {
    throw new Error('Camera access requires HTTPS or localhost.');
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser does not support camera access.');
  }

  try {
    stopDetectionLoop();
    lastDetectedValue = '';
    lastDetectedAt = 0;

    const stream = await getCameraStream();

    const [videoTrack] = stream.getVideoTracks();
    if (videoTrack) {
      const capabilities = videoTrack.getCapabilities?.() as MediaTrackCapabilities & {
        focusMode?: string[];
        exposureMode?: string[];
        whiteBalanceMode?: string[];
      };

      const advancedConstraints: Record<string, unknown> = {};
      if (capabilities?.focusMode?.includes('continuous')) {
        advancedConstraints.focusMode = 'continuous';
      }
      if (capabilities?.exposureMode?.includes('continuous')) {
        advancedConstraints.exposureMode = 'continuous';
      }
      if (capabilities?.whiteBalanceMode?.includes('continuous')) {
        advancedConstraints.whiteBalanceMode = 'continuous';
      }

      if (Object.keys(advancedConstraints).length > 0) {
        try {
          await videoTrack.applyConstraints({
            advanced: [advancedConstraints],
          });
        } catch (error) {
          console.warn('Could not apply advanced camera constraints:', error);
        }
      }
    }

    videoElement.srcObject = stream;
    await new Promise<void>((resolve, reject) => {
      videoElement.onloadedmetadata = async () => {
        try {
          await videoElement.play();
          window.setTimeout(resolve, 250);
        } catch (error) {
          reject(error);
        }
      };
    });

    const autoDetectSupported = await beginQrDetectionLoop(videoElement, onDetected);
    let fallbackDecodeSupported = false;

    if (!autoDetectSupported) {
      fallbackDecodeSupported = await beginFallbackDecodeLoop(videoElement, onDetected);
    }

    if (!autoDetectSupported && !fallbackDecodeSupported) {
      throw new Error('This browser does not support QR scanning.');
    }

    return { autoDetectSupported, fallbackDecodeSupported };
  } catch (error) {
    console.error('Error accessing camera:', error);

    if (error instanceof DOMException) {
      if (error.name === 'NotAllowedError') {
        throw new Error('Camera permission is required');
      }
      if (error.name === 'NotFoundError') {
        throw new Error('No camera was found on this device.');
      }
      if (error.name === 'NotReadableError') {
        throw new Error('The camera is already being used by another application.');
      }
    }

    if (error instanceof Error) {
      throw error;
    }

    throw new Error('Unable to access camera.');
  }
};

export const stopBarcodeScanner = (videoElement: HTMLVideoElement): void => {
  stopDetectionLoop();

  if (videoElement.srcObject) {
    const tracks = (videoElement.srcObject as MediaStream).getTracks();
    tracks.forEach((track) => track.stop());
    videoElement.srcObject = null;
  }
};

export const isValidBarcode = (value: string): boolean => {
  return String(value || '').trim().length > 0;
};
