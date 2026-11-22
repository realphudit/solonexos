import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];

function walkFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

// 1. Check package.json dependencies
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
for (const forbidden of ['firebase-functions', '@google-cloud/storage', 'next', 'firebase-admin']) {
  if (forbidden in allDeps) {
    errors.push(`Forbidden Spark-violating package in package.json: ${forbidden}`);
  }
}

// 2. Scan src/ for forbidden Firebase/LINE Notify usage or leaked API keys
const srcFiles = walkFiles(path.join(ROOT, 'src'));
const forbiddenPatterns = [
  { regex: /firebase\/functions/, msg: 'Import of firebase/functions violates Spark Free Plan' },
  { regex: /firebase\/storage/, msg: 'Import of firebase/storage violates Spark Free Plan' },
  { regex: /notify-api\.line\.me/, msg: 'Deprecated LINE Notify endpoint is forbidden' },
  { regex: /AIzaSy[0-9A-Za-z_-]{20,}/, msg: 'Possible hardcoded Firebase API key in src/' },
  { regex: /frappe\/erpnext/i, msg: 'Unexpected reference to GPLv3 frappe source code' },
];

for (const file of srcFiles) {
  const content = fs.readFileSync(file, 'utf8');
  for (const rule of forbiddenPatterns) {
    if (rule.regex.test(content)) {
      errors.push(`${path.relative(ROOT, file)}: ${rule.msg}`);
    }
  }
}

// 3. Verify firestore.rules strict uid isolation & append-only stock_ledger
const rulesPath = path.join(ROOT, 'firestore.rules');
if (!fs.existsSync(rulesPath)) {
  errors.push('Missing firestore.rules at repository root');
} else {
  const rulesText = fs.readFileSync(rulesPath, 'utf8');
  const activeLines = rulesText
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n');
  if (/allow\s+read\s*,\s*write\s*:\s*if\s+true\s*;/.test(activeLines)) {
    errors.push('firestore.rules contains insecure "allow read, write: if true;"');
  }
  if (!rulesText.includes('function isOwner(userId)')) {
    errors.push('firestore.rules missing isOwner(userId) uid isolation check');
  }
  if (!rulesText.includes('allow update: if false;')) {
    errors.push('firestore.rules missing append-only stock_ledger rule (allow update: if false;)');
  }
}

// 4. Verify .gitignore protections
const gitignorePath = path.join(ROOT, '.gitignore');
const gitignore = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf8') : '';
for (const entry of ['.env', 'node_modules/', 'dist/', 'desktop.ini']) {
  if (!gitignore.includes(entry)) {
    errors.push(`.gitignore missing required ignore pattern: ${entry}`);
  }
}

// 5. Verify Mandatory Human-in-the-Loop Tax/Accounting Disclaimer in UI and Print View
const footerPath = path.join(ROOT, 'src/components/layout/LegalDisclaimerFooter.tsx');
const printPath = path.join(ROOT, 'src/components/documents/PrintDocumentView.tsx');
if (!fs.existsSync(footerPath)) {
  errors.push('Missing disclaimer component: src/components/layout/LegalDisclaimerFooter.tsx');
} else if (!fs.readFileSync(footerPath, 'utf8').includes('ไม่ถือเป็นคำปรึกษาทางกฎหมายหรือภาษี')) {
  errors.push('LegalDisclaimerFooter.tsx missing mandatory Human-in-the-Loop tax disclaimer');
}
if (!fs.existsSync(printPath)) {
  errors.push('Missing print component: src/components/documents/PrintDocumentView.tsx');
} else {
  const printTxt = fs.readFileSync(printPath, 'utf8');
  if (
    !printTxt.includes('ไม่ถือเป็นคำปรึกษาทางกฎหมายหรือภาษี') &&
    !printTxt.includes('MANDATORY_DISCLAIMER_TEXT')
  ) {
    errors.push('PrintDocumentView.tsx does not render MANDATORY_DISCLAIMER_TEXT');
  }
}

if (errors.length > 0) {
  console.error('SPARK GUARDRAIL CHECK FAILED:\n' + errors.map((e) => ` - ${e}`).join('\n'));
  process.exit(1);
}

console.log('Spark Plan & Security Guardrails Check PASSED (0 violations).');
