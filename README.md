<div align="center">

# 📸 Trading Card Catalogue

**Snap a photo of a card on your phone and get a fully catalogued, priced entry in your own Google Sheet.**

A free, do-it-yourself collection tracker built on Google Sheets, AppSheet, Apps Script and the Gemini API.

![Cost](https://img.shields.io/badge/cost-free-brightgreen)
![Platform](https://img.shields.io/badge/platform-Android-3DDC84?logo=android&logoColor=white)
![Google Sheets](https://img.shields.io/badge/Google%20Sheets-database-34A853?logo=googlesheets&logoColor=white)
![AppSheet](https://img.shields.io/badge/AppSheet-mobile%20app-4285F4?logo=google&logoColor=white)
![Gemini](https://img.shields.io/badge/Gemini%20API-photo%20ID-8E75B2?logo=googlegemini&logoColor=white)
![License](https://img.shields.io/badge/license-MIT-blue)

[Features](#-features) · [How it works](#-how-it-works) · [Quick start](#-quick-start) · [Setup guide](docs/SETUP.md) · [Troubleshooting](docs/TROUBLESHOOTING.md)

</div>

---

## ✨ Features

- **Photo-to-database.** Take a picture of a card and Gemini fills in the set, card number, name, variant, description and an estimated market price.
- **Your data, your Drive.** Everything lives in a Google Sheet and Drive folder you own. There's no third-party service or subscription.
- **Portfolio dashboard.** Track total value, cost basis, gain/loss, and breakdowns by genre and grading company.
- **Multi-genre.** Works for Pokémon, sports, Star Wars, F1, Magic: The Gathering, Yu-Gi-Oh!, One Piece, Lorcana, non-sport cards and more.
- **Graded or raw.** Condition, grading company (PSA, BGS, SGC, CGC, TAG), grade and cert number. The estimated value switches between raw and graded pricing automatically.
- **PriceCharting import.** Seed the database from an existing PriceCharting collection export.
- **Free-tier safe.** Built-in rate limiting and batching keep you under the Gemini free-tier limits.

## 🖼️ Screenshots

| Collection sheet |
|---|
| ![Collection tab](docs/images/collection-sheet.png) |

| Portfolio dashboard | Mobile app |
|---|---|
| ![Dashboard tab](docs/images/dashboard.png) | ![AppSheet app](docs/images/mobile-app.png) |

## ⚙️ How it works

```mermaid
flowchart LR
    A[📱 AppSheet app<br/>snap card photo] -->|saves row + image| B[(Google Sheet<br/>+ Drive folder)]
    B -->|new row with photo,<br/>blank Card Name| C[AppSheet<br/>Automation Bot]
    C -->|calls| D[Standalone<br/>Apps Script]
    D -->|image| E[Gemini API]
    E -->|set, #, name,<br/>variant, price| D
    D -->|writes fields| B
    B --> F[📊 Dashboard tab]
```

1. The **Google Sheet** is the master database and portfolio dashboard.
2. **AppSheet** turns the sheet into a personal Android app with typed entry and camera capture.
3. When you save a new card with a photo and no name, an **AppSheet Automation Bot** runs a **standalone Apps Script**.
4. The script sends the photo to **Gemini**, which identifies the card, and writes the details back into the row.

## 🧰 Requirements

| Tool | Cost | Purpose |
|---|---|---|
| Google account (Drive and Sheets) | Free | Hosts the database and card photos |
| Google AppSheet | Free (Prototype mode) | Mobile app for entry and camera capture |
| Google AI Studio (Gemini API key) | Free tier | Identifies cards from photos |
| PriceCharting account | Free, optional | Import an existing collection |

> **Tip:** Use the **same Google account** for every step so Drive, Sheets, AppSheet and Apps Script can authorize each other.

## 🚀 Quick start

1. **Create the sheet:** Make a Google Sheet with `Collection`, `PriceCharting Import` and `Dashboard` tabs, using the [column layout](docs/SETUP.md#required-column-layout).
2. **Build the app:** Go to **Extensions → AppSheet → Create an app** and configure the columns as described in the [setup guide](docs/SETUP.md#part-3-building-the-mobile-app).
3. **Add the script:** Create a **standalone** project at [script.google.com](https://script.google.com), paste in [`src/Code.gs`](src/Code.gs) and set your spreadsheet ID and API key.
4. **Connect the bot:** In AppSheet, add an Automation Bot that runs on **Adds only** and calls `identifyNewCardPhotos`.
5. **Snap a card:** Open the app, tap **+**, take a photo, leave Card Name blank and save. Sync after about 15 seconds.

The full walkthrough is in **[docs/SETUP.md](docs/SETUP.md)** (also available as a [PDF](docs/Setup-Guide.pdf)).

## 🔐 Security notes

- **Never commit your API key.** `setApiKey()` stores it in Script Properties. After running it once, put the placeholder back in the code.
- The script opens your sheet by ID, so keep `YOUR_SPREADSHEET_ID` as a placeholder in any copy you share.
- AppSheet stays free for personal use in Prototype mode. Don't deploy the app unless you mean to.

## ⚠️ Limitations

- Price estimates come from the AI and are **ballpark figures, not sold comps**. Verify anything valuable.
- On the free Gemini tier, live Google Search grounding is off, so prices reflect the model's knowledge rather than live listings.
- Android only (via the AppSheet app). iOS should work through AppSheet but hasn't been tested.

## 🗺️ Roadmap

- [x] Trading cards
- [ ] Other memorabilia and collectibles
- [ ] Dashboard setup guide

## 🤝 Contributing

Issues and suggestions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## 📄 License

Released under the [MIT License](LICENSE).

<sub>Not affiliated with or endorsed by Google, PriceCharting or any card manufacturer. All trademarks belong to their respective owners.</sub>
