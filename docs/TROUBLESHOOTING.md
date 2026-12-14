# Troubleshooting

## AppSheet: "Key column 'Card ID' cannot use an app formula"

Open **Data → Collection → Card ID** (pencil icon). Clear **App formula** completely, paste your ID expression into **Auto Compute → Initial value** instead, and click **Save**. Key columns lock automatically once saved.

## 404 NOT_FOUND (deprecated model)

In `Code.gs`, check that `GEMINI_MODEL` is set to a current model (for example `'gemini-3.5-flash-lite'`, or the model suggested in the error message) and click **Save**.

## 429 TooManyRequests / RESOURCE_EXHAUSTED

**If it fails on the very first card:** the Gemini free tier restricts or blocks live Google Search grounding. Make sure this line stays commented out in `Code.gs`:

```js
// tools: [{ google_search: {} }],
```

Linking a pay-as-you-go billing account in Google AI Studio unlocks live search if you want it.

**If it fails when batch-scanning 10+ cards:** make sure `DELAY_MS = 4500`, `MAX_CARDS_PER_RUN = 10` and the `LockService` lock are all still in `Code.gs`, so requests stay under the 15 requests-per-minute free-tier cap.

## Quick reference

| Problem | Cause and fix |
|---|---|
| Script doesn't appear in AppSheet's **Browse** picker | Scripts created from **Extensions → Apps Script** are bound to the Sheet and hidden. Create a standalone project at [script.google.com](https://script.google.com) and use `SpreadsheetApp.openById(...)`. |
| Search bar missing in the mobile app | Search is enabled per column. In **Data → Collection**, scroll right, check **Search** on key columns (Card Name, Set Name, Storage Location) and click **Save**. |
| Row stuck on "Processing..." | A script run timed out or was interrupted. Clear `Processing...` from that row's Card Name cell and run `identifyNewCardPhotos` manually once. |
| Old sheet-bound script still running | In the Sheet, open **Extensions → Apps Script → Triggers** (alarm clock icon) and delete all old timers so only the AppSheet Bot runs the standalone project. |
| Graded card missing from the dashboard's grading breakdown | Condition is `Graded` but Grading Company is blank. Set the grading company. |
