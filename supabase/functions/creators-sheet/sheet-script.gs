// KYNX Influence Hub · sends this sheet's creators and campaigns to the website (Supabase function "creators-sheet").
// Paste into the "KYNX Creator's Information and Campaigns" sheet: Extensions > Apps Script, replace Code.gs, Save.
// Then Project Settings > Script properties: KYNX_SYNC_URL (the function's URL) and KYNX_SHEET_KEY (the same secret
// as on the function). Run setup() once from the editor and approve access: it syncs every hour from then on.
// Only the columns listed below leave the sheet. Phones, addresses, birthdays, bank details, rates, money and SI/TIN stay here.

var TABS = {
  "KYNX Exclusive Creators": "roster",
  "KYNX Non Exclusive Creators": "roster",
  "Exclusive Tracker without SI from KYNX": "tracker",
  "Exclusive Tracker with SI from KYNX": "tracker",
  "Non-Exclusive Tracker without SI from KYNX": "tracker",
  "Non-Exclusive Tracker with SI from KYNX": "tracker"
};
var FIRST = { roster: "Creator's Full Name", tracker: "Project Date" };
var COLUMNS = {
  roster: ["Creator's Full Name", "TikTok Link", "Instagram Link", "Facebook Link", "Content Niche Select All", "Talent Manager"],
  tracker: ["Project Date", "Creator Name", "Creator", "Posted link", "Brand", "Campaign", "Deal Status"]
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu("KYNX").addItem("Sync to website now", "syncNow").addToUi();
}

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === "syncToWebsite") ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger("syncToWebsite").timeBased().everyHours(1).create();
  return syncToWebsite();
}

function syncNow() {
  var result = syncToWebsite();
  var lines = result.ok
    ? ["Synced " + result.creators + " creators (" + result.exclusive + " exclusive, " + result.nonExclusive + " non-exclusive).",
       result.campaigns + " campaigns: " + result.ongoing + " ongoing, " + result.past + " past."]
    : ["Sync failed: " + result.error];
  var missing = Object.keys(result.unmatched || {});
  if (missing.length) lines.push("", "Tracker names not matched to one creator (left out): " + missing.join(", "));
  if ((result.withoutTikTokLink || []).length) lines.push("", "No TikTok profile link: " + result.withoutTikTokLink.join(", "));
  SpreadsheetApp.getUi().alert(lines.join("\n"));
}

function syncToWebsite() {
  var props = PropertiesService.getScriptProperties();
  var url = props.getProperty("KYNX_SYNC_URL");
  var key = props.getProperty("KYNX_SHEET_KEY");
  if (!url || !key) return { ok: false, error: "Add KYNX_SYNC_URL and KYNX_SHEET_KEY under Project Settings > Script properties." };
  var tabs = {};
  Object.keys(TABS).forEach(function (name) {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
    if (sheet) tabs[name] = readTab(sheet, TABS[name]);
  });
  var response = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({ key: key, tabs: tabs }),
    muteHttpExceptions: true
  });
  var result;
  try {
    result = JSON.parse(response.getContentText());
  } catch (err) {
    result = { ok: false, error: "The website answered " + response.getResponseCode() + "." };
  }
  console.log(JSON.stringify(result));
  return result;
}

function clean(value) {
  // Curly apostrophes (Creator’s) read as straight ones, so header names match.
  return String(value === null || value === undefined ? "" : value).replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
}

function cell(value) {
  if (value instanceof Date) return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  return clean(value);
}

// Rows under each header row, with only the allowed columns. A title row (one cell, under the first column) becomes
// { section }: the Exclusive tab has a second "Non - Exclusive Creators" table under such a title.
function readTab(sheet, kind) {
  var out = [];
  var header = null;
  sheet.getDataRange().getValues().forEach(function (row) {
    var cells = row.map(clean);
    var filled = cells.filter(function (c) { return c; });
    if (!filled.length) return;
    var start = cells.indexOf(FIRST[kind]);
    if (start >= 0) {
      header = [];
      cells.forEach(function (name, i) { if (i >= start && name) header.push([i, name]); });
      return;
    }
    if (!header) return;
    var others = header.slice(1).some(function (h) { return cells[h[0]]; });
    if (filled.length === 1 && cells[header[0][0]] === filled[0] && !others) {
      out.push({ section: filled[0] });
      return;
    }
    var kept = {};
    var any = false;
    header.forEach(function (h) {
      if (COLUMNS[kind].indexOf(h[1]) < 0) return;
      var value = cell(row[h[0]]);
      if (value) {
        kept[h[1]] = value;
        any = true;
      }
    });
    if (any) out.push({ cells: kept });
  });
  return out;
}
