import { App, Notice, PluginSettingTab, Setting } from "obsidian";
import { GOOGLE_APPS_SCRIPT_TEMPLATE } from "./appsScriptTemplate";
import BasesSheetsSyncPlugin from "./main";
import { pingGoogleSheet } from "./sheetsClient";
import { ColumnType, ConflictStrategy } from "./types";

export class BasesSheetsSettingTab extends PluginSettingTab {
  plugin: BasesSheetsSyncPlugin;

  constructor(app: App, plugin: BasesSheetsSyncPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl).setName("Bases Sheets Sync").setHeading();

    const profile = this.plugin.getActiveProfile();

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
      .setDesc("How to handle rows modified in both Obsidian and Google Sheets.")
      .addDropdown((drop) =>
        drop
          .addOption("ask", "Ask in Preview Modal")
          .addOption("sheets-wins", "Google Sheets wins")
          .addOption("obsidian-wins", "Obsidian wins")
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
              this.display();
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
        this.display();
      })
    );
  }
}
