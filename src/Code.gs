/**
 * Collection Catalogue v2: photo-to-database for any collectible
 * ----------------------------------------------------------------
 * Snap a photo in the AppSheet app. This script:
 *   1. Classifies the item (watch, coin, camera, trading card, ...) unless you picked a category
 *   2. Extracts category-specific details using the prompt and fields defined in the Categories tab
 *   3. Writes shared fields to the Items tab and details to that category's tab
 *   4. Flags low-confidence results as "Needs Review"
 *
 * Setup (see docs/SETUP.md):
 *   - Create this as a STANDALONE project at script.google.com (not Extensions > Apps Script)
 *   - Run setApiKey() once, then put the placeholder back
 *   - Run createCatalogueSpreadsheet() once to build a new spreadsheet (or setSpreadsheetId() to use one you made)
 *   - Optional: run migrateCardsFromCollection() to bring over a v1 card Collection tab
 *
 * Adding a category needs no code changes: add a row to the Categories tab and a tab with
 * "Item ID" plus the columns you want. See docs/CATEGORIES.md.
 */

// ===== Settings =====
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DELAY_MS = 4500;             // pause between Gemini calls (~13 requests/min, under the 15 RPM free-tier limit)
const MAX_ITEMS_PER_RUN = 5;       // each item can take 2 calls; keeps runs well under the 6-minute limit
const REVIEW_THRESHOLD = 0.75;     // below this AI confidence, Status becomes "Needs Review"
const MAX_PHOTOS = 3;
const WORTH_A_LOOK_USD = 100;      // dashboard counts items at or above this unit value (editable on the dashboard)
const RECHECK_DAYS = 90;           // recheckPrices() refreshes AI estimates older than this
const MAX_RECHECKS_PER_RUN = 10;

const ITEMS_TAB = 'Items';
const CATEGORIES_TAB = 'Categories';
const DASHBOARD_TAB = 'Catalogue Dashboard';   // separate name so a v1 'Dashboard' tab is never overwritten
const LISTS_TAB = 'Lists';

const ITEMS_HEADERS = [
  'Item ID', 'Category', 'Name', 'Maker / Brand', 'Year / Era',
  'Photo 1', 'Photo 2', 'Photo 3',
  'Qty', 'Cost Basis ($)', 'AI Est. Value ($)', 'Manual Value ($)', 'Value Source',
  'AI Confidence', 'Status', 'Storage Location', 'Entry Method',
  'Date Added', 'Last Price Check', 'eBay Sold Search', 'AI Notes', 'Notes'
];

const CATEGORIES_HEADERS = ['Category', 'Tab Name', 'Active', 'Recognition Hints', 'Field Guide', 'Value Guidance'];

const STATUS = {
  NEW: 'New', PROCESSING: 'Processing...', IDENTIFIED: 'Identified', REVIEW: 'Needs Review',
  ERROR: 'Error', RETRY: 'Retry', SOLD: 'Sold'
};

const LISTS = {
  'Status': ['New', 'Identified', 'Needs Review', 'Retry', 'Error', 'Sold'],
  'Value Source': ['AI estimate', 'eBay sold (checked)', 'My estimate', 'PriceCharting', 'Appraisal'],
  'Entry Method': ['Photo ID', 'Manual Entry', 'PriceCharting Import', 'Migrated']
};

// How every value is estimated: what this exact item, as-is and ungraded, has recently sold for on eBay.
const PRICING_RULES = 'Price this exact item (same model, variant, year, and edition) as it appears, ungraded and without certificates, ' +
  'based on typical recent eBay SOLD listings in the US, not asking prices. If it is a common variant of a rarer one, price the common one ' +
  'unless the photo clearly shows the rare one. Do not assess grade, authenticity, or certification.';

// Starter categories. Edit these in the Categories tab after setup; this list is only used once.
const DEFAULT_CATEGORIES = [
  {
    category: 'Watch', tab: 'Watches',
    hints: 'Wristwatches and pocket watches: dial, hands, case, crown, bracelet or strap, caseback.',
    fields: ['Brand', 'Model', 'Reference #', 'Serial #', 'Movement Type', 'Caliber', 'Case Size (mm)',
      'Case Material', 'Dial Color', 'Strap / Bracelet', 'Year / Era', 'Box & Papers', 'Service History', 'Condition'],
    guide: 'Reference # is the model reference printed on the dial, caseback, or between the lugs (e.g. SKX007K, A168WA-1). ' +
      'Movement Type: Automatic, Manual, Quartz, Solar, Kinetic, or Spring Drive. Caliber is the movement number if visible or well known (e.g. 7S26, NH35). ' +
      'Read the serial # only if it is clearly visible. Leave Box & Papers and Service History blank; the owner fills those in.',
    value: 'Price this reference in the condition shown, watch only, without box and papers.'
  },
  {
    category: 'Coin', tab: 'Coins',
    hints: 'Coins, tokens, and medals, including ancient and antique coins. Often photographed obverse and reverse.',
    fields: ['Country / Issuer', 'Denomination', 'Year / Date', 'Mint Mark', 'Ruler / Era', 'Metal', 'Weight (g)',
      'Diameter (mm)', 'Catalog Ref', 'Obverse', 'Reverse', 'Grade', 'Certification', 'Condition Notes'],
    guide: 'Read dates and mint marks exactly as struck; do not guess digits that are worn away (write "worn" instead). ' +
      'For ancient coins give the ruler, mint, and approximate date range, and a catalog reference (Sear, RIC, RPC) only if you are confident. ' +
      'For modern coins use a Krause (KM) number if known. Obverse/Reverse: short description of each side. ' +
      'Leave Grade and Certification blank; the owner adds those later if wanted.',
    value: 'Price this type in roughly the condition shown. Bullion coins: note in notes that value tracks metal price. Use low confidence for worn or ancient coins.'
  },
  {
    category: 'Camera', tab: 'Cameras',
    hints: 'Film and vintage cameras, lenses, and camera accessories.',
    fields: ['Brand', 'Model', 'Serial #', 'Year / Era', 'Camera Type', 'Film Format', 'Lens Mount',
      'Lens Attached', 'Shutter Working', 'Meter Working', 'Cosmetic Condition', 'Accessories'],
    guide: 'Camera Type: SLR, Rangefinder, TLR, Point & Shoot, Medium Format, Instant, Folding, Box, etc. ' +
      'Film Format: 35mm, 120, 4x5, APS, Instant, etc. Read the serial # from the body if visible; some brands date cameras by serial. ' +
      'Lens Attached: full lens name if visible (e.g. Canon FD 50mm f/1.8). Leave Shutter Working and Meter Working blank; the owner tests those.',
    value: 'Price this body (with the attached lens if visible) as untested, which is how most eBay sales are listed.'
  },
  {
    category: 'Trading Card', tab: 'Cards',
    hints: 'Sports, Pokemon, Magic: The Gathering, Yu-Gi-Oh!, One Piece, Lorcana, Star Wars, and other trading cards, raw or in a grading slab.',
    fields: ['Genre', 'Set Name', 'Release Date', 'Card #', 'Variant', 'Card Description', 'Language',
      'Condition', 'Grading Company', 'Grade Score', 'Cert #', 'Ungraded ($)', 'Graded ($)', 'PriceCharting ID'],
    guide: 'Genre: Pokemon, Baseball, Basketball, Football, Hockey, Soccer, F1, Star Wars, Magic: The Gathering, Yu-Gi-Oh!, One Piece, Lorcana, Non-Sport, or Other. ' +
      'Set Name without the franchise prefix (e.g. Surging Sparks, 2026 Topps Chrome F1). Card # without the # symbol. ' +
      'Variant: Base, Holo, Reverse Holo, Refractor, Checker Flag, 1st Edition, etc. ' +
      'Leave Condition, Grading Company, Grade Score, Cert #, Graded ($) and PriceCharting ID blank; the owner adds those later if wanted.',
    value: 'Ungraded ($) is a number in USD for this exact card and variant, raw. The estimated value equals Ungraded ($).'
  },
  {
    category: 'Memorabilia', tab: 'Memorabilia',
    hints: 'Sports, music, film, and pop-culture memorabilia: jerseys, balls, bats, helmets, programs, ticket stubs, pennants, posters, figures, pins, signed items, and promotional pieces.',
    fields: ['Type', 'Subject', 'Team / Franchise', 'Person / Player', 'Event / Year', 'Maker / Brand', 'Signed', 'Size',
      'Markings', 'Authentication'],
    guide: 'Type: what it is (e.g. game program, replica jersey, signed baseball, ticket stub). Subject: sport, band, film, or brand. ' +
      'Event / Year: the game, season, tour, or year it is from, only if printed on it. Signed: "Yes" only if a signature is visible, otherwise blank; never judge if it is genuine. ' +
      'Markings: printed text, tags, or labels you can read. Leave Authentication blank; the owner adds that later if wanted.',
    value: 'Price it as an unauthenticated item. If it looks signed, price the unsigned version and mention the signature in notes.'
  },
  {
    category: 'Other', tab: 'Other',
    hints: 'Anything that does not fit another category: memorabilia, toys, vinyl, art, antiques, etc.',
    fields: ['Type', 'Maker', 'Model / Title', 'Year / Era', 'Materials', 'Markings', 'Condition', 'Description'],
    guide: 'Type: what kind of object this is (e.g. signed baseball, vinyl record, die-cast car). Markings: any maker marks, signatures, serials, or labels you can read.',
    value: 'Estimate a typical resale value if the item is identifiable; otherwise use 0 and low confidence.'
  }
];

// ===== One-time setup =====

// Run ONCE with your real key, then put the placeholder back and Save. Never commit or share your real key.
function setApiKey() {
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', 'PASTE_YOUR_API_KEY_HERE');
  Logger.log('API key saved.');
}

// Use this if you already made a spreadsheet yourself. Paste its ID (between /d/ and /edit in the URL) and run once.
function setSpreadsheetId() {
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', 'YOUR_SPREADSHEET_ID');
  Logger.log('Spreadsheet ID saved.');
}

// Creates a new, fully set-up spreadsheet in your Drive and remembers its ID. Run once.
function createCatalogueSpreadsheet() {
  const ss = SpreadsheetApp.create('Collection Catalogue');
  buildCatalogue_(ss);
  PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID', ss.getId());
  Logger.log('Created: ' + ss.getUrl());
  Logger.log('Spreadsheet ID saved to Script Properties. Next: open it and create the AppSheet app (docs/APPSHEET.md).');
}

// Adds any missing tabs, headers, and the dashboard to the spreadsheet set with setSpreadsheetId(). Safe to re-run.
function setUpExistingSpreadsheet() {
  buildCatalogue_(getSpreadsheet_());
  Logger.log('Set-up complete.');
}

function buildCatalogue_(ss) {
  const items = ensureSheet_(ss, ITEMS_TAB, ITEMS_HEADERS);
  ensureSheet_(ss, CATEGORIES_TAB, CATEGORIES_HEADERS);
  ensureSheet_(ss, LISTS_TAB, Object.keys(LISTS));

  // Categories rows and their tabs
  const catSheet = ss.getSheetByName(CATEGORIES_TAB);
  const existing = readTable_(catSheet).rows.map(r => String(r['Category']).trim());
  DEFAULT_CATEGORIES.forEach(c => {
    if (existing.indexOf(c.category) === -1) {
      catSheet.appendRow([c.category, c.tab, true, c.hints, c.guide, c.value]);
    }
    ensureSheet_(ss, c.tab, ['Item ID'].concat(c.fields));
  });

  // Lists tab (used by dropdowns here and by AppSheet Enum values if you like)
  const listsSheet = ss.getSheetByName(LISTS_TAB);
  const keys = Object.keys(LISTS);
  keys.forEach((k, i) => {
    const vals = LISTS[k].map(v => [v]);
    listsSheet.getRange(2, i + 1, vals.length, 1).setValues(vals);
  });

  // Dropdowns and formats on Items
  const h = headerIndex_(ITEMS_HEADERS);
  const catNames = DEFAULT_CATEGORIES.map(c => c.category);
  setDropdown_(items, h['Category'], catNames);
  setDropdown_(items, h['Status'], LISTS['Status']);
  setDropdown_(items, h['Value Source'], LISTS['Value Source']);
  setDropdown_(items, h['Entry Method'], LISTS['Entry Method']);
  ['Cost Basis ($)', 'AI Est. Value ($)', 'Manual Value ($)'].forEach(name => {
    items.getRange(2, h[name] + 1, items.getMaxRows() - 1, 1).setNumberFormat('$#,##0.00');
  });
  items.getRange(2, h['AI Confidence'] + 1, items.getMaxRows() - 1, 1).setNumberFormat('0%');
  ['Date Added', 'Last Price Check'].forEach(name => {
    items.getRange(2, h[name] + 1, items.getMaxRows() - 1, 1).setNumberFormat('yyyy-mm-dd');
  });

  buildDashboard_(ss);

  // Tidy up the default blank sheet if it is still there
  const sheet1 = ss.getSheetByName('Sheet1');
  if (sheet1 && ss.getSheets().length > 1 && sheet1.getLastRow() === 0) ss.deleteSheet(sheet1);
}

function ensureSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  const lastCol = sheet.getLastColumn();
  const current = lastCol > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
  if (current.filter(String).length === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    // Append any missing headers without disturbing existing columns
    const missing = headers.filter(x => current.indexOf(x) === -1);
    if (missing.length) sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  }
  const width = sheet.getLastColumn();
  sheet.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#1f3a5f').setFontColor('#ffffff');
  sheet.setFrozenRows(1);
  return sheet;
}

function setDropdown_(sheet, colIndex, values) {
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(values, true).setAllowInvalid(true).build();
  sheet.getRange(2, colIndex + 1, sheet.getMaxRows() - 1, 1).setDataValidation(rule);
}

function colLetter_(index0) {
  let n = index0 + 1, s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function buildDashboard_(ss) {
  let d = ss.getSheetByName(DASHBOARD_TAB);
  if (!d) d = ss.insertSheet(DASHBOARD_TAB, 0);
  d.clear();
  const h = headerIndex_(ITEMS_HEADERS);
  const col = name => 'Items!' + colLetter_(h[name]) + '2:' + colLetter_(h[name]);
  const ID = col('Item ID'), CAT = col('Category'), QTY = col('Qty'), COST = col('Cost Basis ($)');
  const AI = col('AI Est. Value ($)'), MAN = col('Manual Value ($)'), SRC = col('Value Source');
  const STAT = col('Status'), NAME = col('Name'), EBAY = col('eBay Sold Search');
  // Unit value = manual value if entered, else AI estimate. Blank qty counts as 1.
  const UNIT = `IF(${MAN}<>"",${MAN},${AI}+0)`;
  const Q = `IF(${QTY}="",1,${QTY})`;
  const LINE = `IF(${ID}="",0,(${Q})*(${UNIT}))`;

  d.getRange('A1').setValue('Collection Catalogue').setFontSize(18).setFontWeight('bold');
  d.getRange('A2').setValue('Value uses Manual Value when entered, otherwise the AI estimate. Edit categories in the Categories tab.')
    .setFontColor('#666666');

  const kpiLabels = [['Total Value', 'Total Cost Basis', 'Gain / Loss', 'Items', 'Needs Review', 'Worth a Look']];
  const kpiFormulas = [[
    `=SUMPRODUCT(ARRAYFORMULA(${LINE}))`,
    `=SUM(${COST})`,
    '=A5-B5',
    `=COUNTA(${ID})`,
    `=COUNTIF(${STAT},"${STATUS.REVIEW}")`,
    `=SUMPRODUCT(ARRAYFORMULA((${ID}<>"")*((${UNIT})>=$H$5)))`
  ]];
  d.getRange('A4:F4').setValues(kpiLabels).setFontWeight('bold').setBackground('#e8eef6');
  d.getRange('A5:F5').setFormulas(kpiFormulas).setFontSize(14).setFontWeight('bold');
  d.getRange('A5:C5').setNumberFormat('$#,##0.00');
  d.getRange('H4:H5').setValues([['Worth a look at ($)'], [WORTH_A_LOOK_USD]]);
  d.getRange('H4').setFontWeight('bold').setBackground('#e8eef6');
  d.getRange('H5').setNumberFormat('$#,##0').setBackground('#fff4d6');
  d.getRange('F6').setValue('items at or above the amount in H5 (change it)').setFontColor('#666666');

  // By category
  d.getRange('A7').setValue('By category').setFontWeight('bold').setFontSize(12);
  d.getRange('A8:F8').setValues([['Category', 'Items', 'Total Qty', 'Value', 'Cost Basis', 'Gain / Loss']])
    .setFontWeight('bold').setBackground('#e8eef6');
  d.getRange('A9').setFormula(`=IFERROR(SORT(UNIQUE(FILTER(${CAT},${CAT}<>""))),"")`);
  const rows = 20;
  const f = [];
  for (let r = 9; r < 9 + rows; r++) {
    f.push([
      `=IF($A${r}="","",COUNTIF(${CAT},$A${r}))`,
      `=IF($A${r}="","",SUMPRODUCT(ARRAYFORMULA((${CAT}=$A${r})*IF(${ID}="",0,${Q}))))`,
      `=IF($A${r}="","",SUMPRODUCT(ARRAYFORMULA((${CAT}=$A${r})*${LINE})))`,
      `=IF($A${r}="","",SUMIF(${CAT},$A${r},${COST}))`,
      `=IF($A${r}="","",D${r}-E${r})`
    ]);
  }
  d.getRange(9, 2, rows, 5).setFormulas(f);
  d.getRange(9, 4, rows, 3).setNumberFormat('$#,##0.00');

  // Top 10 most valuable
  const top = 9 + rows + 1;
  d.getRange(top, 1).setValue('Top 10 by value').setFontWeight('bold').setFontSize(12);
  d.getRange(top + 1, 1, 1, 4).setValues([['Name', 'Category', 'Value', 'eBay sold']]).setFontWeight('bold').setBackground('#e8eef6');
  d.getRange(top + 2, 1).setFormula(`=IFERROR(SORTN(FILTER({${NAME},${CAT},ARRAYFORMULA(${LINE}),${EBAY}},${ID}<>""),10,0,3,FALSE),"")`);
  d.getRange(top + 2, 3, 10, 1).setNumberFormat('$#,##0.00');
  d.setColumnWidth(1, 220);
}

// ===== Main: called by the AppSheet Automation Bot (or run manually) =====

function identifyNewItems() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { Logger.log('Another run is already in progress. Exiting.'); return; }

  try {
    const apiKey = getApiKey_();
    const ss = getSpreadsheet_();
    const itemsSheet = ss.getSheetByName(ITEMS_TAB);
    const items = readTable_(itemsSheet);
    const categories = loadCategories_(ss);
    if (!categories.length) throw new Error('No active categories. Check the Categories tab.');

    let processed = 0;
    for (const row of items.rows) {
      if (processed >= MAX_ITEMS_PER_RUN) { Logger.log(`Batch limit reached (${MAX_ITEMS_PER_RUN}). The rest will run next time.`); break; }
      if (!needsIdentification_(row)) continue;

      const rowNum = row._rowNum;
      const photos = ['Photo 1', 'Photo 2', 'Photo 3'].map(k => String(row[k] || '').trim()).filter(String).slice(0, MAX_PHOTOS);
      const files = photos.map(findDriveImage_).filter(f => f);
      if (!files.length) { Logger.log(`Row ${rowNum}: photo not found in Drive yet (${photos[0]}).`); continue; }

      const originalStatus = row['Status'];
      setCell_(itemsSheet, items.h, rowNum, 'Status', STATUS.PROCESSING);
      SpreadsheetApp.flush();

      const images = files.map(fileToPart_);
      const result = identifyItem_(row, images, categories, apiKey);

      if (result.rateLimited) {
        setCell_(itemsSheet, items.h, rowNum, 'Status', originalStatus || STATUS.NEW);
        Logger.log(`Row ${rowNum}: hit the rate limit. Stopping; will retry next run.`);
        break;
      }
      if (result.error) {
        setCell_(itemsSheet, items.h, rowNum, 'Status', STATUS.ERROR);
        setCell_(itemsSheet, items.h, rowNum, 'AI Notes', String(result.error).slice(0, 500));
        Logger.log(`Row ${rowNum}: ${result.error}`);
        processed++;
        continue;
      }

      writeResult_(ss, itemsSheet, items.h, row, result);
      processed++;
      Logger.log(`Row ${rowNum}: ${result.category.category} - ${result.data.name} (confidence ${result.confidence})`);
    }
  } finally {
    lock.releaseLock();
  }
}

// Kept so a v1 AppSheet bot that calls the old function name keeps working
function identifyNewCardPhotos() { identifyNewItems(); }

function needsIdentification_(row) {
  const photo = String(row['Photo 1'] || '').trim();
  const status = String(row['Status'] || '').trim();
  const name = String(row['Name'] || '').trim();
  if (!photo) return false;
  if (status === STATUS.RETRY) return true;
  if (status !== '' && status !== STATUS.NEW) return false;
  return name === '' || name === '?' || name.toLowerCase() === 'pending';
}

function identifyItem_(row, images, categories, apiKey) {
  // Step 1: classify, unless the user already picked a valid category
  let category = findCategory_(categories, row['Category']);
  let classifyConfidence = 1;
  if (!category) {
    const c = callGemini_(buildClassifyPrompt_(categories), images, apiKey);
    if (c.rateLimited) return { rateLimited: true };
    if (!c.data) return { error: 'Classification failed: ' + (c.error || 'no response') };
    category = findCategory_(categories, c.data.category) || findCategory_(categories, 'Other') || categories[0];
    classifyConfidence = toConfidence_(c.data.confidence);
    Utilities.sleep(DELAY_MS);
  }

  // Step 2: extract details with that category's prompt and fields
  const e = callGemini_(buildExtractPrompt_(category), images, apiKey);
  if (e.rateLimited) return { rateLimited: true };
  if (!e.data) return { error: 'Detail extraction failed: ' + (e.error || 'no response') };
  Utilities.sleep(DELAY_MS);

  const confidence = Math.min(classifyConfidence, toConfidence_(e.data.confidence));
  return { category: category, data: e.data, confidence: confidence };
}

function writeResult_(ss, itemsSheet, h, row, result) {
  const rowNum = row._rowNum;
  const d = result.data;
  const setIfBlank = (key, value) => {
    if (value === undefined || value === null || value === '') return;
    const current = String(row[key] || '').trim();
    // Name is always replaced unless it was typed by you (blank, "?" and "pending" are placeholders)
    const placeholder = current === '' || current === '?' || current.toLowerCase() === 'pending';
    if (placeholder || (key === 'Name' && String(row['Status']).trim() === STATUS.RETRY)) setCell_(itemsSheet, h, rowNum, key, value);
  };

  // Item ID: AppSheet normally sets this; create one if a row was added in Sheets directly
  let itemId = String(row['Item ID'] || '').trim();
  if (!itemId) {
    itemId = 'ITEM-' + Utilities.getUuid().slice(0, 8).toUpperCase();
    setCell_(itemsSheet, h, rowNum, 'Item ID', itemId);
  }

  setCell_(itemsSheet, h, rowNum, 'Category', result.category.category);
  setIfBlank('Name', d.name || 'Unidentified item');
  setIfBlank('Maker / Brand', d.maker);
  setIfBlank('Year / Era', d.year);
  if (String(row['Qty'] || '').trim() === '') setCell_(itemsSheet, h, rowNum, 'Qty', 1);

  const value = toNumber_(d.estimated_value_usd);
  if (value !== null) {
    setCell_(itemsSheet, h, rowNum, 'AI Est. Value ($)', value);
    setCell_(itemsSheet, h, rowNum, 'Last Price Check', new Date());
    if (String(row['Value Source'] || '').trim() === '') setCell_(itemsSheet, h, rowNum, 'Value Source', 'AI estimate');
  }

  const query = String(d.ebay_search || d.name || '').trim();
  if (query && String(row['eBay Sold Search'] || '').trim() === '') setCell_(itemsSheet, h, rowNum, 'eBay Sold Search', ebaySoldUrl_(query));
  setCell_(itemsSheet, h, rowNum, 'AI Confidence', result.confidence);
  setCell_(itemsSheet, h, rowNum, 'AI Notes', String(d.notes || '').slice(0, 500));
  if (String(row['Entry Method'] || '').trim() === '') setCell_(itemsSheet, h, rowNum, 'Entry Method', 'Photo ID');
  if (String(row['Date Added'] || '').trim() === '') setCell_(itemsSheet, h, rowNum, 'Date Added', new Date());
  setCell_(itemsSheet, h, rowNum, 'Status', result.confidence < REVIEW_THRESHOLD ? STATUS.REVIEW : STATUS.IDENTIFIED);

  // Category details tab: update the row for this Item ID, or add one
  upsertDetails_(ss, result.category, itemId, d.details || {});
  SpreadsheetApp.flush();
}

function upsertDetails_(ss, category, itemId, details) {
  const sheet = ss.getSheetByName(category.tab);
  if (!sheet) { Logger.log(`Tab "${category.tab}" not found for category ${category.category}.`); return; }
  const table = readTable_(sheet);
  let target = table.rows.find(r => String(r['Item ID']).trim() === itemId);
  if (!target) {
    const blank = table.headers.map(() => '');
    blank[table.h['Item ID']] = itemId;
    sheet.appendRow(blank);
    target = { _rowNum: sheet.getLastRow() };
    table.headers.forEach(x => target[x] = '');
  }
  table.headers.forEach(field => {
    if (field === 'Item ID' || !(field in details)) return;
    let v = details[field];
    if (v === null || v === undefined || v === '') return;
    if (String(target[field] || '').trim() !== '') return; // never overwrite what you typed
    if (/\(\$\)\s*$/.test(field)) { const n = toNumber_(v); if (n === null) return; v = n; }
    sheet.getRange(target._rowNum, table.h[field] + 1).setValue(v);
  });
}

// ===== Prompts =====

function buildClassifyPrompt_(categories) {
  const list = categories.map(c => `- ${c.category}: ${c.hints}`).join('\n');
  return `You are cataloguing a personal collection. Look at the photo(s) of ONE item and decide which category it belongs to.

Categories:
${list}

Return ONLY a JSON object:
{"category": "exact category name from the list", "confidence": number from 0 to 1, "reason": "a few words"}`;
}

function buildExtractPrompt_(category) {
  const fieldList = category.fields.map(f => `    "${f}": ""`).join(',\n');
  return `You are cataloguing a personal collection. The photo(s) show ONE item in the category "${category.category}". Several photos may show different sides of the same item.

Field guide:
${category.guide || '(none)'}

Pricing:
${PRICING_RULES}
${category.value || ''}

Rules:
- Only state what you can see or are confident about. Leave a field as an empty string rather than guessing.
- "confidence" is your overall confidence (0 to 1) that the identification is correct. Be honest: worn, blurry, rare, or ambiguous items should be below 0.7.
- "estimated_value_usd" is a number in USD per unit, or 0 if unknown.
- "ebay_search" is the eBay search you would type to find sold listings of this exact item: specific (maker, model or reference, year, variant), no condition words, under 80 characters.
- Use "notes" for anything the owner should check (e.g. "date partly worn", "could also be the 1978 variant").

Return ONLY a JSON object with exactly these keys:
{
  "name": "short descriptive name, e.g. 'Seiko SKX007 Diver' or '1921 Morgan Silver Dollar'",
  "maker": "brand, manufacturer, mint, or issuer",
  "year": "year or era, e.g. 1978, 1970s, c. 320 AD",
  "estimated_value_usd": <number>,
  "confidence": <number from 0 to 1>,
  "notes": "",
  "ebay_search": "",
  "details": {
${fieldList}
  }
}`;
}

// ===== Gemini =====

function callGemini_(prompt, imageParts, apiKey) {
  const payload = {
    contents: [{ parts: [{ text: prompt }].concat(imageParts) }],
    // Live Google Search grounding. Leave commented out on the free tier (causes 429 errors).
    // Requires a pay-as-you-go billing account in Google AI Studio.
    // tools: [{ google_search: {} }],
    generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
  };
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-goog-api-key': apiKey },   // key in a header keeps it out of URLs and logs
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const code = response.getResponseCode();
  if (code === 429) { Logger.log('Gemini 429: ' + response.getContentText()); return { rateLimited: true }; }
  if (code !== 200) return { error: `Gemini API error ${code}: ${response.getContentText().slice(0, 300)}` };

  try {
    const json = JSON.parse(response.getContentText());
    let text = (json.candidates && json.candidates[0] && json.candidates[0].content &&
      json.candidates[0].content.parts && json.candidates[0].content.parts[0] &&
      json.candidates[0].content.parts[0].text) || '';
    text = text.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
    return text ? { data: JSON.parse(text) } : { error: 'Empty response' };
  } catch (err) {
    return { error: 'Could not read the AI response: ' + err.message };
  }
}

function fileToPart_(file) {
  const blob = file.getBlob();
  return { inline_data: { mime_type: blob.getContentType() || 'image/jpeg', data: Utilities.base64Encode(blob.getBytes()) } };
}

// ===== Optional: refresh old AI price estimates (text-only, no photos) =====
// Run manually, or add a weekly time-driven trigger. Skips items with a Manual Value or a non-AI value source.
function recheckPrices() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { Logger.log('Another run is already in progress. Exiting.'); return; }
  try {
    const apiKey = getApiKey_();
    const ss = getSpreadsheet_();
    const sheet = ss.getSheetByName(ITEMS_TAB);
    const items = readTable_(sheet);
    const categories = loadCategories_(ss);
    const cutoff = new Date(Date.now() - RECHECK_DAYS * 24 * 3600 * 1000);
    let done = 0;

    for (const row of items.rows) {
      if (done >= MAX_RECHECKS_PER_RUN) break;
      const src = String(row['Value Source'] || '').trim();
      if (!String(row['Name'] || '').trim() || String(row['Manual Value ($)'] || '').trim() !== '') continue;
      if (src && src !== 'AI estimate') continue;
      if ([STATUS.SOLD, STATUS.PROCESSING, STATUS.ERROR].indexOf(String(row['Status'])) !== -1) continue;
      const last = row['Last Price Check'] instanceof Date ? row['Last Price Check'] : null;
      if (last && last > cutoff) continue;

      const category = findCategory_(categories, row['Category']);
      const details = category ? readDetails_(ss, category, String(row['Item ID'])) : {};
      const prompt = `Estimate the current typical resale value in USD of this collectible.
Category: ${row['Category']}
Name: ${row['Name']}
Maker: ${row['Maker / Brand']}
Year / Era: ${row['Year / Era']}
Details: ${JSON.stringify(details)}
${PRICING_RULES}
${category && category.value ? category.value : ''}
Return ONLY JSON: {"estimated_value_usd": number, "confidence": number from 0 to 1, "notes": "a few words"}`;

      const r = callGemini_(prompt, [], apiKey);
      if (r.rateLimited) { Logger.log('Rate limited; stopping.'); break; }
      if (r.data) {
        const v = toNumber_(r.data.estimated_value_usd);
        if (v !== null) setCell_(sheet, items.h, row._rowNum, 'AI Est. Value ($)', v);
        setCell_(sheet, items.h, row._rowNum, 'Last Price Check', new Date());
        if (!src) setCell_(sheet, items.h, row._rowNum, 'Value Source', 'AI estimate');
        Logger.log(`Row ${row._rowNum}: ${row['Name']} -> $${v}`);
      }
      done++;
      Utilities.sleep(DELAY_MS);
    }
  } finally {
    lock.releaseLock();
  }
}

// ===== Optional: migrate a v1 card "Collection" tab =====
// Copies each card into Items + Cards. Your old Collection tab is left untouched. Safe to re-run: skips IDs already in Items.
function migrateCardsFromCollection() {
  const ss = getSpreadsheet_();
  const old = ss.getSheetByName('Collection');
  if (!old) throw new Error('No "Collection" tab found in this spreadsheet.');
  buildCatalogue_(ss);
  const src = readTable_(old);
  const itemsSheet = ss.getSheetByName(ITEMS_TAB);
  const items = readTable_(itemsSheet);
  const cardsSheet = ss.getSheetByName('Cards');
  const cards = readTable_(cardsSheet);
  const have = {};
  items.rows.forEach(r => have[String(r['Item ID']).trim()] = true);

  const itemRows = [], cardRows = [];
  src.rows.forEach((r, i) => {
    const id = String(r['Card ID'] || '').trim() || ('CARD-M' + (i + 1));
    if (have[id] || !String(r['Card Name'] || '').trim()) return;
    // Keep v1's value logic so totals match: graded price for graded cards, otherwise ungraded
    const graded = String(r['Grading Company'] || '').trim();
    const isGraded = graded && graded !== 'Ungraded';
    const unit = num_(isGraded ? r['Graded ($)'] : r['Ungraded ($)']);
    const q = [r['Set Name'], r['Card Name'], r['Card #'] ? '#' + r['Card #'] : '', r['Variant'] && r['Variant'] !== 'Base' ? r['Variant'] : '']
      .map(x => String(x || '').trim()).filter(String).join(' ');
    const entry = String(r['Entry Method'] || '');
    const item = {
      'Item ID': id, 'Category': 'Trading Card', 'Name': r['Card Name'], 'Maker / Brand': r['Set Name'],
      'Year / Era': r['Release Date'], 'Photo 1': r['Photo (Front)'], 'Photo 2': r['Photo (Back)'],
      'Qty': r['Qty'] || 1, 'Cost Basis ($)': r['Cost Basis ($)'], 'AI Est. Value ($)': unit,
      'Value Source': entry === 'PriceCharting Import' ? 'PriceCharting' : 'AI estimate',
      'Status': STATUS.IDENTIFIED, 'Storage Location': r['Storage Location'], 'Entry Method': 'Migrated',
      'eBay Sold Search': q ? ebaySoldUrl_(q) : '',
      'Date Added': new Date(), 'Last Price Check': r['Last Price Check'], 'Notes': r['Notes']
    };
    itemRows.push(items.headers.map(x => item[x] === undefined ? '' : item[x]));
    const card = {
      'Item ID': id, 'Genre': r['Genre'], 'Set Name': r['Set Name'], 'Release Date': r['Release Date'],
      'Card #': r['Card #'], 'Variant': r['Variant'], 'Card Description': r['Card Description (Subject)'],
      'Language': r['Language'], 'Condition': r['Condition'], 'Grading Company': r['Grading Company'],
      'Grade Score': r['Grade Score'], 'Cert #': r['Cert #'], 'Ungraded ($)': r['Ungraded ($)'],
      'Graded ($)': r['Graded ($)'], 'PriceCharting ID': r['PriceCharting ID']
    };
    cardRows.push(cards.headers.map(x => card[x] === undefined ? '' : card[x]));
  });

  if (itemRows.length) itemsSheet.getRange(itemsSheet.getLastRow() + 1, 1, itemRows.length, items.headers.length).setValues(itemRows);
  if (cardRows.length) cardsSheet.getRange(cardsSheet.getLastRow() + 1, 1, cardRows.length, cards.headers.length).setValues(cardRows);
  Logger.log(`Migrated ${itemRows.length} cards into Items and Cards.`);
}

// ===== Helpers =====

function getApiKey_() {
  const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key || key === 'PASTE_YOUR_API_KEY_HERE') throw new Error('Missing GEMINI_API_KEY. Run setApiKey() first.');
  return key;
}

function getSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id || id === 'YOUR_SPREADSHEET_ID') throw new Error('No spreadsheet set. Run createCatalogueSpreadsheet() or setSpreadsheetId() first.');
  return SpreadsheetApp.openById(id);
}

function readTable_(sheet) {
  const values = sheet.getDataRange().getValues();
  const headers = (values[0] || []).map(x => String(x).trim());
  const h = headerIndex_(headers);
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = { _rowNum: i + 1 };
    headers.forEach((x, j) => { if (x) obj[x] = values[i][j]; });
    rows.push(obj);
  }
  return { headers: headers, h: h, rows: rows };
}

function headerIndex_(headers) {
  const h = {};
  headers.forEach((x, i) => { if (x && !(x in h)) h[x] = i; });
  return h;
}

function setCell_(sheet, h, rowNum, header, value) {
  if (!(header in h)) return;
  sheet.getRange(rowNum, h[header] + 1).setValue(value);
}

function loadCategories_(ss) {
  const sheet = ss.getSheetByName(CATEGORIES_TAB);
  if (!sheet) throw new Error('No Categories tab. Run setUpExistingSpreadsheet().');
  return readTable_(sheet).rows
    .filter(r => String(r['Category']).trim() && r['Active'] !== false && String(r['Active']).toUpperCase() !== 'FALSE')
    .map(r => {
      const tab = String(r['Tab Name'] || r['Category']).trim();
      const s = ss.getSheetByName(tab);
      const fields = s ? readTable_(s).headers.filter(x => x && x !== 'Item ID') : [];
      return {
        category: String(r['Category']).trim(), tab: tab, fields: fields,
        hints: String(r['Recognition Hints'] || ''), guide: String(r['Field Guide'] || ''), value: String(r['Value Guidance'] || '')
      };
    });
}

function findCategory_(categories, name) {
  const n = String(name || '').trim().toLowerCase();
  if (!n) return null;
  return categories.find(c => c.category.toLowerCase() === n || c.tab.toLowerCase() === n) || null;
}

function readDetails_(ss, category, itemId) {
  const s = ss.getSheetByName(category.tab);
  if (!s) return {};
  const row = readTable_(s).rows.find(r => String(r['Item ID']).trim() === itemId);
  if (!row) return {};
  const out = {};
  Object.keys(row).forEach(k => { if (k !== '_rowNum' && k !== 'Item ID' && row[k] !== '') out[k] = row[k]; });
  return out;
}

// Finds the image AppSheet saved (e.g. "Items_Images/ITEM-1A2B.Photo 1.083512.jpg"). Uses the newest if names repeat.
function findDriveImage_(photoPath) {
  const fileName = String(photoPath).split('/').pop();
  if (!fileName) return null;
  const files = DriveApp.getFilesByName(fileName);
  let newest = null;
  while (files.hasNext()) {
    const f = files.next();
    if (!newest || f.getLastUpdated() > newest.getLastUpdated()) newest = f;
  }
  return newest;
}

// A link to eBay's completed + sold listings for this search: one tap to check real prices
function ebaySoldUrl_(query) {
  return 'https://www.ebay.com/sch/i.html?_nkw=' + encodeURIComponent(query) + '&LH_Sold=1&LH_Complete=1';
}

function toNumber_(v) {
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const n = parseFloat(String(v || '').replace(/[^0-9.\-]/g, ''));
  return isFinite(n) ? n : null;
}

function num_(v) { const n = toNumber_(v); return n === null ? '' : n; }

function toConfidence_(v) {
  let n = toNumber_(v);
  if (n === null) return 0.5;
  if (n > 1) n = n / 100; // tolerate 0-100 answers
  return Math.max(0, Math.min(1, n));
}
