# Upgrading from the Cards-Only Version (v1)

Your existing card data comes along. The migration copies it and never changes or deletes your old **Collection** tab, so you can always go back.

## Option A: start a fresh spreadsheet and bring your cards in

This keeps your v1 card database exactly as it is.

1. **Update the script.** Open your existing standalone project at script.google.com, replace all of `Code.gs` with the new [`src/Code.gs`](../src/Code.gs) and click **Save**. Your API key is already saved, so you don't need to run `setApiKey` again.
2. **Create the new spreadsheet:** run `createCatalogueSpreadsheet`. The script now points at the new sheet.
3. **Copy your cards across.** In your old card spreadsheet, right-click the **Collection** tab → **Copy to → Existing spreadsheet** and pick **Collection Catalogue**. In the new spreadsheet, rename **Copy of Collection** to exactly `Collection`.
4. **Run `migrateCardsFromCollection`.** Every card is copied into **Items** and **Cards**. The Catalogue Dashboard total should match your old dashboard. You can delete the copied Collection tab afterwards.
5. **Build a new AppSheet app** from the new spreadsheet ([APPSHEET.md](APPSHEET.md)) and set up its bot ([SETUP.md](SETUP.md#part-5-connect-the-automation)). Your old card app keeps working with the old sheet until you delete it.

   Photos you took in the old app stay in Drive, but the new app may not show them, because AppSheet looks for photos in its own folder. The AI isn't affected, since it finds photos by file name. Cards imported from PriceCharting have no photos anyway.

## Option B: upgrade your existing spreadsheet

1. **Back up first:** in Google Sheets, **File → Make a copy** of your card database.
2. **Update the script.** Open your existing standalone project at script.google.com, replace all of `Code.gs` with the new [`src/Code.gs`](../src/Code.gs) and click **Save**.
   Your API key is already saved in Script Properties, so you don't need to run `setApiKey` again.
3. **Point the script at your spreadsheet.** In `setSpreadsheetId()`, replace `YOUR_SPREADSHEET_ID` with your sheet's ID (between `/d/` and `/edit` in its URL). Run it once, then put the placeholder back and Save.
4. **Run `migrateCardsFromCollection`.** It adds the new tabs (Items, Categories, the category tabs and Catalogue Dashboard) and copies every card into **Items** and **Cards**. Your v1 **Dashboard** tab is left untouched. The new one is called **Catalogue Dashboard**.
5. **Check the result.** The Catalogue Dashboard's total should match your old dashboard's portfolio value. Migrated cards get Status **Identified**, Entry Method **Migrated**, and an eBay sold-listings link built from the set, name, number and variant.
6. **Update AppSheet** following [APPSHEET.md](APPSHEET.md): add the Items and category tables and set Items as your main view. You can remove the old Collection table from the app once you're happy.
7. **Update the bot** to use the Items table, the condition in [SETUP.md](SETUP.md#part-5-connect-the-automation), and the function `identifyNewItems`.

   If you don't update the bot right away, it keeps working: the old function name `identifyNewCardPhotos` now runs the new code. But it reads the Items tab, so photos added to the old Collection table won't be processed.

## How v1 fields map

| v1 Collection | v2 |
|---|---|
| Card ID | Items → Item ID (kept as is) |
| Card Name | Items → Name |
| Set Name | Items → Maker / Brand, and Cards → Set Name |
| Release Date | Items → Year / Era, and Cards → Release Date |
| Photo (Front) / (Back) | Items → Photo 1 / Photo 2 |
| Qty, Cost Basis, Storage Location, Last Price Check, Notes | Same columns in Items |
| Ungraded / Graded ($) | Cards tab. Items → AI Est. Value uses the graded price for graded cards and the ungraded price otherwise |
| Entry Method = PriceCharting Import | Items → Value Source = PriceCharting |
| Genre, Card #, Variant, Description, Language, Condition, Grading Company, Grade Score, Cert #, PriceCharting ID | Cards tab |

Running the migration again is safe: it skips cards whose ID is already in Items.

