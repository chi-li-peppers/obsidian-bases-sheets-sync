import { App, Modal } from "obsidian";
import { SyncPlanItem } from "./types";

export class SyncPreviewModal extends Modal {
  private plan: SyncPlanItem[];
  private onConfirm: (resolvedPlan: SyncPlanItem[]) => Promise<void>;

  constructor(
    app: App,
    plan: SyncPlanItem[],
    onConfirm: (resolvedPlan: SyncPlanItem[]) => Promise<void>
  ) {
    super(app);
    this.plan = plan.map((item) => ({ ...item }));
    this.onConfirm = onConfirm;
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("bss-modal");

    contentEl.createEl("h2", { text: "Bases Sheets Sync — Preview" });

    if (this.plan.length === 0) {
      contentEl.createDiv({
        text: "Everything is already in sync. No changes detected.",
        cls: "bss-muted",
      });
      const closeBtn = contentEl.createEl("button", { text: "Close", cls: "mod-cta" });
      closeBtn.addEventListener("click", () => this.close());
      return;
    }

    const counts = {
      createNote: this.plan.filter((i) => i.action === "create-note").length,
      updateNote: this.plan.filter((i) => i.action === "update-note").length,
      createRow: this.plan.filter((i) => i.action === "create-row").length,
      updateRow: this.plan.filter((i) => i.action === "update-row").length,
      conflict: this.plan.filter((i) => i.action === "conflict").length,
    };

    const summary = contentEl.createDiv({ cls: "bss-summary" });
    summary.setText(
      `Create notes: ${counts.createNote} · Update notes: ${counts.updateNote} · Create rows: ${counts.createRow} · Update rows: ${counts.updateRow} · Conflicts: ${counts.conflict}`
    );

    const listEl = contentEl.createDiv({ cls: "bss-plan-list" });
    for (const item of this.plan) {
      const rowEl = listEl.createDiv({ cls: `bss-plan-item is-${item.action}` });
      const head = rowEl.createDiv({ cls: "bss-plan-head" });
      head.createSpan({ text: item.noteTitle, cls: "bss-plan-title" });
      const badge = head.createSpan({ text: item.action, cls: "bss-badge" });

      if (item.diffs.length > 0) {
        const diffList = rowEl.createDiv({ cls: "bss-diff-list" });
        for (const d of item.diffs) {
          diffList.createDiv({
            text: `${d.propertyName}: "${String(d.localValue ?? "")}" ↔ "${String(d.remoteValue ?? "")}"`,
            cls: "bss-diff-line",
          });
        }
      }

      if (item.action === "conflict") {
        const controls = rowEl.createDiv({ cls: "bss-conflict-controls" });
        const useSheetBtn = controls.createEl("button", { text: "Use Sheet" });
        const useObsBtn = controls.createEl("button", { text: "Use Obsidian" });
        const skipBtn = controls.createEl("button", { text: "Skip" });

        const setChoice = (next: "update-note" | "update-row" | "skip") => {
          item.action = next;
          badge.setText(next);
          rowEl.className = `bss-plan-item is-${next}`;
        };

        useSheetBtn.addEventListener("click", () => setChoice("update-note"));
        useObsBtn.addEventListener("click", () => setChoice("update-row"));
        skipBtn.addEventListener("click", () => setChoice("skip"));
      }
    }

    const footer = contentEl.createDiv({ cls: "bss-footer" });
    const cancelBtn = footer.createEl("button", { text: "Cancel" });
    cancelBtn.addEventListener("click", () => this.close());

    const runBtn = footer.createEl("button", { text: "Apply Sync", cls: "mod-cta" });
    runBtn.addEventListener("click", () => {
      void (async () => {
        runBtn.disabled = true;
        runBtn.setText("Syncing...");
        await this.onConfirm(this.plan);
        this.close();
      })();
    });
  }
}
