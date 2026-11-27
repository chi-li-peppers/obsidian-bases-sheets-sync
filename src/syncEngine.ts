import {
  ColumnMapping,
  ColumnType,
  FieldDiff,
  LocalNoteRecord,
  RemoteSheetRow,
  SyncPlanItem,
  SyncProfile,
} from "./types";

export function sanitizeNoteFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || "Untitled Row";
}

export function coercePropertyValue(raw: unknown, type: ColumnType): unknown {
  if (raw === null || raw === undefined) return undefined;

  if (type === "number") {
    if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined;
    const str = String(raw).trim();
    if (!str) return undefined;
    const num = Number(str.replace(/,/g, ""));
    return Number.isFinite(num) ? num : str;
  }

  if (type === "boolean") {
    if (typeof raw === "boolean") return raw;
    const str = String(raw).trim().toLowerCase();
    if (str === "true" || str === "yes" || str === "1") return true;
    if (str === "false" || str === "no" || str === "0") return false;
    return undefined;
  }

  if (type === "list") {
    if (Array.isArray(raw)) {
      return raw.map((item) => String(item).trim()).filter(Boolean);
    }
    const str = String(raw).trim();
    if (!str) return [];
    return str
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }

  if (type === "date") {
    const str = String(raw).trim();
    if (!str) return undefined;
    const isoMatch = str.match(/^(\d{4}-\d{2}-\d{2})/);
    return isoMatch ? isoMatch[1] : str;
  }

  const str = String(raw).trim();
  return str === "" ? undefined : str;
}

export function serializeForSheet(val: unknown, type: ColumnType): string | number | boolean {
  if (val === null || val === undefined) return "";
  if (type === "list") {
    return Array.isArray(val) ? val.map(String).join(", ") : String(val);
  }
  if (type === "boolean") {
    return Boolean(val);
  }
  if (type === "number" && typeof val === "number") {
    return val;
  }
  return String(val);
}

function valuesEqual(a: unknown, b: unknown, type: ColumnType): boolean {
  const normA = coercePropertyValue(a, type);
  const normB = coercePropertyValue(b, type);

  if (type === "list") {
    const arrA = Array.isArray(normA) ? normA : [];
    const arrB = Array.isArray(normB) ? normB : [];
    if (arrA.length !== arrB.length) return false;
    return arrA.every((v, i) => v === arrB[i]);
  }

  return (normA ?? "") === (normB ?? "");
}

function computeDiffs(
  localFm: Record<string, unknown>,
  remoteCells: Record<string, unknown>,
  mappings: ColumnMapping[]
): FieldDiff[] {
  const diffs: FieldDiff[] = [];
  for (const m of mappings) {
    const localVal = localFm[m.propertyName];
    const remoteVal = coercePropertyValue(remoteCells[m.sheetColumn], m.type);
    if (!valuesEqual(localVal, remoteVal, m.type)) {
      diffs.push({
        propertyName: m.propertyName,
        sheetColumn: m.sheetColumn,
        type: m.type,
        localValue: localVal,
        remoteValue: remoteVal,
      });
    }
  }
  return diffs;
}

export function computeSyncPlan(
  localNotes: LocalNoteRecord[],
  remoteRows: RemoteSheetRow[],
  profile: SyncProfile,
  direction: "two-way" | "pull" | "push" = "two-way"
): SyncPlanItem[] {
  const plan: SyncPlanItem[] = [];
  const byKey = new Map<string, LocalNoteRecord>();
  const byTitle = new Map<string, LocalNoteRecord>();

  for (const note of localNotes) {
    const keyVal = note.frontmatter[profile.keyProperty];
    if (keyVal !== undefined && keyVal !== null && String(keyVal).trim() !== "") {
      byKey.set(String(keyVal).trim(), note);
    }
    byTitle.set(note.basename.toLowerCase(), note);
  }

  const matchedPaths = new Set<string>();

  for (const row of remoteRows) {
    const rawKey = row.cells[profile.keyColumn];
    const key = rawKey !== undefined && rawKey !== null ? String(rawKey).trim() : "";
    const rawTitle = row.cells[profile.titleColumn];
    const noteTitle = sanitizeNoteFilename(
      rawTitle !== undefined && rawTitle !== null && String(rawTitle).trim() !== ""
        ? String(rawTitle)
        : key || `Row ${row.rowIndex}`
    );

    const matched =
      (key && byKey.get(key)) || byTitle.get(noteTitle.toLowerCase()) || undefined;

    if (!matched) {
      if (direction === "push") continue;
      plan.push({
        action: "create-note",
        key: key || `row-${row.rowIndex}`,
        noteTitle,
        rowIndex: row.rowIndex,
        remoteCells: row.cells,
        diffs: [],
      });
      continue;
    }

    matchedPaths.add(matched.filePath);
    const diffs = computeDiffs(matched.frontmatter, row.cells, profile.mappings);
    if (diffs.length === 0) {
      continue;
    }

    const action =
      direction === "pull" || profile.conflictStrategy === "sheets-wins"
        ? "update-note"
        : direction === "push" || profile.conflictStrategy === "obsidian-wins"
          ? "update-row"
          : "conflict";

    plan.push({
      action,
      key: key || matched.basename,
      noteTitle: matched.basename,
      filePath: matched.filePath,
      rowIndex: row.rowIndex,
      remoteCells: row.cells,
      localFrontmatter: matched.frontmatter,
      diffs,
    });
  }

  if (direction !== "pull") {
    for (const note of localNotes) {
      if (matchedPaths.has(note.filePath)) continue;
      const keyVal = note.frontmatter[profile.keyProperty];
      const key =
        keyVal !== undefined && keyVal !== null && String(keyVal).trim() !== ""
          ? String(keyVal).trim()
          : note.basename;

      plan.push({
        action: "create-row",
        key,
        noteTitle: note.basename,
        filePath: note.filePath,
        localFrontmatter: note.frontmatter,
        diffs: [],
      });
    }
  }

  return plan;
}

export function buildSheetRowPayload(
  key: string,
  noteTitle: string,
  frontmatter: Record<string, unknown>,
  profile: SyncProfile
): Record<string, string | number | boolean> {
  const payload: Record<string, string | number | boolean> = {
    [profile.keyColumn]: key,
  };
  if (profile.titleColumn && !(profile.titleColumn in payload)) {
    payload[profile.titleColumn] = noteTitle;
  }
  for (const m of profile.mappings) {
    payload[m.sheetColumn] = serializeForSheet(frontmatter[m.propertyName], m.type);
  }
  return payload;
}
