import fs from 'fs';
import path from 'path';
import QRCode from 'qrcode';

const outputDir = path.resolve('qr-samples');
const csvPath = path.resolve('EXAMPLE_INVENTORY.csv');

// Simple CSV parser for our specific format
const parseCsv = (data) => {
  const lines = data.split('\n').map(line => line.trim()).filter(Boolean);
  const headers = lines[0].split(',').map(h => h.trim());
  const records = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(',').map(v => v.trim());
    const record = {};
    headers.forEach((header, idx) => {
      record[header] = values[idx] || '';
    });
    records.push(record);
  }
  
  return records;
};

// Read and parse the CSV file
const csvData = fs.readFileSync(csvPath, 'utf8');
const records = parseCsv(csvData);

// Extract unique batch numbers and stock numbers from CSV
const uniqueBatches = new Set();
const uniqueStocks = new Set();

records.forEach((record) => {
  if (record.BATCHNO) {
    uniqueBatches.add(record.BATCHNO.trim());
  }
  if (record.STOCKNO) {
    uniqueStocks.add(record.STOCKNO.trim());
  }
});

// Build sample values from CSV data (limit to ~8 total for demo)
const sampleValues = [];

// Add first 3 unique batches
let batchCount = 0;
for (const batch of uniqueBatches) {
  if (batchCount >= 3) break;
  sampleValues.push({ type: 'BATCH NO', value: batch });
  batchCount++;
}

// Add first 5 unique stocks
let stockCount = 0;
for (const stock of uniqueStocks) {
  if (stockCount >= 5) break;
  sampleValues.push({ type: 'STOCK NO', value: stock });
  stockCount++;
}

console.log('📊 Generating QR codes from inventory...');
console.log(`   Batches: ${uniqueBatches.size} unique`);
console.log(`   Stocks: ${uniqueStocks.size} unique`);
console.log(`   Sample QRs: ${sampleValues.length} codes`);



if (!fs.existsSync(outputDir)) {
  fs.mkdirSync(outputDir, { recursive: true });
}

const escapeXml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const getLabelFontSize = (value) => {
  if (value.length <= 8) {
    return 40;
  }
  if (value.length <= 14) {
    return 34;
  }
  return 28;
};

const buildLabeledSvg = async (type, value) => {
  const qrSize = 520;
  const cardWidth = 600;
  const topPadding = 34;
  const sidePadding = 40;
  const labelBlockHeight = 160;
  const cardHeight = topPadding + qrSize + labelBlockHeight;

  const qrDataUrl = await QRCode.toDataURL(value, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: qrSize,
    color: {
      dark: '#0a0a0a',
      light: '#ffffff',
    },
  });

  const escapedType = escapeXml(type);
  const escapedValue = escapeXml(value);
  const valueFont = getLabelFontSize(value);
  const qrX = Math.floor((cardWidth - qrSize) / 2);
  const qrY = topPadding;
  const typeY = qrY + qrSize + 52;
  const valueY = qrY + qrSize + 108;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${cardWidth}" height="${cardHeight}" viewBox="0 0 ${cardWidth} ${cardHeight}">
  <rect x="0" y="0" width="${cardWidth}" height="${cardHeight}" fill="#f8fafc" rx="28" ry="28"/>
  <rect x="16" y="16" width="${cardWidth - 32}" height="${cardHeight - 32}" fill="#ffffff" stroke="#e2e8f0" stroke-width="2" rx="24" ry="24"/>
  <image x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" href="${qrDataUrl}"/>
  <line x1="${sidePadding}" y1="${qrY + qrSize + 18}" x2="${cardWidth - sidePadding}" y2="${qrY + qrSize + 18}" stroke="#e5e7eb" stroke-width="2"/>
  <text x="${Math.floor(cardWidth / 2)}" y="${typeY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700" fill="#475569">${escapedType}</text>
  <text x="${Math.floor(cardWidth / 2)}" y="${valueY}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="${valueFont}" font-weight="900" fill="#0f172a">${escapedValue}</text>
</svg>`;
};

const writeAll = async () => {
  if (sampleValues.length === 0) {
    console.warn('⚠️  No sample values extracted from CSV');
    return;
  }

  console.log('\n🔄 Generating QR codes...');
  for (const item of sampleValues) {
    const safeName = item.value.replace(/[^A-Za-z0-9_-]+/g, '_');
    const svgPath = path.join(outputDir, `${safeName}.svg`);
    const svg = await buildLabeledSvg(item.type, item.value);
    fs.writeFileSync(svgPath, svg, 'utf8');
    console.log(`✓ ${item.type}: ${item.value}`);
  }

  const valuesFile = path.join(outputDir, 'QR_VALUES.txt');
  fs.writeFileSync(
    valuesFile,
    sampleValues.map((item) => `${item.type}: ${item.value}`).join('\n'),
    'utf8'
  );

  console.log(`\n✅ Successfully generated ${sampleValues.length} labeled QR SVG files in ${outputDir}`);
};

writeAll().catch((error) => {
  console.error('❌ Failed to generate QR samples:', error);
  process.exitCode = 1;
});
