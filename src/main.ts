import { Notice, Plugin, TFile, normalizePath } from "obsidian";
import { BasesSheetsSettingTab } from "./settings";
import { fetchSheetRows, upsertSheetRows } from "./sheetsClient";
import {
  buildSheetRowPayload,
  coercePropertyValue,
  computeSyncPlan,
} from "./syncEngine";
import { SyncPreviewModal } from "./syncModal";
import {
  BasesSheetsSettings,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  LocalNoteRecord,
  SyncPlanItem,
  SyncProfile,
} from "./types";

export default class BasesSheetsSyncPlugin extends Plugin {
  settings: BasesSheetsSettings = DEFAULT_SETTINGS;

  async onload(): Promise<void> {
    await this.loadSettings();

    this.addRibbonIcon("table", "Bases Sheets Sync (Preview)", () => {
      void this.runSync("two-way", true);
    });

    this.addCommand({
      id: "sync-two-way-preview",
      name: "Two-way sync with preview",
      callback: () => void this.runSync("two-way", true),
    });

    this.addCommand({
      id: "pull-from-google-sheets",
      name: "Pull rows from Google Sheets",
      callback: () => void this.runSync("pull", false),
    });

    this.addCommand({
      id: "push-to-google-sheets",
      name: "Push Base notes to Google Sheets",
      callback: () => void this.runSync("push", false),
    });

    this.addSettingTab(new BasesSheetsSettingTab(this.app, this));
  }

  getActiveProfile(): SyncProfile {
    const found = this.settings.profiles.find(
      (p) => p.id === this.settings.activeProfileId
    );
    if (found) return found;
    if (this.settings.profiles.length > 0) return this.settings.profiles[0];
    this.settings.profiles = [{ ...DEFAULT_PROFILE }];
    return this.settings.profiles[0];
  }

  private collectLocalNotes(profile: SyncProfile): LocalNoteRecord[] {
    const folderPrefix = profile.targetFolder
      ? normalizePath(profile.targetFolder) + "/"
      : "";
    const files = this.app.vault.getMarkdownFiles();
    const notes: LocalNoteRecord[] = [];

    for (const file of files) {
      if (folderPrefix && !file.path.startsWith(folderPrefix)) {
        continue;
      }
      const cache = this.app.metadataCache.getFileCache(file);
      notes.push({
        filePath: file.path,
        basename: file.basename,
        frontmatter: { ...(cache?.frontmatter ?? {}) },
      });
    }
    return notes;
  }

  async runSync(
    direction: "two-way" | "pull" | "push",
    showPreview: boolean
  ): Promise<void> {
    const profile = this.getActiveProfile();
    if (!profile.webAppUrl) {
      new Notice("Please configure your Google Apps Script Web App URL in settings.");
      return;
    }

    try {
      new Notice("Fetching Google Sheet rows...");
      const { rows } = await fetchSheetRows(profile);
      const localNotes = this.collectLocalNotes(profile);
      const plan = computeSyncPlan(localNotes, rows, profile, direction);

      if (showPreview) {
        new SyncPreviewModal(this.app, plan, async (resolvedPlan) => {
          await this.applyPlan(profile, resolvedPlan);
        }).open();
      } else {
        await this.applyPlan(profile, plan);
      }
    } catch (err) {
      new Notice(`Bases Sheets Sync failed: ${String(err)}`);
    }
  }

  private async ensureFolder(folderPath: string): Promise<void> {
    if (!folderPath) return;
    const parts = normalizePath(folderPath).split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) {
        await this.app.vault.createFolder(current);
      }
    }
  }

  private async applyPlan(profile: SyncProfile, plan: SyncPlanItem[]): Promise<void> {
    let notesCreated = 0;
    let notesUpdated = 0;
    const rowsToUpsert: Record<string, string | number | boolean>[] = [];

    if (profile.targetFolder) {
      await this.ensureFolder(profile.targetFolder);
    }

    for (const item of plan) {
      if (item.action === "skip" || item.action === "conflict") {
        continue;
      }

      if (item.action === "create-note" && item.remoteCells) {
        const baseFolder = profile.targetFolder ? normalizePath(profile.targetFolder) + "/" : "";
        const filePath = normalizePath(`${baseFolder}${item.noteTitle}.md`);
        const existing = this.app.vault.getAbstractFileByPath(filePath);
        const file =
          existing instanceof TFile
            ? existing
            : await this.app.vault.create(filePath, "");

        await this.app.fileManager.processFrontMatter(
          file,
          (fm: Record<string, unknown>) => {
            fm[profile.keyProperty] = item.key;
            for (const m of profile.mappings) {
              const val = coercePropertyValue(item.remoteCells?.[m.sheetColumn], m.type);
              if (val !== undefined) {
                fm[m.propertyName] = val;
              }
            }
          }
        );
        notesCreated++;
      } else if (item.action === "update-note" && item.filePath && item.remoteCells) {
        const file = this.app.vault.getAbstractFileByPath(item.filePath);
        if (file instanceof TFile) {
          await this.app.fileManager.processFrontMatter(
            file,
            (fm: Record<string, unknown>) => {
              fm[profile.keyProperty] = item.key;
              for (const m of profile.mappings) {
                const val = coercePropertyValue(item.remoteCells?.[m.sheetColumn], m.type);
                if (val !== undefined) {
                  fm[m.propertyName] = val;
                } else {
                  delete fm[m.propertyName];
                }
              }
            }
          );
          notesUpdated++;
        }
      } else if (
        (item.action === "create-row" || item.action === "update-row") &&
        item.localFrontmatter
      ) {
        rowsToUpsert.push(
          buildSheetRowPayload(item.key, item.noteTitle, item.localFrontmatter, profile)
        );
      }
    }

    const remoteResult = await upsertSheetRows(profile, rowsToUpsert);
    new Notice(
      `Sync complete: +${notesCreated} notes, ~${notesUpdated} notes, +${remoteResult.appended} rows, ~${remoteResult.updated} rows.`
    );
  }

  async loadSettings(): Promise<void> {
    const data = (await this.loadData()) as Partial<BasesSheetsSettings> | null;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, data);
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }
}
