# Setup Guide (v1, trading cards only)

> This is the original cards-only guide, kept for reference. For the multi-collectible version, see the [current setup guide](../SETUP.md).

This guide walks you from a blank Google account to a working photo-to-database card catalogue.

**Contents**
- [Part 1: Prerequisites](#part-1-prerequisites)
- [Part 2: Setting up the Google Sheets database](#part-2-setting-up-the-google-sheets-database)
- [Part 3: Building the mobile app](#part-3-building-the-mobile-app)
- [Part 4: Setting up automated photo ID](#part-4-setting-up-automated-photo-id)
- [Part 5: Connecting the AppSheet Automation Bot](#part-5-connecting-the-appsheet-automation-bot)
- [Dashboard](#dashboard)

If something breaks, see [TROUBLESHOOTING.md](../TROUBLESHOOTING.md).

---

## Part 1: Prerequisites

Use the **exact same Google account** for every step so Google Drive, Sheets, AppSheet and Apps Script can authorize each other without permission errors.

| Tool | Cost / tier | What it does |
|---|---|---|
| Google account (Drive and Sheets) | Free | Hosts your master spreadsheet and stores all card photos in a dedicated Drive folder. |
| Google AppSheet | Free (Prototype mode) | Open it from **Extensions → AppSheet** in Google Sheets and install the AppSheet app from the Google Play Store. Prototype mode is free for personal use and doesn't need an AppSheet Core subscription. |
| Google AI Studio (Gemini API key) | Free tier | Sign in at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and click **Create API key**. This powers card recognition from photos. |
| PriceCharting account | Free (1 export/week), optional | Only needed if you want to import an existing collection CSV. |

---

## Part 2: Setting up the Google Sheets database

Create a new Google Sheet named **Trading Card Collection Database** with three tabs:

- **Collection**: the master database
- **PriceCharting Import**: a staging tab for CSV imports
- **Dashboard**: optional summary formulas

### Required column layout

Keep these exact column letters in Row 1 of the **Collection** tab so the photo-ID script writes every field into the right column.

| Col | Header name | Notes |
|---|---|---|
| A | Card ID | Unique key, e.g. `PC-001` for imports, or `CARD-...`/sequential for mobile entries. |
| B–I | Genre, Set Name, Release Date, Card #, Card Name, Variant, Card Description (Subject), Language | Core card details. Add dropdown chips on **Genre** (Pokemon, Baseball, Basketball, Football, Hockey, Soccer, Magic: The Gathering, Yu-Gi-Oh!, One Piece, Lorcana, Non-Sport, Other). |
| J–M | Condition, Grading Company, Grade Score, Cert # | Dropdowns on **Condition** (`Raw - NM`, `Raw - LP`, `Raw - MP`, `Raw - HP`, `Raw - DMG`, `Graded`) and **Grading Company** (`Ungraded`, `PSA`, `BGS`, `SGC`, `CGC`, `TAG`). |
| N–Q | Qty, Cost Basis ($), Ungraded ($), Graded ($) | Quantity and financial inputs, formatted as currency. |
| R–T | Est. Unit Value ($), Total Value ($), Gain / Loss ($) | Formulas. **Est. Unit Value** switches between Ungraded and Graded based on Grading Company. **Total Value** = `Qty * Est. Unit Value`. **Gain / Loss** = `Total Value - Cost Basis`. |
| U–V | Photo (Front), Photo (Back) | Relative Drive image paths saved by AppSheet (e.g. `Collection_Images/...`). |
| W–AA | Entry Method, Storage Location, PriceCharting ID, Last Price Check, Notes | Dropdown on **Entry Method** (`PriceCharting Import`, `Android Photo ID`, `Manual Entry`). |

> **Tip:** If a graded card has no Grading Company set, dashboards that group by grading company won't count it. Always fill in both Condition and Grading Company for graded cards.

### Optional: importing an existing PriceCharting collection

An AI assistant such as Gemini in Sheets can do this mapping for you.

1. In PriceCharting, go to **Account Settings → Export Collection** (your collection, not the general price guide) and download the CSV.
2. In Google Sheets, open the **PriceCharting Import** tab, click **File → Import → Upload**, select the CSV and choose **Replace current sheet**.
3. Map `console-name` to **Set Name**. Split `product-name` into **Card Name**, **Card #** and **Variant**. Map `loose-price` to **Ungraded ($)** and `graded-price` to **Graded ($)**.
   PriceCharting exports cost basis in **pennies**, so divide by 100.

---

## Part 3: Building the mobile app

1. Open your Google Sheet and click **Extensions → AppSheet → Create an app**.
2. In the AppSheet editor, click **Data** in the left sidebar and confirm **Collection** is loaded. You **don't** need to add the Dashboard or Import tabs as tables.
3. Configure the columns in **Data → Collection** as shown below, then click **Save** (top right).

| Column | Type | Settings |
|---|---|---|
| Card ID | Text | **Key = ON.** Under **Auto Compute → Initial value** (*not* App formula), enter `"CARD-" & UNIQUEID()` or `"PC-" & RIGHT("000" & MAX(Collection[_RowNumber]), 3)`. |
| Card Name | Text | **Label = ON.** Under **Data Validity → Require?** (flask icon), enter `ISBLANK([Photo (Front)])` so photo-only saves don't require typing but manual entries do. |
| Photo (Front) / (Back) | Image | Set **Label = ON** on Photo (Front) so thumbnails appear in your list. |
| Genre, Condition, Grading Company, Entry Method | Enum | Pencil icon → **Type Details → Values** to add options. Check **Allow other values** on Genre. Initial values: `"Raw - NM"`, `"Ungraded"`, `"Manual Entry"`. |
| Set Name, Variant, Storage Location | Text | Under **Auto Compute → Suggested values**, enter `SORT(UNIQUE(Collection[Set Name]))` (adjust the column name for each) so existing values auto-complete. |
| Grade Score, Cert #, Graded ($) | Text / Price | Under **Show?**, enter `[Condition] = "Graded"` to keep the form clean for raw cards. |
| Qty / Last Price Check | Number / Date | Qty initial value `1` (Required = ON). Last Price Check initial value `TODAY()`. |
| Est. Unit Value, Total Value, Gain / Loss | Price | **Editable = OFF**, **Required = OFF**, so the Sheets formulas calculate them. |

### Optimize mobile views and search

- **Inventory view** (Views → Collection): set View type to **Deck**, group by **Genre** then **Set Name**, and set Group aggregate to **SUM :: Total Value ($)**.
- **Fast camera form** (Views → Collection_Form): set Column order to **Manual** and drag **Photo (Front)** and **Photo (Back)** to the top.
- **Search:** in Data → Collection, scroll right and check **Search** for Card Name, Card #, Set Name, Genre, Variant and Storage Location.
- **Install on Android:** install AppSheet from the Google Play Store, sign in with the same Google account, open your app and grant Camera permission.

---

## Part 4: Setting up automated photo ID

> **Important:** Don't create this script from **Extensions → Apps Script** inside your spreadsheet. AppSheet Automation Bots can only connect to **standalone** Apps Script projects saved in Drive.

1. Go to [script.google.com](https://script.google.com) (signed in with the same account) and click **New project**.
2. Rename *Untitled project* (top left) to **Trading Card Photo ID**.
3. Copy your **Spreadsheet ID** from the sheet's URL. It's the long string between `/d/` and `/edit`.
4. Delete the placeholder code in `Code.gs`, paste the full contents of [`src/Code.gs`](../../src/legacy/cards-only-v1.gs), and replace `YOUR_SPREADSHEET_ID` with your ID.
5. **Save your API key:** paste your Gemini API key into `setApiKey()`, click **Save**, select `setApiKey` in the toolbar dropdown and click **Run**. Approve the Google permissions prompt.
6. Once the log shows `API key saved.`, put `'PASTE_YOUR_API_KEY_HERE'` back in the code and click **Save** again. Don't run `setApiKey` again, and **don't click Deploy**.

### Script settings

| Constant | Default | Why |
|---|---|---|
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Change it if Google retires the model (see [Troubleshooting](../TROUBLESHOOTING.md#404-not_found-deprecated-model)). |
| `DELAY_MS` | `4500` | About 13 requests per minute, under the 15 RPM free-tier limit. |
| `MAX_CARDS_PER_RUN` | `10` | Avoids the 6-minute Apps Script execution timeout. |

---

## Part 5: Connecting the AppSheet Automation Bot

Instead of a background timer running around the clock, an AppSheet Bot runs the script only when you add a new card photo.

### Step 1: Configure the event

1. In AppSheet, click **Automation** (robot icon) → **+ Create a new bot**.
2. Click **Configure event → Create a custom event**. Set **Event source** to `App`, **Table** to `Collection` and **Data change type** to `Adds only`.
3. Under **Condition** (flask icon), enter:
   ```
   AND(ISNOTBLANK([Photo (Front)]), OR(ISBLANK([Card Name]), [Card Name] = "?"))
   ```

### Step 2: Configure the script step and test

1. Click **New step**, select **Call a script** and click the browse icon under **Apps Script Project**.
2. Select **Trading Card Photo ID** from Google Drive, click **Authorize** if prompted, and set **Function Name** to `identifyNewCardPhotos`.
3. Click **Save** (top right).
4. On your phone, open the app, tap **Sync**, tap **+**, snap a card photo, leave Card Name blank and tap **Save**. Wait 10–15 seconds and tap **Sync** again to see the filled-in card.

---

## Dashboard

Dashboard build steps aren't included. Ask Gemini in Google Sheets to add a **Dashboard** tab based on what you want to track, such as portfolio value, cost basis, gain/loss, and breakdowns by genre or grading company.
