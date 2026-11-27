import assert from "assert";
import Module from "module";
import path from "path";
import { fileURLToPath } from "url";
import esbuild from "esbuild";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const fakeObsidian = {
  Plugin: class {},
  PluginSettingTab: class {},
  Setting: class {},
  Modal: class {},
  Notice: class {},
  TFile: class {},
  normalizePath: (p) => String(p).replace(/\/+/g, "/").replace(/^\/|\/$/g, ""),
  requestUrl: async () => ({ status: 200, json: { ok: true } }),
};

const origLoad = Module._load;
Module._load = function (req, ...rest) {
  return req === "obsidian" ? fakeObsidian : origLoad.call(this, req, ...rest);
};

const built = await esbuild.build({
  stdin: {
    contents: `
      export * from "./src/syncEngine.ts";
      export * from "./src/types.ts";
    `,
    resolveDir: path.join(__dirname, ".."),
    loader: "ts",
  },
  bundle: true,
  write: false,
  format: "cjs",
  external: ["obsidian"],
});

const realRequire = Module.createRequire(import.meta.url);
const customRequire = (id) => (id === "obsidian" ? fakeObsidian : realRequire(id));
const mod = { exports: {} };
new Function("require", "module", "exports", built.outputFiles[0].text)(
  customRequire,
  mod,
  mod.exports
);
const lib = mod.exports;

// --- Coercion & Serialization
assert.strictEqual(lib.coercePropertyValue("1,250", "number"), 1250);
assert.strictEqual(lib.coercePropertyValue("yes", "boolean"), true);
assert.strictEqual(lib.coercePropertyValue("false", "boolean"), false);
assert.deepStrictEqual(lib.coercePropertyValue("crm, vip, lead", "list"), [
  "crm",
  "vip",
  "lead",
]);
assert.strictEqual(lib.coercePropertyValue("2026-11-27T10:00:00Z", "date"), "2026-11-27");
assert.strictEqual(lib.serializeForSheet(["a", "b"], "list"), "a, b");
assert.strictEqual(lib.sanitizeNoteFilename('Acme: Corp / "VIP"?'), "Acme Corp VIP");

// --- Two-way Sync Plan
const profile = {
  ...lib.DEFAULT_PROFILE,
  conflictStrategy: "ask",
};

const localNotes = [
  {
    filePath: "CRM/Acme Corp.md",
    basename: "Acme Corp",
    frontmatter: {
      sheet_id: "101",
      title: "Acme Corp",
      status: "Active",
      amount: 5000,
      tags: ["enterprise", "saas"],
    },
  },
  {
    filePath: "CRM/Local Only.md",
    basename: "Local Only",
    frontmatter: {
      sheet_id: "102",
      title: "Local Only",
      status: "Lead",
      amount: 1200,
      tags: ["outbound"],
    },
  },
];

const remoteRows = [
  {
    rowIndex: 2,
    cells: {
      id: "101",
      Name: "Acme Corp",
      Status: "Won", // differs from Active
      Amount: 5000,
      Tags: "enterprise, saas",
    },
  },
  {
    rowIndex: 3,
    cells: {
      id: "103",
      Name: "Beta LLC",
      Status: "New",
      Amount: 3000,
      Tags: "inbound",
    },
  },
];

const planAsk = lib.computeSyncPlan(localNotes, remoteRows, profile, "two-way");
assert.strictEqual(planAsk.length, 3);

const conflictItem = planAsk.find((i) => i.key === "101");
assert.ok(conflictItem && conflictItem.action === "conflict");
assert.strictEqual(conflictItem.diffs.length, 1);
assert.strictEqual(conflictItem.diffs[0].propertyName, "status");

const createNoteItem = planAsk.find((i) => i.key === "103");
assert.ok(createNoteItem && createNoteItem.action === "create-note");
assert.strictEqual(createNoteItem.noteTitle, "Beta LLC");

const createRowItem = planAsk.find((i) => i.key === "102");
assert.ok(createRowItem && createRowItem.action === "create-row");

// --- Strategy: sheets-wins
const planSheetsWins = lib.computeSyncPlan(
  localNotes,
  remoteRows,
  { ...profile, conflictStrategy: "sheets-wins" },
  "two-way"
);
assert.strictEqual(
  planSheetsWins.find((i) => i.key === "101")?.action,
  "update-note"
);

// --- Payload builder
const payload = lib.buildSheetRowPayload(
  "102",
  "Local Only",
  localNotes[1].frontmatter,
  profile
);
assert.strictEqual(payload.id, "102");
assert.strictEqual(payload.Status, "Lead");
assert.strictEqual(payload.Amount, 1200);
assert.strictEqual(payload.Tags, "outbound");

console.log("Bases Sheets Sync tests passed!");
