# Troubleshooting

## Script errors

### "Missing GEMINI_API_KEY" or "No spreadsheet set"
Run `setApiKey` (Part 2 of [SETUP.md](SETUP.md)) or `createCatalogueSpreadsheet` / `setSpreadsheetId` (Part 3). These values live in **Project Settings → Script Properties**, where you can also check them.

### 404 NOT_FOUND (deprecated model)
Change `GEMINI_MODEL` at the top of `Code.gs` to a current model (the error message often suggests one) and click **Save**.

### 429 TooManyRequests / RESOURCE_EXHAUSTED
- **On the very first item:** make sure `// tools: [{ google_search: {} }],` stays commented out. The free tier restricts live search grounding.
- **When adding many items:** keep `DELAY_MS = 4500` and `MAX_ITEMS_PER_RUN = 5`. When the script hits the limit, it puts the item back to New and stops, so nothing is lost. The next run continues.

### Status is "Error"
Read **AI Notes** on that row for the reason. Fix the cause (often a blurry or missing photo), then set Status to **Retry**.

## Results

| Problem | Fix |
|---|---|
| Wrong category | Pick the category in the app before saving, or improve the Recognition Hints in the Categories tab ([CATEGORIES.md](CATEGORIES.md)) |
| Details are missing or wrong | Add a second photo of the markings, make the Field Guide more specific, then set Status to **Retry**. Details you've typed are never overwritten |
| Lots of "Needs Review" | Expected for worn or ancient coins and rare items. Check them and correct any fields, then set Status to **Identified**. You can also adjust `REVIEW_THRESHOLD` |
| Value looks wrong | Tap the item's **eBay Sold Search** link, then enter what you find as a **Manual Value** with Value Source **eBay sold (checked)**. It overrides the AI estimate everywhere. If the link searches for the wrong thing, edit the search words in the link |
| Item details missing from the category tab | Check that the Categories row's **Tab Name** exactly matches the tab's name |

## AppSheet and Sheets

| Problem | Fix |
|---|---|
| Script not visible in AppSheet's Browse picker | It was created via Extensions → Apps Script. Create a standalone project at script.google.com instead |
| Row stuck on "Processing..." | A run was interrupted. Set Status back to **New** (or Retry) and run `identifyNewItems` manually once |
| "Photo not found in Drive yet" in the log | The photo hadn't finished uploading. Sync the app; the next run picks it up |
| Category details don't show on the item page | Check the "Related …" virtual column's **Show?** condition matches the Category spelling exactly ([APPSHEET.md](APPSHEET.md#3-category-table-columns)) |
| Dashboard shows an error in a cell | Run `setUpExistingSpreadsheet` to rebuild it. If it persists, open an issue with the cell and its error |
| Old timer trigger still running | In the old sheet-bound script, open **Triggers** (alarm clock icon) and delete old timers |
