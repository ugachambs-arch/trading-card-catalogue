# Changelog

## [2.0.0] — Multi-collectible

- **Any collectible:** the AI classifies each item, then extracts category-specific details
- **Categories tab:** add or change categories (fields, hints, value guidance) without editing code
- Built-in categories: Watch, Coin, Camera, Trading Card, Memorabilia, Other
- One pricing rule for everything: this exact item, ungraded and as-is, at recent eBay sold prices. The AI never grades, authenticates or certifies; those columns are left for you
- **eBay Sold Search** link on every item, one tap to check real sold prices
- New **Items** tab with shared fields, plus one details tab per category linked by Item ID
- Up to 3 photos per item, sent together
- AI confidence score and a **Needs Review** status for uncertain results
- **Manual Value** and **Value Source** columns; manual values override AI estimates
- `createCatalogueSpreadsheet()` builds the whole spreadsheet, dropdowns and dashboard
- New **Catalogue Dashboard**: totals, items worth a closer look (above an amount you set), breakdown by category, top 10 with eBay links
- `recheckPrices()` refreshes old AI estimates
- `migrateCardsFromCollection()` copies a v1 card collection into the new layout
- Spreadsheet ID stored in Script Properties; API key sent in a header instead of the URL
- Columns are found by header name, so reordering columns no longer breaks the script
- v1 script kept at `src/legacy/cards-only-v1.gs`, v1 guide at `docs/v1/`

## [1.0.0] — Initial release

- Google Sheets database with Collection, PriceCharting Import and Dashboard tabs
- AppSheet mobile app with camera capture
- Standalone Apps Script for Gemini photo identification
- AppSheet Automation Bot trigger on new photo entries
- Setup and troubleshooting guides
