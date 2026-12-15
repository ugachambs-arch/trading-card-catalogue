# Setup Guide

This guide takes you from a Google account to a working "take a picture and catalogue it" app for any kind of collection.

**Contents**
- [Part 1: Prerequisites](#part-1-prerequisites)
- [Part 2: Create the script](#part-2-create-the-script)
- [Part 3: Create the spreadsheet](#part-3-create-the-spreadsheet)
- [Part 4: Build the mobile app](#part-4-build-the-mobile-app)
- [Part 5: Connect the automation](#part-5-connect-the-automation)
- [Part 6: Test it](#part-6-test-it)
- [Optional extras](#optional-extras)

Upgrading from the cards-only version? Read [MIGRATION.md](MIGRATION.md) first. If something breaks, see [TROUBLESHOOTING.md](TROUBLESHOOTING.md).

---

## Part 1: Prerequisites

Use the **same Google account** for every step.

| Tool | Cost | What it does |
|---|---|---|
| Google account (Drive and Sheets) | Free | Holds the database and every photo you take |
| Google AppSheet | Free (Prototype mode) | Turns the spreadsheet into a phone app with camera capture |
| Google AI Studio (Gemini API key) | Free tier | Identifies items from photos. Get a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |

---

## Part 2: Create the script

> **Important:** create a **standalone** project at script.google.com, not one from **Extensions → Apps Script** inside a spreadsheet. AppSheet bots can only call standalone projects.

1. Go to [script.google.com](https://script.google.com) and click **New project**.
2. Rename it **Collection Catalogue** (top left).
3. Delete the starter code in `Code.gs` and paste the full contents of [`src/Code.gs`](../src/Code.gs). Click **Save**.
4. **Save your API key:** in `setApiKey()`, replace `PASTE_YOUR_API_KEY_HERE` with your key. Click **Save**, choose `setApiKey` in the toolbar dropdown and click **Run**. Approve the permissions prompt.
5. When the log shows `API key saved.`, put `PASTE_YOUR_API_KEY_HERE` back and click **Save**. The key is now stored safely in Script Properties.

---

## Part 3: Create the spreadsheet

The script builds the whole spreadsheet for you.

1. Choose `createCatalogueSpreadsheet` in the toolbar dropdown and click **Run**.
2. Open **Executions** (left sidebar) and click the run to see its log. It shows a link to your new **Collection Catalogue** spreadsheet. The script also remembers its ID, so you don't need to paste it anywhere.

> Already have a spreadsheet you want to use (for example your v1 card database)? Instead of step 1, put its ID into `setSpreadsheetId()`, run that once, then run `setUpExistingSpreadsheet`. Existing tabs are left alone.

### What you get

| Tab | Purpose |
|---|---|
| **Catalogue Dashboard** | Total value, cost, gain/loss, item count, items needing review, how many items are worth a closer look (at or above the amount in cell H5, $100 to start), a breakdown by category, and your top 10 items with eBay links |
| **Items** | One row per item, with the fields every collectible shares (see below) |
| **Categories** | One row per category: its tab name, recognition hints, field guide and value guidance. The AI reads this tab, so you can change how it behaves without touching code |
| **Watches, Coins, Cameras, Cards, Memorabilia, Other** | Details for each category, linked to Items by **Item ID** |
| **Lists** | Dropdown values for Status, Value Source and Entry Method |

### The Items tab

| Column | Notes |
|---|---|
| Item ID | Unique key. AppSheet creates it (`ITEM-xxxxxxxx`) |
| Category | Pick one in the app to skip the AI's classification step, or leave blank and let it decide |
| Name, Maker / Brand, Year / Era | Filled in by the AI unless you type them |
| Photo 1–3 | Up to three photos are sent together (e.g. dial and caseback, obverse and reverse) |
| Qty, Cost Basis ($) | Your inputs |
| AI Est. Value ($) | The AI's estimate per unit |
| Manual Value ($) | Your own value. **When filled in, it overrides the AI estimate** everywhere |
| Value Source | AI estimate, eBay sold (checked), My estimate, PriceCharting, or Appraisal |
| AI Confidence | 0–100%. Below 75% the item is marked **Needs Review** |
| Status | New → Identified, or Needs Review when the AI isn't sure what the item is. Set to **Retry** to re-run the AI. Also: Error, Sold |
| eBay Sold Search | A link to eBay's sold listings for this exact item. Tap it to see what it really sells for |
| Storage Location, Entry Method, Date Added, Last Price Check, AI Notes, Notes | Housekeeping. AI Notes holds anything the AI wants you to double-check |

### How values are estimated

Every estimate answers one question: *what has this exact item (same model, variant and year), ungraded and as-is, recently sold for on eBay?* The AI doesn't grade, authenticate or certify anything, and leaves those columns blank for you. Estimates are ballpark figures from the AI's knowledge, not live listings, so before deciding anything, tap the item's **eBay Sold Search** link. If you check, enter the real figure as a **Manual Value** with Value Source **eBay sold (checked)**.

To add your own category (vinyl, sports memorabilia, comics…), see [CATEGORIES.md](CATEGORIES.md). No code changes are needed.

---

## Part 4: Build the mobile app

Follow **[APPSHEET.md](APPSHEET.md)**. In short: create the app from the spreadsheet, add the Items table and each category table, set a few column options, and put the camera fields at the top of the form.

---

## Part 5: Connect the automation

This runs the script whenever you save a new photo.

1. In AppSheet, click **Automation** (robot icon) → **+ Create a new bot**.
2. **Configure event → Create a custom event.** Event source `App`, Table `Items`, Data change type `Adds only`.
3. Condition (flask icon):
   ```
   AND(ISNOTBLANK([Photo 1]), OR(ISBLANK([Name]), [Name] = "?"))
   ```
4. **New step → Call a script.** Browse to **Collection Catalogue**, click **Authorize** if asked, and choose the function `identifyNewItems`.
5. Click **Save**.

**Optional retry bot.** Create a second bot the same way, but with Data change type `Updates only` and the condition `[Status] = "Retry"`. Then changing an item's status to Retry in the app re-runs the AI for it.

---

## Part 6: Test it

1. On your phone, open the app and tap **Sync**.
2. Tap **+**, take one or two photos of something easy (a watch with a visible brand works well), leave Name blank, and tap **Save**.
3. Wait about 20 seconds, then tap **Sync**. The item should have a category, name, value and status, and its details should appear in the matching category tab.

Each item takes two AI calls (classify, then extract) unless you pick the category yourself. A run handles up to 5 items. If you add more at once, the rest are picked up the next time the bot runs, or you can run `identifyNewItems` manually.

---

## Optional extras

| Function | What it does |
|---|---|
| `recheckPrices` | Refreshes AI price estimates older than 90 days (10 items per run). It skips anything with a Manual Value or a non-AI Value Source. Run it manually or add a weekly time-driven trigger under **Triggers** |
| `migrateCardsFromCollection` | Copies a v1 card **Collection** tab into Items and Cards. See [MIGRATION.md](MIGRATION.md) |
| `setUpExistingSpreadsheet` | Adds any missing tabs or columns and rebuilds the Catalogue Dashboard. Safe to re-run |

### Settings at the top of `Code.gs`

| Setting | Default | Why |
|---|---|---|
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Change it if Google retires the model |
| `DELAY_MS` | `4500` | About 13 requests per minute, under the free-tier limit of 15 |
| `MAX_ITEMS_PER_RUN` | `5` | Up to 10 AI calls per run, well under the 6-minute script limit |
| `REVIEW_THRESHOLD` | `0.75` | Raise it to review more items; lower it to review fewer |
| `RECHECK_DAYS` | `90` | How old an AI estimate must be before `recheckPrices` refreshes it |
