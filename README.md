# Bases Sheets Sync

Two-way synchronization between **Obsidian Bases** notes (frontmatter properties) and **Google Sheets**.

![Bases Sheets Sync Preview](docs/bases-sheets-preview.png)

![Bases Sheets Sync Settings](docs/bases-sheets-settings.png)

## Features

- **No Google Cloud Console Required (Quick Mode)**: Connect any Google Sheet in 1 minute using the built-in Google Apps Script template.
- **Visual Column Mapping**: Map sheet columns to frontmatter properties with typed coercion (`text`, `number`, `boolean`, `date`, `list`).
- **Two-Way Sync with Dry-Run Preview**: Preview every note creation, row creation, and field-level conflict before applying changes.
- **Conflict Strategies**: Choose `Ask in Preview Modal`, `Google Sheets wins`, or `Obsidian wins`.

## Setup

1. Open **Settings → Bases Sheets Sync** and click **Copy Apps Script**.
2. In your Google Sheet, go to **Extensions → Apps Script**, paste the code, set a `SECRET_TOKEN`, and deploy as a **Web App**.
3. Paste the Web App URL and token into plugin settings, then click **Test Connection**.

## Support

If you find Bases Sheets Sync useful, you can support development on [Patreon](https://www.patreon.com/c/chi_li_peppers).
