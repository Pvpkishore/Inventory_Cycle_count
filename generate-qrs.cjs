const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');

const OUTPUT_DIR = path.join(__dirname, 'qr-codes');

const batches = [
  '2F-D-R1-1',
  '2F-D-R1-10',
];

const stocks = [
  { stock: 'BTPD19163', batch: '2F-D-R1-1' },
  { stock: 'BTPD9394',  batch: '2F-D-R1-1' },
  { stock: 'BTPD9395',  batch: '2F-D-R1-1' },
  { stock: 'BTPD9396',  batch: '2F-D-R1-1' },
  { stock: 'BTPD9397',  batch: '2F-D-R1-1' },
  { stock: 'BTPD19150', batch: '2F-D-R1-10' },
  { stock: 'BTPD9328',  batch: '2F-D-R1-10' },
];

const QR_OPTIONS = {
  width: 400,
  margin: 2,
  color: { dark: '#000000', light: '#ffffff' },
  errorCorrectionLevel: 'H',
};

async function main() {
  // Create directories
  const batchDir = path.join(OUTPUT_DIR, 'batches');
  const stockDir = path.join(OUTPUT_DIR, 'stocks');
  fs.mkdirSync(batchDir, { recursive: true });
  fs.mkdirSync(stockDir, { recursive: true });

  // Generate batch QRs
  for (const b of batches) {
    const safeName = b.replace(/[^a-zA-Z0-9_-]/g, '_');
    const filePath = path.join(batchDir, `BATCH_${safeName}.png`);
    await QRCode.toFile(filePath, b, QR_OPTIONS);
    console.log(`✅ Batch QR: ${filePath}  →  "${b}"`);
  }

  // Generate stock QRs (sub-folder per batch)
  for (const s of stocks) {
    const safeBatch = s.batch.replace(/[^a-zA-Z0-9_-]/g, '_');
    const dir = path.join(stockDir, safeBatch);
    fs.mkdirSync(dir, { recursive: true });
    const filePath = path.join(dir, `STOCK_${s.stock}.png`);
    await QRCode.toFile(filePath, s.stock, QR_OPTIONS);
    console.log(`✅ Stock QR: ${filePath}  →  "${s.stock}"`);
  }

  console.log(`\nDone! ${batches.length} batch + ${stocks.length} stock QR codes saved to: ${OUTPUT_DIR}`);
}

main().catch(err => { console.error(err); process.exit(1); });
