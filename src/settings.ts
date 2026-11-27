import { App, Notice, PluginSettingTab, Setting, SettingDefinitionItem } from "obsidian";
import { GOOGLE_APPS_SCRIPT_TEMPLATE } from "./appsScriptTemplate";
import BasesSheetsSyncPlugin from "./main";
import { pingGoogleSheet } from "./sheetsClient";
import { ColumnType, ConflictStrategy, SyncProfile } from "./types";

type ProfileStringKey =
  | "webAppUrl"
  | "secretToken"
  | "sheetName"
  | "targetFolder"
  | "keyColumn"
  | "keyProperty"
  | "titleColumn"
  | "conflictStrategy";

export class BasesSheetsSettingTab extends PluginSettingTab {
  plugin: BasesSheetsSyncPlugin;

  constructor(app: App, plugin: BasesSheetsSyncPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  getControlValue(key: string): unknown {
    const profile = this.plugin.getActiveProfile();
    if (key in profile) {
      return profile[key as ProfileStringKey];
    }
    return undefined;
  }

  setControlValue(key: string, value: unknown): void {
    const profile = this.plugin.getActiveProfile();
    if (key === "conflictStrategy") {
      profile.conflictStrategy = value as ConflictStrategy;
    } else if (typeof value === "string" && key in profile) {
      (profile as unknown as Record<string, string>)[key] = value.trim();
    }
    void this.plugin.saveSettings();
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const profile = this.plugin.getActiveProfile();
    return [
      {
        type: "group",
        heading: "Google Sheets connection",
        items: [
          {
            name: "Copy Google Apps Script template",
            desc: "Copy the Web App script into Google Sheets → Extensions → Apps Script.",
            action: () => {
              void navigator.clipboard
                .writeText(GOOGLE_APPS_SCRIPT_TEMPLATE)
                .then(() => new Notice("Google Apps Script copied to clipboard!"));
            },
          },
          {
            name: "Web App URL",
            desc: "Deployed Google Apps Script Web App URL.",
            control: {
              type: "text",
              key: "webAppUrl",
              placeholder: "https://script.google.com/macros/s/.../exec",
              defaultValue: "",
            },
          },
          {
            name: "Secret token",
            desc: "Must match SECRET_TOKEN inside your Google Apps Script.",
            control: {
              type: "text",
              key: "secretToken",
              placeholder: "CHANGE_ME_TO_A_RANDOM_TOKEN",
              defaultValue: "",
            },
          },
          {
            name: "Test connection",
            desc: "Verify that Obsidian can reach your Google Sheet Web App.",
            action: () => {
              void pingGoogleSheet(profile)
                .then((info) =>
                  new Notice(`Connected to "${info.title}" (${info.sheet})`)
                )
                .catch((err) => new Notice(`Connection failed: ${String(err)}`));
            },
          },
        ],
      },
      {
        type: "group",
        heading: "Sync configuration",
        items: [
          {
            name: "Sheet tab name",
            desc: "Name of the tab inside your Google Spreadsheet.",
            control: {
              type: "text",
              key: "sheetName",
              placeholder: "Sheet1",
              defaultValue: "Sheet1",
            },
          },
          {
            name: "Target vault folder",
            desc: "Folder containing notes for this Base (leave empty for whole vault).",
            control: {
              type: "text",
              key: "targetFolder",
              placeholder: "CRM",
              defaultValue: "CRM",
            },
          },
          {
            name: "Key column",
            desc: "Sheet column name used to match rows to notes.",
            control: {
              type: "text",
              key: "keyColumn",
              placeholder: "id",
              defaultValue: "id",
            },
          },
          {
            name: "Key property",
            desc: "Frontmatter property used to match notes to rows.",
            control: {
              type: "text",
              key: "keyProperty",
              placeholder: "sheet_id",
              defaultValue: "sheet_id",
            },
          },
          {
            name: "Title column",
            desc: "Sheet column used for new note filenames.",
            control: {
              type: "text",
              key: "titleColumn",
              placeholder: "Name",
              defaultValue: "Name",
            },
          },
          {
            name: "Conflict strategy",
            desc: "How to handle rows modified in both vault and Google Sheets.",
            control: {
              type: "dropdown",
              key: "conflictStrategy",
              defaultValue: "ask",
              options: {
                ask: "Ask in Preview Modal",
                "sheets-wins": "Google Sheets wins",
                "obsidian-wins": "Vault notes win",
              },
            },
          },
        ],
      },
    ];
  }

  display(): void {
    this.renderSettings(this.plugin.getActiveProfile());
  }

  private renderSettings(profile: SyncProfile): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("Google Sheets connection").setHeading();

    new Setting(containerEl)
      .setName("Google Apps Script template")
      .setDesc(
        "Copy this script into Google Sheets → Extensions → Apps Script, then deploy as a Web App."
      )
      .addButton((btn) =>
        btn.setButtonText("Copy Apps Script").onClick(async () => {
          await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
          new Notice("Google Apps Script copied to clipboard!");
        })
      );

    new Setting(containerEl)
      .setName("Web App URL")
      .setDesc("Deployed Google Apps Script Web App URL.")
      .addText((text) =>
        text
          .setPlaceholder("https://script.google.com/macros/s/.../exec")
          .setValue(profile.webAppUrl)
          .onChange(async (value) => {
            profile.webAppUrl = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Secret token")
      .setDesc("Must match SECRET_TOKEN inside your Google Apps Script.")
      .addText((text) =>
        text
          .setPlaceholder("CHANGE_ME_TO_A_RANDOM_TOKEN")
          .setValue(profile.secretToken)
          .onChange(async (value) => {
            profile.secretToken = value.trim();
            await this.plugin.saveSettings();
          })
      )
      .addButton((btn) =>
        btn.setButtonText("Test Connection").onClick(async () => {
          try {
            const info = await pingGoogleSheet(profile);
            new Notice(`Connected to "${info.title}" (${info.sheet})`);
          } catch (err) {
            new Notice(`Connection failed: ${String(err)}`);
          }
        })
      );

    new Setting(containerEl)
      .setName("Sheet tab name")
      .setDesc("Name of the tab inside your Google Spreadsheet.")
      .addText((text) =>
        text
          .setPlaceholder("Sheet1")
          .setValue(profile.sheetName)
          .onChange(async (value) => {
            profile.sheetName = value.trim() || "Sheet1";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Target vault folder")
      .setDesc("Folder containing notes for this Base (leave empty for whole vault).")
      .addText((text) =>
        text
          .setPlaceholder("CRM")
          .setValue(profile.targetFolder)
          .onChange(async (value) => {
            profile.targetFolder = value.trim();
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Key column & property")
      .setDesc("Sheet column name and frontmatter property used to match rows to notes.")
      .addText((text) =>
        text
          .setPlaceholder("Sheet column (e.g. id)")
          .setValue(profile.keyColumn)
          .onChange(async (value) => {
            profile.keyColumn = value.trim() || "id";
            await this.plugin.saveSettings();
          })
      )
      .addText((text) =>
        text
          .setPlaceholder("Property (e.g. sheet_id)")
          .setValue(profile.keyProperty)
          .onChange(async (value) => {
            profile.keyProperty = value.trim() || "sheet_id";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Title column")
      .setDesc("Sheet column used for new note filenames.")
      .addText((text) =>
        text
          .setPlaceholder("Name")
          .setValue(profile.titleColumn)
          .onChange(async (value) => {
            profile.titleColumn = value.trim() || "Name";
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName("Conflict strategy")
      .setDesc("How to handle rows modified in both vault and Google Sheets.")
      .addDropdown((drop) =>
        drop
          .addOption("ask", "Ask in Preview Modal")
          .addOption("sheets-wins", "Google Sheets wins")
          .addOption("obsidian-wins", "Vault notes win")
          .setValue(profile.conflictStrategy)
          .onChange(async (value) => {
            profile.conflictStrategy = value as ConflictStrategy;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl).setName("Column mappings").setHeading();

    profile.mappings.forEach((m, index) => {
      new Setting(containerEl)
        .setName(`Mapping #${index + 1}`)
        .addText((text) =>
          text
            .setPlaceholder("Sheet column")
            .setValue(m.sheetColumn)
            .onChange(async (v) => {
              m.sheetColumn = v.trim();
              await this.plugin.saveSettings();
            })
        )
        .addText((text) =>
          text
            .setPlaceholder("Frontmatter property")
            .setValue(m.propertyName)
            .onChange(async (v) => {
              m.propertyName = v.trim();
              await this.plugin.saveSettings();
            })
        )
        .addDropdown((drop) =>
          drop
            .addOption("text", "text")
            .addOption("number", "number")
            .addOption("boolean", "boolean")
            .addOption("date", "date")
            .addOption("list", "list")
            .setValue(m.type)
            .onChange(async (v) => {
              m.type = v as ColumnType;
              await this.plugin.saveSettings();
            })
        )
        .addExtraButton((btn) =>
          btn
            .setIcon("trash")
            .setTooltip("Remove mapping")
            .onClick(async () => {
              profile.mappings.splice(index, 1);
              await this.plugin.saveSettings();
              this.renderSettings(profile);
            })
        );
    });

    new Setting(containerEl).addButton((btn) =>
      btn.setButtonText("+ Add Column Mapping").onClick(async () => {
        profile.mappings.push({
          sheetColumn: "Column",
          propertyName: "property",
          type: "text",
        });
        await this.plugin.saveSettings();
        this.renderSettings(profile);
      })
    );
  }
}
