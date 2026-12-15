/**
 * Trading Card Photo Auto-ID via Gemini API
 * Scans the "Collection" tab for rows with a Photo (Front) and a blank (or "?") Card Name,
 * locates the AppSheet image in Google Drive, and populates card details & prices automatically.
 *
 * Setup: create this as a STANDALONE project at script.google.com (not Extensions > Apps Script),
 * replace YOUR_SPREADSHEET_ID below, then run setApiKey() once. See docs/v1/SETUP-cards-v1.md.
 */

const SHEET_NAME = 'Collection';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const DELAY_MS = 4500;         // 4.5s pause (~13 RPM max, safely under 15 RPM free-tier limit)
const MAX_CARDS_PER_RUN = 10;  // Prevents hitting Apps Script's 6-minute execution limit

// 1. Run ONCE with your real key to save it to Script Properties, then put the placeholder back and Save.
//    Never commit or share your real key.
function setApiKey() {
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', 'PASTE_YOUR_API_KEY_HERE');
  Logger.log('API key saved.');
}

// 2. Main function, called by the AppSheet Automation Bot when a new card photo is added.
//    (You can also run it manually, or attach a time-driven trigger if you prefer polling.)
function identifyNewCardPhotos() {
  // Prevent overlapping executions
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    Logger.log('Another run is already in progress. Exiting.');
    return;
  }

  try {
    const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    if (!apiKey) throw new Error('Missing GEMINI_API_KEY. Run setApiKey() first.');

    // Your Spreadsheet ID: the long string between /d/ and /edit in the sheet's URL
    const ss = SpreadsheetApp.openById('YOUR_SPREADSHEET_ID');
    const sheet = ss.getSheetByName(SHEET_NAME);
    const data = sheet.getDataRange().getValues();

    // Column indices (0-based) matching your Collection tab
    const COL = {
      GENRE: 1,             // B
      SET_NAME: 2,          // C
      RELEASE_DATE: 3,      // D
      CARD_NUM: 4,          // E
      CARD_NAME: 5,         // F
      VARIANT: 6,           // G
      DESCRIPTION: 7,       // H
      LANGUAGE: 8,          // I
      CONDITION: 9,         // J
      GRADING_CO: 10,       // K
      GRADE_SCORE: 11,      // L
      CERT_NUM: 12,         // M
      UNGRADED_PRICE: 15,   // P
      GRADED_PRICE: 16,     // Q
      PHOTO_FRONT: 20,      // U
      ENTRY_METHOD: 22,     // W
      LAST_PRICE_CHECK: 25  // Z
    };

    let processedCount = 0;

    for (let i = 1; i < data.length; i++) {
      if (processedCount >= MAX_CARDS_PER_RUN) {
        Logger.log(`Reached batch limit (${MAX_CARDS_PER_RUN}). Remaining cards will process on the next run.`);
        break;
      }

      const row = data[i];
      const photoPath = String(row[COL.PHOTO_FRONT] || '').trim();
      const cardName = String(row[COL.CARD_NAME] || '').trim();

      // Process only rows that have a front photo and need identification
      if (!photoPath || (cardName !== '' && cardName !== '?' && cardName.toLowerCase() !== 'pending')) {
        continue;
      }

      const rowNum = i + 1;
      const file = findDriveImage(photoPath);
      if (!file) {
        Logger.log(`Row ${rowNum}: Image not found in Drive yet (${photoPath})`);
        continue;
      }

      // Mark row as Processing so nothing else touches it
      const cardNameCell = sheet.getRange(rowNum, COL.CARD_NAME + 1);
      cardNameCell.setValue('Processing...');
      SpreadsheetApp.flush();

      const apiResponse = callGeminiVision(file, apiKey);

      if (apiResponse.rateLimited) {
        // Revert status so the next run retries cleanly, then stop this batch
        cardNameCell.setValue(cardName);
        SpreadsheetApp.flush();
        Logger.log(`Row ${rowNum}: Hit 429 rate limit. Stopping batch; will retry next run.`);
        break;
      }

      const result = apiResponse.data;
      if (!result) {
        // Revert status if parsing or API call failed
        cardNameCell.setValue(cardName);
        SpreadsheetApp.flush();
        continue;
      }

      if (result.genre) sheet.getRange(rowNum, COL.GENRE + 1).setValue(result.genre);
      if (result.set_name) sheet.getRange(rowNum, COL.SET_NAME + 1).setValue(result.set_name);
      if (result.release_date) sheet.getRange(rowNum, COL.RELEASE_DATE + 1).setValue(result.release_date);
      if (result.card_number) sheet.getRange(rowNum, COL.CARD_NUM + 1).setValue(result.card_number);
      cardNameCell.setValue(result.card_name || 'Unidentified Card');
      if (result.variant) sheet.getRange(rowNum, COL.VARIANT + 1).setValue(result.variant);
      if (result.card_description) sheet.getRange(rowNum, COL.DESCRIPTION + 1).setValue(result.card_description);
      if (result.language) sheet.getRange(rowNum, COL.LANGUAGE + 1).setValue(result.language);

      if (result.is_graded && result.grading_company) {
        sheet.getRange(rowNum, COL.CONDITION + 1).setValue('Graded');
        sheet.getRange(rowNum, COL.GRADING_CO + 1).setValue(result.grading_company);
        if (result.grade_score) sheet.getRange(rowNum, COL.GRADE_SCORE + 1).setValue(result.grade_score);
        if (result.cert_number) sheet.getRange(rowNum, COL.CERT_NUM + 1).setValue(result.cert_number);
      }

      sheet.getRange(rowNum, COL.ENTRY_METHOD + 1).setValue('Android Photo ID');

      if (typeof result.ungraded_price === 'number') {
        sheet.getRange(rowNum, COL.UNGRADED_PRICE + 1).setValue(result.ungraded_price);
      }
      if (typeof result.graded_price === 'number') {
        sheet.getRange(rowNum, COL.GRADED_PRICE + 1).setValue(result.graded_price);
      }
      sheet.getRange(rowNum, COL.LAST_PRICE_CHECK + 1).setValue(new Date());

      SpreadsheetApp.flush();
      processedCount++;
      Logger.log(`Row ${rowNum}: Identified as ${result.card_name} (#${result.card_number})`);

      // Pause between API calls to stay safely below 15 RPM
      Utilities.sleep(DELAY_MS);
    }
  } finally {
    lock.releaseLock();
  }
}

// Finds the image file saved by AppSheet (e.g., "Collection_Images/CARD-123.Photo (Front).jpg")
function findDriveImage(photoPath) {
  const fileName = photoPath.split('/').pop();
  const files = DriveApp.getFilesByName(fileName);
  return files.hasNext() ? files.next() : null;
}

// Calls Gemini Vision API and returns { data, rateLimited }
function callGeminiVision(file, apiKey) {
  const blob = file.getBlob();
  const base64Image = Utilities.base64Encode(blob.getBytes());
  const mimeType = blob.getContentType() || 'image/jpeg';

  const prompt = `Identify this trading card from the photo and return ONLY a valid JSON object with these exact keys:
{
  "genre": "One of: Pokemon, Baseball, Basketball, Football, Hockey, Soccer, Magic: The Gathering, Yu-Gi-Oh!, One Piece, Lorcana, Non-Sport, Other",
  "set_name": "Official set name without the franchise prefix (e.g., Surging Sparks, 2026 Topps Chrome F1, Star Wars 1977 Topps)",
  "release_date": "YYYY or YYYY-MM-DD if known, otherwise empty string",
  "card_number": "Card number only without # symbol (e.g., 90, HC-8, US175)",
  "card_name": "Name of the character, player, or card title",
  "variant": "Base, Reverse Holo, Holo, Refractor, Checker Flag, Foil, Hyperspace, 1st Edition, etc.",
  "card_description": "Brief subject or artwork description (1 short phrase)",
  "language": "English, Japanese, etc.",
  "is_graded": true or false (true only if encased in a grading slab),
  "grading_company": "PSA, BGS, SGC, CGC, TAG, or Ungraded",
  "grade_score": "Numeric grade if slabbed (e.g., 10, 9.5), else empty string",
  "cert_number": "Certification number on slab label if visible, else empty string",
  "ungraded_price": 0,
  "graded_price": 0
}
For ungraded_price and graded_price, use numbers in USD (e.g., 1.50 or 25.00) based on current market value, or 0 if unknown.`;

  const payload = {
    contents: [{
      parts: [
        { text: prompt },
        { inline_data: { mime_type: mimeType, data: base64Image } }
      ]
    }],
    // Live Google Search grounding. Leave commented out on the free tier (causes 429 errors).
    // Requires a pay-as-you-go billing account in Google AI Studio.
    // tools: [{ google_search: {} }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1
    }
  };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });

  const code = response.getResponseCode();
  if (code === 429) {
    Logger.log('Gemini 429 Rate Limit: ' + response.getContentText());
    return { data: null, rateLimited: true };
  }
  if (code !== 200) {
    Logger.log(`Gemini API Error (${code}): ` + response.getContentText());
    return { data: null, rateLimited: false };
  }

  try {
    const json = JSON.parse(response.getContentText());
    let text = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
    // Strip markdown code fences if Google Search grounding includes them
    text = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    return { data: text ? JSON.parse(text) : null, rateLimited: false };
  } catch (err) {
    Logger.log('JSON Parse Error: ' + err.message);
    return { data: null, rateLimited: false };
  }
}
