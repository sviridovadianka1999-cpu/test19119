/**
 * Apps Script Web App для бронирований (Google Sheets).
 * Используется только для бронирований.
 */

const SPREADSHEET_ID = "1qKdCi5R0EwiP5QJsdquxx2IUL3u6V0Qi5ShkAVnn978";
const SHEET_NAME = "Лист1";
const SCRIPT_API_KEY = "change_me";

// Колонки:
// A datetime, B table, C name, D phone, E tgid, F guests, G comment, H deposit

function doGet(e) {
  const params = e?.parameter ?? {};
  const action = params.action || "";
  const key = params.key || "";

  if (key !== SCRIPT_API_KEY) {
    return json({ ok: false, error: "unauthorized" });
  }

  try {
    switch (action) {
      case "getByTgId":
        return handleGetByTgId(params);
      case "availability":
        return handleAvailability(params);
      case "create":
        return withLock(() => handleCreate(params));
      case "update":
        return withLock(() => handleUpdate(params));
      case "delete":
        return withLock(() => handleDelete(params));

      // admin actions
      case "adminListBookingsUpcoming":
        return handleAdminListBookingsUpcoming();
      case "adminUpdateBookingByTgId":
        return withLock(() => handleAdminUpdateBookingByTgId(params));
      case "adminDeleteBookingByTgId":
        return withLock(() => handleAdminDeleteBookingByTgId(params));

      default:
        return json({ ok: false, error: "invalid_payload" });
    }
  } catch (error) {
    return json({ ok: false, error: "invalid_payload", message: String(error) });
  }
}

function withLock(callback) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function getRowObject(row) {
  return {
    datetime: String(row[0] || ""),
    dateKey: normalizeDate(String(row[0] || "")),
    table: Number(row[1] || 0),
    name: String(row[2] || ""),
    phone: String(row[3] || ""),
    tgid: String(row[4] || "").trim(),
    guests: Number(row[5] || 1),
    comment: String(row[6] || ""),
    deposit: Number(row[7] || 0)
  };
}

function handleGetByTgId(params) {
  const tgid = String(params.tgid || "").trim();
  if (!tgid) return json({ ok: false, error: "invalid_payload" });

  const rows = getSheet().getDataRange().getValues();
  const found = rows.find((r, i) => i > 0 && String(r[4] || "").trim() === tgid);
  if (!found) return json({ ok: true, reservation: null });

  return json({ ok: true, reservation: getRowObject(found) });
}

function handleAvailability(params) {
  const datetime = String(params.datetime || "").trim();
  if (!datetime) return json({ ok: false, error: "invalid_payload" });

  const dateKey = normalizeDate(datetime);
  const rows = getSheet().getDataRange().getValues();
  const busyTables = [];

  rows.forEach((row, index) => {
    if (index === 0) return;
    if (normalizeDate(String(row[0] || "")) === dateKey) {
      busyTables.push(Number(row[1]));
    }
  });

  return json({ ok: true, dateKey, busyTables });
}

function parsePayload(params) {
  const datetime = String(params.datetime || "").trim();
  const table = Number(params.table);
  const name = String(params.name || "").trim();
  const phone = String(params.phone || "").trim();
  const tgid = String(params.tgid || "").trim();
  const guests = Number(params.guests);
  const comment = String(params.comment || "").trim();
  const depositRaw = params.deposit;
  const deposit = depositRaw == null || depositRaw === "" ? 0 : Number(depositRaw);

  if (!datetime || !table || !name || !phone || !tgid || !Number.isFinite(guests) || guests < 1) {
    return null;
  }
  if (!Number.isFinite(deposit) || deposit < 0) return null;

  return { datetime, table, name, phone, tgid, guests, comment, deposit };
}

function handleCreate(params) {
  const payload = parsePayload(params);
  if (!payload) return json({ ok: false, error: "invalid_payload" });

  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();
  const dateKey = normalizeDate(payload.datetime);

  if (rows.some((row, i) => i > 0 && String(row[4] || "").trim() === payload.tgid)) {
    return json({ ok: false, error: "already_booked" });
  }

  if (rows.some((row, i) => i > 0 && normalizeDate(String(row[0] || "")) === dateKey && Number(row[1]) === payload.table)) {
    return json({ ok: false, error: "table_busy" });
  }

  sheet.appendRow([
    payload.datetime,
    payload.table,
    payload.name,
    payload.phone,
    payload.tgid,
    payload.guests,
    payload.comment,
    payload.deposit
  ]);
  return json({ ok: true });
}

function handleUpdate(params) {
  const payload = parsePayload(params);
  if (!payload) return json({ ok: false, error: "invalid_payload" });

  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();
  const rowIndex = rows.findIndex((row, i) => i > 0 && String(row[4] || "").trim() === payload.tgid);
  if (rowIndex === -1) return json({ ok: false, error: "not_found" });

  const dateKey = normalizeDate(payload.datetime);
  const conflict = rows.some((row, i) => {
    if (i === 0 || i === rowIndex) return false;
    return normalizeDate(String(row[0] || "")) === dateKey && Number(row[1]) === payload.table;
  });

  if (conflict) return json({ ok: false, error: "table_busy" });

  sheet.getRange(rowIndex + 1, 1, 1, 8).setValues([
    [
      payload.datetime,
      payload.table,
      payload.name,
      payload.phone,
      payload.tgid,
      payload.guests,
      payload.comment,
      payload.deposit
    ]
  ]);
  return json({ ok: true });
}

function handleDelete(params) {
  const tgid = String(params.tgid || "").trim();
  if (!tgid) return json({ ok: false, error: "invalid_payload" });

  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();
  const rowIndex = rows.findIndex((row, i) => i > 0 && String(row[4] || "").trim() === tgid);
  if (rowIndex === -1) return json({ ok: false, error: "not_found" });

  sheet.deleteRow(rowIndex + 1);
  return json({ ok: true });
}

function handleAdminListBookingsUpcoming() {
  const rows = getSheet().getDataRange().getValues();
  const tz = Session.getScriptTimeZone();
  const today = new Date();
  const todayKey = Utilities.formatDate(today, tz, "yyyyMMdd");

  const bookings = [];
  rows.forEach((row, index) => {
    if (index === 0) return;
    const obj = getRowObject(row);
    if (!obj.tgid || !obj.datetime) return;
    const dateObj = parseDateTimeValue(obj.datetime);
    if (!dateObj) return;
    const rowKey = Utilities.formatDate(dateObj, tz, "yyyyMMdd");
    if (rowKey >= todayKey) bookings.push(obj);
  });

  bookings.sort((a, b) => {
    const da = parseDateTimeValue(a.datetime)?.getTime() || 0;
    const db = parseDateTimeValue(b.datetime)?.getTime() || 0;
    return da - db;
  });

  return json({ ok: true, bookings });
}

function handleAdminUpdateBookingByTgId(params) {
  const tgid = String(params.tgid || "").trim();
  if (!tgid) return json({ ok: false, error: "invalid_payload" });

  let patch = {};
  try {
    patch = JSON.parse(String(params.patch || "{}"));
  } catch (_e) {
    return json({ ok: false, error: "invalid_payload" });
  }

  if (!patch || typeof patch !== "object" || Object.keys(patch).length === 0) {
    return json({ ok: false, error: "invalid_payload" });
  }

  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();
  const rowIndex = rows.findIndex((row, i) => i > 0 && String(row[4] || "").trim() === tgid);
  if (rowIndex === -1) return json({ ok: false, error: "not_found" });

  const current = getRowObject(rows[rowIndex]);
  const next = {
    datetime: patch.datetime != null ? String(patch.datetime).trim() : current.datetime,
    table: patch.table != null ? Number(patch.table) : current.table,
    name: patch.name != null ? String(patch.name).trim() : current.name,
    phone: patch.phone != null ? String(patch.phone).trim() : current.phone,
    tgid: current.tgid,
    guests: patch.guests != null ? Number(patch.guests) : current.guests,
    comment: patch.comment != null ? String(patch.comment) : current.comment,
    deposit: patch.deposit != null ? Number(patch.deposit) : current.deposit
  };

  if (!next.datetime || !next.table || !next.name || !next.phone || !next.tgid || !next.guests) {
    return json({ ok: false, error: "invalid_payload" });
  }

  const dateKey = normalizeDate(next.datetime);
  const conflict = rows.some((row, i) => {
    if (i === 0 || i === rowIndex) return false;
    return normalizeDate(String(row[0] || "")) === dateKey && Number(row[1]) === next.table;
  });

  if (conflict) return json({ ok: false, error: "table_busy" });

  sheet.getRange(rowIndex + 1, 1, 1, 8).setValues([
    [next.datetime, next.table, next.name, next.phone, next.tgid, next.guests, next.comment, next.deposit]
  ]);

  return json({ ok: true });
}

function handleAdminDeleteBookingByTgId(params) {
  const tgid = String(params.tgid || "").trim();
  if (!tgid) return json({ ok: false, error: "invalid_payload" });

  const sheet = getSheet();
  const rows = sheet.getDataRange().getValues();
  const rowIndex = rows.findIndex((row, i) => i > 0 && String(row[4] || "").trim() === tgid);
  if (rowIndex === -1) return json({ ok: false, error: "not_found" });

  sheet.deleteRow(rowIndex + 1);
  return json({ ok: true });
}

function normalizeDate(value) {
  if (!value) return "";
  const trimmed = String(value).trim();

  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;

  const dmMatch = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (dmMatch) return `${dmMatch[1]}.${dmMatch[2]}.${dmMatch[3]}`;

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const day = String(parsed.getDate()).padStart(2, "0");
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const year = parsed.getFullYear();
    return `${day}.${month}.${year}`;
  }

  return trimmed;
}

function parseDateTimeValue(value) {
  if (!value) return null;
  const str = String(value).trim();

  const dm = str.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (dm) {
    const [, day, month, year, hh = "00", mm = "00", ss = "00"] = dm;
    return new Date(Number(year), Number(month) - 1, Number(day), Number(hh), Number(mm), Number(ss));
  }

  const iso = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (iso) {
    const [, year, month, day, hh = "00", mm = "00", ss = "00"] = iso;
    return new Date(Number(year), Number(month) - 1, Number(day), Number(hh), Number(mm), Number(ss));
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getSheet() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error(`Sheet not found: ${SHEET_NAME}`);
  return sheet;
}

function json(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
