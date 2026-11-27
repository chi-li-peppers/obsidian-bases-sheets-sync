import { requestUrl } from "obsidian";
import { RemoteSheetRow, SyncProfile } from "./types";

interface AppsScriptResponse {
  ok: boolean;
  error?: string;
  title?: string;
  sheet?: string;
  headers?: string[];
  rows?: RemoteSheetRow[];
  updated?: number;
  appended?: number;
}

async function callAppsScript(
  profile: SyncProfile,
  body: Record<string, unknown>
): Promise<AppsScriptResponse> {
  if (!profile.webAppUrl) {
    throw new Error("Google Apps Script Web App URL is not configured.");
  }

  const res = await requestUrl({
    url: profile.webAppUrl,
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token: profile.secretToken,
      sheetName: profile.sheetName || "Sheet1",
      ...body,
    }),
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`HTTP ${res.status} from Google Apps Script`);
  }

  const parsed = res.json as AppsScriptResponse;
  if (!parsed || !parsed.ok) {
    throw new Error(parsed?.error || "Unknown error from Google Apps Script");
  }
  return parsed;
}

export async function pingGoogleSheet(
  profile: SyncProfile
): Promise<{ title: string; sheet: string }> {
  const res = await callAppsScript(profile, { action: "ping" });
  return { title: res.title || "Spreadsheet", sheet: res.sheet || profile.sheetName };
}

export async function fetchSheetRows(
  profile: SyncProfile
): Promise<{ headers: string[]; rows: RemoteSheetRow[] }> {
  const res = await callAppsScript(profile, { action: "read" });
  return {
    headers: res.headers ?? [],
    rows: res.rows ?? [],
  };
}

export async function upsertSheetRows(
  profile: SyncProfile,
  rows: Record<string, string | number | boolean>[]
): Promise<{ updated: number; appended: number }> {
  if (rows.length === 0) return { updated: 0, appended: 0 };
  const res = await callAppsScript(profile, {
    action: "upsert",
    keyColumn: profile.keyColumn,
    rows,
  });
  return {
    updated: res.updated ?? 0,
    appended: res.appended ?? 0,
  };
}
