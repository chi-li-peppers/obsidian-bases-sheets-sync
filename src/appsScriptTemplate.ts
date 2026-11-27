export const GOOGLE_APPS_SCRIPT_TEMPLATE = `// Paste into Google Sheets -> Extensions -> Apps Script
// Deploy as Web App (Execute as: Me, Who has access: Anyone)
const SECRET_TOKEN = "CHANGE_ME_TO_A_RANDOM_TOKEN";

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents || "{}");
    if (SECRET_TOKEN && req.token !== SECRET_TOKEN) {
      return jsonOut({ ok: false, error: "Unauthorized" });
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(req.sheetName || "Sheet1");
    if (!sheet) return jsonOut({ ok: false, error: "Sheet not found" });

    if (req.action === "ping") {
      return jsonOut({ ok: true, title: ss.getName(), sheet: sheet.getName() });
    }

    const values = sheet.getDataRange().getValues();
    const headers = values.length > 0 ? values[0].map(String) : [];

    if (req.action === "read") {
      const rows = [];
      for (let i = 1; i < values.length; i++) {
        const cells = {};
        headers.forEach((h, idx) => { cells[h] = values[i][idx]; });
        rows.push({ rowIndex: i + 1, cells });
      }
      return jsonOut({ ok: true, headers, rows });
    }

    if (req.action === "upsert") {
      const keyCol = req.keyColumn || "id";
      const keyIdx = headers.indexOf(keyCol);
      if (keyIdx === -1) return jsonOut({ ok: false, error: "Missing key column: " + keyCol });

      const keyToRow = {};
      for (let i = 1; i < values.length; i++) {
        const k = String(values[i][keyIdx] || "").trim();
        if (k) keyToRow[k] = i + 1;
      }

      let updated = 0;
      let appended = 0;
      for (const item of req.rows || []) {
        const k = String(item[keyCol] || "").trim();
        const rowData = headers.map((h) => (h in item ? item[h] : ""));
        if (k && keyToRow[k]) {
          sheet.getRange(keyToRow[k], 1, 1, headers.length).setValues([rowData]);
          updated++;
        } else {
          sheet.appendRow(rowData);
          appended++;
        }
      }
      return jsonOut({ ok: true, updated, appended });
    }

    return jsonOut({ ok: false, error: "Unknown action" });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  }
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
