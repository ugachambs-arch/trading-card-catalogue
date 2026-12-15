# Adding or Changing Categories

Categories are defined in the spreadsheet, not in the code. The script reads the **Categories** tab and each category's tab every time it runs.

## Add a new category

Example: vinyl records.

1. **Create the details tab.** Add a tab called `Vinyl`. In Row 1, put `Item ID` in column A, then one column per detail you want, e.g. `Artist`, `Album`, `Label`, `Catalog #`, `Pressing / Country`, `Year`, `Media Grade`, `Sleeve Grade`.
   The column headers *are* the fields the AI fills in, so name them clearly.
2. **Add a row to the Categories tab:**

| Column | Example |
|---|---|
| Category | `Vinyl` |
| Tab Name | `Vinyl` |
| Active | `TRUE` |
| Recognition Hints | `Vinyl records, LPs and 45s, album covers and record labels.` |
| Field Guide | `Read the catalog # from the spine or label. Pressing / Country: e.g. US first pressing, UK reissue, only if the label or matrix shows it. Leave Media Grade and Sleeve Grade blank; the owner grades those.` |
| Value Guidance | `Price this specific pressing in the condition shown.` |

   Every category already follows the same pricing rule (this exact item, ungraded and as-is, at recent eBay sold prices), so Value Guidance only needs anything specific to the category.

3. **AppSheet:** add the `Vinyl` table (Data → + Add table), set it up like the others (see [APPSHEET.md](APPSHEET.md#3-category-table-columns)), and add `Vinyl` to the Category column's values in Items.
4. Optional: add `Vinyl` to the Category dropdown on the Items tab in Sheets (Data → Data validation). It's allowed even without this.

That's it. The next photo of a record will be classified as Vinyl and get those fields.

## Improve an existing category

- **Wrong or missing details?** Make the **Field Guide** more specific. Say where the information is found and what format you want. Examples work well: `Reference # (e.g. SKX007K, 6309-7040)`.
- **Items going into the wrong category?** Make the **Recognition Hints** clearer, especially for look-alikes (e.g. "Tokens and medals go under Coin; pins and badges go under Other").
- **Values unrealistic?** Make the **Value Guidance** more specific (e.g. "price the body only, not the lens"), and for anything that matters, check the eBay link and enter a Manual Value.
- **Add or remove a field:** add or delete a column in the category's tab. The AI picks up the change on the next run.
- **Turn a category off:** set **Active** to `FALSE`.

## Tips

- Keep each category to around 15 fields or fewer. Fewer, well-described fields give better results than many vague ones.
- Ask the AI to leave fields blank when you'll fill them in yourself (condition testing, provenance, box and papers). Otherwise it may guess.
- Columns ending in `($)` are saved as numbers.
