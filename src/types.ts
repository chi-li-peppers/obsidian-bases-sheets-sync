export type ColumnType = "text" | "number" | "boolean" | "date" | "list";

export type ConflictStrategy = "ask" | "obsidian-wins" | "sheets-wins";

export interface ColumnMapping {
  sheetColumn: string;
  propertyName: string;
  type: ColumnType;
}

export interface SyncProfile {
  id: string;
  name: string;
  targetFolder: string;
  webAppUrl: string;
  secretToken: string;
  sheetName: string;
  keyColumn: string;
  keyProperty: string;
  titleColumn: string;
  conflictStrategy: ConflictStrategy;
  mappings: ColumnMapping[];
}

export interface BasesSheetsSettings {
  activeProfileId: string;
  profiles: SyncProfile[];
}

export interface LocalNoteRecord {
  filePath: string;
  basename: string;
  frontmatter: Record<string, unknown>;
}

export interface RemoteSheetRow {
  rowIndex: number;
  cells: Record<string, unknown>;
}

export interface FieldDiff {
  propertyName: string;
  sheetColumn: string;
  type: ColumnType;
  localValue: unknown;
  remoteValue: unknown;
}

export type SyncAction =
  | "create-note"
  | "update-note"
  | "create-row"
  | "update-row"
  | "conflict"
  | "skip";

export interface SyncPlanItem {
  action: SyncAction;
  key: string;
  noteTitle: string;
  filePath?: string;
  rowIndex?: number;
  remoteCells?: Record<string, unknown>;
  localFrontmatter?: Record<string, unknown>;
  diffs: FieldDiff[];
}

export const DEFAULT_PROFILE: SyncProfile = {
  id: "default",
  name: "Default Base ↔ Sheet",
  targetFolder: "CRM",
  webAppUrl: "",
  secretToken: "",
  sheetName: "Sheet1",
  keyColumn: "id",
  keyProperty: "sheet_id",
  titleColumn: "Name",
  conflictStrategy: "ask",
  mappings: [
    { sheetColumn: "Name", propertyName: "title", type: "text" },
    { sheetColumn: "Status", propertyName: "status", type: "text" },
    { sheetColumn: "Amount", propertyName: "amount", type: "number" },
    { sheetColumn: "Tags", propertyName: "tags", type: "list" },
  ],
};

export const DEFAULT_SETTINGS: BasesSheetsSettings = {
  activeProfileId: "default",
  profiles: [DEFAULT_PROFILE],
};
