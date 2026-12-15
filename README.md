<div align="center">

# 📸 Collection Catalogue

**Take a picture of anything you collect and get a catalogued, valued entry in your own Google Sheet.**

Watches, coins, cameras, trading cards, or anything else. A free, do-it-yourself collection tracker built on Google Sheets, AppSheet, Apps Script and the Gemini API.

![Cost](https://img.shields.io/badge/cost-free-brightgreen)
![Version](https://img.shields.io/badge/version-2.0-blue)
![Google Sheets](https://img.shields.io/badge/Google%20Sheets-database-34A853?logo=googlesheets&logoColor=white)
![AppSheet](https://img.shields.io/badge/AppSheet-mobile%20app-4285F4?logo=google&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini%20API-photo%20ID-8E75B2?logo=googlegemini&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)

[Features](#-features) · [How it works](#-how-it-works) · [Quick start](#-quick-start) · [Setup guide](docs/SETUP.md) · [Add a category](docs/CATEGORIES.md) · [Troubleshooting](docs/TROUBLESHOOTING.md)

</div>

---

## ✨ Features

- **One photo, any collectible.** The AI first works out *what* the item is, then collects the details that matter for that kind of item.
- **Category-specific details.** Reference number and movement for watches, date and mint mark for coins, serial and mount for cameras, set and variant for cards, team and event for memorabilia.
- **Add categories without code.** Vinyl, comics, sports memorabilia: add a row to the Categories tab and a tab with the columns you want.
- **Up to three photos per item.** Dial and caseback, obverse and reverse, front and serial plate.
- **Honest about uncertainty.** Each result has a confidence score, and low-confidence items go to a **Needs Review** list.
- **Simple, practical pricing.** Every value is a ballpark of what that exact item, ungraded and as-is, has recently sold for on eBay. Each item gets a one-tap **eBay sold listings** link so you can check real prices yourself.
- **No grading required.** The AI never grades, authenticates or certifies anything. Grade, certification and authentication columns are there to fill in yourself if you ever want to.
- **Your values win.** Enter a manual value and it overrides the AI estimate.
- **One dashboard for everything.** Total value, cost, gain/loss, a breakdown by category, a count of items worth a closer look (above an amount you set), and your top 10 items with their eBay links.
- **Your data, your Drive.** No third-party service or subscription.
- **Built-in setup.** One function creates the whole spreadsheet, and another migrates a v1 card collection.

## 🖼️ Screenshots

> Screenshots below are from v1 (trading cards). v2 screenshots coming soon.

| Collection sheet |
|---|
| ![Collection tab](docs/images/collection-sheet.png) |

| Portfolio dashboard | Mobile app |
|---|---|
| ![Dashboard tab](docs/images/dashboard.png) | ![AppSheet app](docs/images/mobile-app.png) |

## ⚙️ How it works

```mermaid
flowchart TD
    A[📱 AppSheet app<br/>1-3 photos] -->|new item saved| B[AppSheet Automation Bot]
    B --> C[Standalone Apps Script]
    C -->|no category picked| D[Gemini: classify<br/>watch, coin, camera, card...]
    C -->|category picked| E
    D --> E[Gemini: extract details<br/>using that category's prompt]
    F[(Categories tab<br/>fields + guidance)] -.-> D
    F -.-> E
    E --> G[(Items tab<br/>shared fields)]
    E --> H[(Category tab<br/>Watches, Coins...)]
    G --> I[📊 Catalogue Dashboard]
```

1. You take photos in the app and save. Pick a category if you know it, or leave it blank.
2. An **AppSheet bot** runs the **Apps Script**.
3. If there's no category, **Gemini classifies** the item using the hints in the **Categories** tab.
4. Gemini then **extracts details** using that category's field list and guidance.
5. Shared fields go to **Items**, details go to the category's tab, and anything uncertain is marked **Needs Review**.

## 🗂️ Built-in categories

| Category | Example details |
|---|---|
| Watch | Brand, model, reference #, serial, movement, caliber, case size and material, dial, year |
| Coin | Country, denomination, date, mint mark, ruler/era, metal, weight, catalog ref |
| Camera | Brand, model, serial, type, film format, lens mount, lens attached |
| Trading Card | Genre, set, card #, variant, language |
| Memorabilia | Type, subject, team/franchise, person, event/year, maker, signed, markings |
| Other | Type, maker, model/title, year, materials, markings |

## 🚀 Quick start

1. **Create the script:** make a **standalone** project at [script.google.com](https://script.google.com), paste in [`src/Code.gs`](src/Code.gs), and run `setApiKey` with your [Gemini API key](https://aistudio.google.com/apikey).
2. **Create the spreadsheet:** run `createCatalogueSpreadsheet`. It builds every tab, dropdown and the dashboard.
3. **Build the app:** follow [APPSHEET.md](docs/APPSHEET.md).
4. **Connect the bot:** add an AppSheet bot on Items (**Adds only**) that calls `identifyNewItems`.
5. **Take a picture:** tap **+**, add photos, leave Name blank and save. Sync after about 20 seconds.

The full walkthrough is in **[docs/SETUP.md](docs/SETUP.md)**. Upgrading from the cards-only version? See **[docs/MIGRATION.md](docs/MIGRATION.md)**.

## 🧰 Requirements

| Tool | Cost | Purpose |
|---|---|---|
| Google account (Drive and Sheets) | Free | Database and photos |
| Google AppSheet | Free (Prototype mode) | Phone app with camera capture |
| Google AI Studio (Gemini API key) | Free tier | Identifies items from photos |

## 🔐 Security notes

- **Never commit your API key.** `setApiKey()` stores it in Script Properties. Put the placeholder back after running it.
- The spreadsheet ID is also stored in Script Properties, so the code you share has no personal IDs in it.
- The script sends the API key in a request header rather than the URL, so it stays out of logs.

## ⚠️ Limitations

- **AI identifications and values are first drafts.** Accuracy varies a lot by category: common watches and cameras usually identify well, while worn or ancient coins are hard even for specialists. Check anything valuable.
- Price estimates are **ballpark figures, not sold comps**. On the free tier, live Google Search grounding is off, so estimates reflect the model's knowledge rather than current listings.
- Tested on Android via the AppSheet app. iOS should work but hasn't been tested.

## 🗺️ Roadmap

- [x] Trading cards (v1)
- [x] Multi-collectible with classification and per-category details (v2)
- [ ] v2 screenshots
- [ ] Insurance report export (photos + values)
- [ ] Optional live pricing with search grounding

## 🤖 AI disclosure

- **Built with AI assistance.** The workflow was designed, built and tested by me. Gemini helped draft the original setup guide and script, and Claude helped write v2 and organize this repository.
- **Uses AI at runtime.** Identification and price estimates come from Google's Gemini API and can be wrong. Always double-check anything valuable.
- **Your data stays yours.** Photos are sent to the Gemini API only to identify the item. Everything else lives in your own Google Sheet and Drive.

## 🤝 Contributing

Ideas for new categories and better field guides are especially welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## 📄 License

Released under the [MIT License](LICENSE).

<sub>Not affiliated with or endorsed by Google, PriceCharting, or any manufacturer. All trademarks belong to their respective owners.</sub>
