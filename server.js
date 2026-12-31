"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const initSqlJs = require("sql.js");
require("dotenv").config({ quiet: true });

const app = express();
const port = process.env.PORT === undefined ? 3000 : Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
const databasePath = path.resolve(process.env.DATABASE_PATH || "./database.db");
const cookieName = "period_tracker_session";
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;
if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
  throw new Error("SESSION_SECRET must be set in production.");
}
const sessionSecret = process.env.SESSION_SECRET
  ? Buffer.from(process.env.SESSION_SECRET)
  : crypto.randomBytes(32);
if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}
const FLOWS = new Set(["Light", "Medium", "Heavy"]);
const FLOW_INTENSITIES = new Set(["Light", "Medium", "Heavy", "Spotting"]);
const PAIN_LEVELS = new Set(["None", "Mild", "Moderate", "Severe"]);
const SYMPTOMS = new Set([
  "Cramps", "Fatigue", "Headache", "Mood Swings", "Back Pain", "Spotting", "Bloating"
]);
const RECOVERY_QUESTIONS = [
  "What is your mother's birthplace?",
  "What was your first pet's name?",
  "What is your favourite food?"
];
const CATEGORIES = [
  "Pads",
  "Tampons",
  "Menstrual Cup",
  "Pain Relief",
  "Doctor Visits",
  "Medicines",
  "Nutrition/Supplements",
  "Sanitary Pads",
  "Menstrual Cup / Tampons",
  "Pain Relief / Medicines",
  "Doctor Consultation",
  "Lab Tests / Scans",
  "Diet / Supplements",
  "Hygiene / Intimate Care",
  "Other"
];

let database;
let server;
let startupComplete = false;
let shutdownRequested = false;
const recoveryFailures = new Map();
const recoveryFailureWindowMs = 15 * 60 * 1000;
const recoveryFailureLimit = 5;

function persistDatabase() {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const temporaryPath = `${databasePath}.tmp`;
  fs.writeFileSync(temporaryPath, Buffer.from(database.export()));
  fs.renameSync(temporaryPath, databasePath);
}

function all(sql, parameters = []) {
  const statement = database.prepare(sql);
  try {
    statement.bind(parameters);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally {
    statement.free();
  }
}

function get(sql, parameters = []) {
  return all(sql, parameters)[0];
}

function run(sql, parameters = []) {
  database.run(sql, parameters);
  const changes = database.getRowsModified();
  const lastInsertRowid = get("SELECT last_insert_rowid() AS id").id;
  return { lastInsertRowid, changes };
}

function tableExists(name) {
  return Boolean(get("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [name]));
}

function columnsFor(table) {
  return all(`PRAGMA table_info(${table})`).map((column) => column.name);
}

function createExpenseEntriesTable() {
  database.run(`
    CREATE TABLE IF NOT EXISTS expense_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      expense_date TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN (
        'Sanitary Pads',
        'Pads',
        'Tampons',
        'Menstrual Cup',
        'Pain Relief',
        'Doctor Visits',
        'Medicines',
        'Nutrition/Supplements',
        'Menstrual Cup / Tampons',
        'Pain Relief / Medicines',
        'Doctor Consultation',
        'Lab Tests / Scans',
        'Diet / Supplements',
        'Hygiene / Intimate Care',
        'Other'
      )),
      amount REAL NOT NULL CHECK (amount > 0),
      notes TEXT NOT NULL DEFAULT '',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function createSymptomLogsTable() {
  database.run(`
    CREATE TABLE IF NOT EXISTS symptom_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      log_date TEXT NOT NULL,
      pain_level TEXT NOT NULL CHECK (pain_level IN ('None', 'Mild', 'Moderate', 'Severe')),
      symptoms TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, log_date)
    )
  `);
}

function createDailyLogsTable() {
  database.run(`
    CREATE TABLE IF NOT EXISTS daily_logs (
      user_id INTEGER NOT NULL REFERENCES users(id),
      log_date TEXT NOT NULL,
      mood TEXT NOT NULL DEFAULT '',
      energy_level INTEGER,
      pain_level INTEGER NOT NULL DEFAULT 0,
      water_glasses INTEGER NOT NULL DEFAULT 0,
      sleep_hours REAL,
      symptoms TEXT NOT NULL DEFAULT '[]',
      medication_taken INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      flow_intensity TEXT NOT NULL DEFAULT '',
      period_end_date TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, log_date)
    )
  `);
}

function createSelfCareTable() {
  database.run(`
    CREATE TABLE IF NOT EXISTS self_care_logs (
      user_id INTEGER NOT NULL REFERENCES users(id),
      log_date TEXT NOT NULL,
      checklist TEXT NOT NULL DEFAULT '[]',
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, log_date)
    )
  `);
}

function createUserSettingsTable() {
  database.run(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id INTEGER NOT NULL REFERENCES users(id),
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (user_id, key)
    )
  `);
}

function createSchemaMigrationsTable() {
  database.run("CREATE TABLE IF NOT EXISTS schema_migrations (migration_key TEXT PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)");
}

function migrateDatabase() {
  database.run("PRAGMA foreign_keys = ON");
  database.run("BEGIN TRANSACTION");
  try {
    database.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE IF NOT EXISTS cycles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        start_date TEXT NOT NULL,
        flow TEXT NOT NULL CHECK (flow IN ('Light', 'Medium', 'Heavy')),
        notes TEXT NOT NULL DEFAULT '',
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        user_id INTEGER REFERENCES users(id)
      );
    `);

    const userColumns = new Set(columnsFor("users"));
    if (!userColumns.has("recovery_question")) {
      database.run("ALTER TABLE users ADD COLUMN recovery_question TEXT");
    }
    if (!userColumns.has("recovery_answer_hash")) {
      database.run("ALTER TABLE users ADD COLUMN recovery_answer_hash TEXT");
    }

    if (!columnsFor("cycles").includes("user_id")) {
      database.run("ALTER TABLE cycles ADD COLUMN user_id INTEGER REFERENCES users(id)");
    }
    const cycleColumns = new Set(columnsFor("cycles"));
    if (!cycleColumns.has("duration_days")) {
      database.run("ALTER TABLE cycles ADD COLUMN duration_days INTEGER");
    }
    if (!cycleColumns.has("pain_level")) {
      database.run("ALTER TABLE cycles ADD COLUMN pain_level TEXT");
    }
    if (!cycleColumns.has("symptoms")) {
      database.run("ALTER TABLE cycles ADD COLUMN symptoms TEXT NOT NULL DEFAULT '[]'");
    }
    if (!cycleColumns.has("end_date")) {
      database.run("ALTER TABLE cycles ADD COLUMN end_date TEXT");
    }

    createExpenseEntriesTable();
    createUserSettingsTable();
    createSchemaMigrationsTable();
    const copiedLegacyData = Boolean(get(
      "SELECT migration_key FROM schema_migrations WHERE migration_key = ?",
      ["copy_legacy_expenses_and_settings"]
    ));
    if (!copiedLegacyData && tableExists("expenses")) {
      const expenseColumns = new Set(columnsFor("expenses"));
      if (["id", "expense_date", "category", "amount"].every((column) => expenseColumns.has(column))) {
        const userId = expenseColumns.has("user_id")
          ? "CASE WHEN EXISTS (SELECT 1 FROM users WHERE users.id = expenses.user_id) THEN expenses.user_id ELSE NULL END"
          : "NULL";
        const notes = expenseColumns.has("notes") ? "COALESCE(notes, '')" : "''";
        const createdAt = expenseColumns.has("created_at") ? "COALESCE(created_at, CURRENT_TIMESTAMP)" : "CURRENT_TIMESTAMP";
        database.run(`
          INSERT OR IGNORE INTO expense_entries (id, user_id, expense_date, category, amount, notes, created_at)
          SELECT id, ${userId}, expense_date,
            CASE category
              WHEN 'Pads' THEN 'Pads'
              WHEN 'Tampons' THEN 'Tampons'
              WHEN 'Menstrual Cup' THEN 'Menstrual Cup'
              WHEN 'Pain Relief' THEN 'Pain Relief'
              WHEN 'Doctor Visits' THEN 'Doctor Visits'
              WHEN 'Medicines' THEN 'Medicines'
              WHEN 'Nutrition/Supplements' THEN 'Nutrition/Supplements'
              WHEN 'Pads/Tampons' THEN 'Sanitary Pads'
              WHEN 'Pain Relief/Medicine' THEN 'Pain Relief / Medicines'
              WHEN 'Doctor Visit' THEN 'Doctor Consultation'
              WHEN 'Lab Tests / Scans' THEN 'Lab Tests / Scans'
              WHEN 'Diet / Supplements' THEN 'Diet / Supplements'
              WHEN 'Hygiene / Intimate Care' THEN 'Hygiene / Intimate Care'
              WHEN 'Menstrual Cup / Tampons' THEN 'Menstrual Cup / Tampons'
              WHEN 'Sanitary Pads' THEN 'Sanitary Pads'
              WHEN 'Pain Relief' THEN 'Pain Relief / Medicines'
              WHEN 'Medicines' THEN 'Pain Relief / Medicines'
              WHEN 'Nutrition/Supplements' THEN 'Diet / Supplements'
              ELSE 'Other'
            END,
            amount, ${notes}, ${createdAt}
          FROM expenses
        `);
      }
    }
    if (!copiedLegacyData && tableExists("settings")) {
      const settingColumns = new Set(columnsFor("settings"));
      if (["user_id", "key", "value"].every((column) => settingColumns.has(column))) {
        database.run(`
          INSERT OR IGNORE INTO user_settings (user_id, key, value)
          SELECT user_id, key, value FROM settings
          WHERE EXISTS (SELECT 1 FROM users WHERE users.id = settings.user_id)
        `);
      }
    }
    if (!copiedLegacyData) {
      database.run("INSERT INTO schema_migrations (migration_key) VALUES (?)", ["copy_legacy_expenses_and_settings"]);
    }

    if (!tableExists("symptom_logs")) createSymptomLogsTable();
    createDailyLogsTable();
    createSelfCareTable();
    database.run(`
      INSERT OR IGNORE INTO daily_logs (user_id, log_date, pain_level, symptoms, notes)
      SELECT user_id, log_date,
        CASE pain_level WHEN 'Mild' THEN 1 WHEN 'Moderate' THEN 3 WHEN 'Severe' THEN 5 ELSE 0 END,
        symptoms, notes
      FROM symptom_logs
    `);
    database.run("CREATE INDEX IF NOT EXISTS cycles_user_date ON cycles(user_id, start_date DESC)");
    database.run("CREATE INDEX IF NOT EXISTS expense_entries_user_date ON expense_entries(user_id, expense_date DESC)");
    database.run("CREATE INDEX IF NOT EXISTS symptom_logs_user_date ON symptom_logs(user_id, log_date DESC)");
    database.run("CREATE INDEX IF NOT EXISTS daily_logs_user_date ON daily_logs(user_id, log_date DESC)");
    database.run("COMMIT");
    persistDatabase();
  } catch (error) {
    database.run("ROLLBACK");
    throw error;
  }
}

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt.toString("hex")}:${derivedKey.toString("hex")}`;
}

function verifyPassword(password, passwordHash) {
  const [saltHex, expectedHex] = passwordHash.split(":");
  if (!saltHex || !expectedHex || !/^[a-f0-9]+$/i.test(saltHex) || !/^[a-f0-9]+$/i.test(expectedHex)) {
    return false;
  }
  const expected = Buffer.from(expectedHex, "hex");
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, "hex"), expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function normalizedRecoveryAnswer(answer) {
  return answer.trim().toLowerCase();
}

function hashRecoveryAnswer(answer) {
  return hashPassword(normalizedRecoveryAnswer(answer));
}

function recoveryAttemptKey(request, email) {
  return `${request.ip || request.socket.remoteAddress}:${email}`;
}

function recoveryLockRemaining(key) {
  const attempt = recoveryFailures.get(key);
  if (!attempt) return 0;
  if (attempt.resetAt <= Date.now()) {
    recoveryFailures.delete(key);
    return 0;
  }
  return attempt.count >= recoveryFailureLimit ? attempt.resetAt - Date.now() : 0;
}

function recordRecoveryFailure(key) {
  const now = Date.now();
  const existing = recoveryFailures.get(key);
  const attempt = !existing || existing.resetAt <= now
    ? { count: 1, resetAt: now + recoveryFailureWindowMs }
    : { ...existing, count: existing.count + 1 };
  recoveryFailures.set(key, attempt);
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email };
}

function makeSessionToken(userId) {
  const payload = Buffer.from(JSON.stringify({
    userId,
    expiresAt: Date.now() + sessionDurationMs,
    nonce: crypto.randomBytes(16).toString("hex")
  })).toString("base64url");
  const signature = crypto.createHmac("sha256", sessionSecret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function userFromRequest(request) {
  const cookieHeader = request.headers.cookie || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`));
  if (!cookie) return null;
  const token = cookie.slice(cookieName.length + 1);
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = crypto.createHmac("sha256", sessionSecret).update(payload).digest();
  let actual;
  try {
    actual = Buffer.from(signature, "base64url");
  } catch {
    return null;
  }
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!Number.isSafeInteger(session.userId) || session.userId < 1 || session.expiresAt <= Date.now()) {
      return null;
    }
    return get("SELECT id, name, email FROM users WHERE id = ?", [session.userId]) || null;
  } catch {
    return null;
  }
}

function setSessionCookie(response, userId) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=${makeSessionToken(userId)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionDurationMs / 1000}${secure}`
  );
}

function clearSessionCookie(response) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "Set-Cookie",
    `${cookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT${secure}`
  );
}

function requireAuth(request, response, next) {
  const user = userFromRequest(request);
  if (!user) return response.status(401).json({ error: "Please log in to continue." });
  request.user = user;
  return next();
}

function validateCycle(body) {
  const startDate = body && body.startDate;
  const flow = body && body.flow;
  const notes = body && body.notes === undefined ? "" : body && body.notes;
  const durationDays = body && body.durationDays;
  const endDate = body && body.endDate;
  const painLevel = body && body.painLevel === undefined ? "None" : body && body.painLevel;
  const symptoms = body && body.symptoms === undefined ? [] : body && body.symptoms;
  if (!isValidDate(startDate)) return "A valid startDate in YYYY-MM-DD format is required.";
  if (!FLOWS.has(flow)) return "Flow must be Light, Medium, or Heavy.";
  if (typeof notes !== "string" || notes.length > 2000) {
    return "Notes must be text no longer than 2000 characters.";
  }
  if (durationDays !== undefined && durationDays !== null &&
      (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 15)) {
    return "Duration must be a whole number from 1 to 15 days.";
  }
  if (endDate !== undefined && endDate !== null && endDate !== "" &&
      (!isValidDate(endDate) || endDate < startDate)) {
    return "Period end date must be a valid date on or after the start date.";
  }
  if (!PAIN_LEVELS.has(painLevel)) return "Choose a valid pain level.";
  if (!Array.isArray(symptoms) || symptoms.length > SYMPTOMS.size ||
      symptoms.some((symptom) => !SYMPTOMS.has(symptom)) || new Set(symptoms).size !== symptoms.length) {
    return "Choose valid, unique symptoms.";
  }
  return null;
}

const DAILY_SYMPTOMS = new Set([
  "Cramps", "Fatigue", "Headache", "Mood Swings", "Back Pain", "Spotting", "Bloating"
]);
const MOODS = new Set(["", "Happy", "Calm", "Okay", "Anxious", "Low", "Irritable"]);
const SELF_CARE_ITEMS = new Set(["hydration", "iron-rich-meal", "light-walk", "heat-pad", "rest"]);

function validateDailyLog(body, logDate) {
  if (!isValidDate(logDate)) return "A valid date in YYYY-MM-DD format is required.";
  const mood = body && body.mood === undefined ? "" : body && body.mood;
  const energyLevel = body && body.energyLevel;
  const painLevel = body && body.painLevel;
  const waterGlasses = body && body.waterGlasses;
  const sleepHours = body && body.sleepHours;
  const symptoms = body && body.symptoms;
  const medicationTaken = body && body.medicationTaken;
  const notes = body && body.notes === undefined ? "" : body && body.notes;
  const flowIntensity = body && body.flowIntensity === undefined ? "" : body && body.flowIntensity;
  const periodEndDate = body && body.periodEndDate;
  if (!MOODS.has(mood)) return "Choose a valid mood.";
  if (energyLevel !== null && energyLevel !== undefined && (!Number.isInteger(energyLevel) || energyLevel < 1 || energyLevel > 5)) {
    return "Energy level must be from 1 to 5.";
  }
  if (!Number.isInteger(painLevel) || painLevel < 0 || painLevel > 5) return "Pain level must be from 0 to 5.";
  if (!Number.isInteger(waterGlasses) || waterGlasses < 0 || waterGlasses > 40) return "Water glasses must be from 0 to 40.";
  if (sleepHours !== null && sleepHours !== undefined &&
      (typeof sleepHours !== "number" || !Number.isFinite(sleepHours) || sleepHours < 0 || sleepHours > 24)) {
    return "Sleep hours must be from 0 to 24.";
  }
  if (!Array.isArray(symptoms) || symptoms.length > DAILY_SYMPTOMS.size ||
      symptoms.some((symptom) => !DAILY_SYMPTOMS.has(symptom)) || new Set(symptoms).size !== symptoms.length) {
    return "Choose valid, unique symptoms.";
  }
  if (typeof medicationTaken !== "boolean") return "Medication taken must be true or false.";
  if (typeof notes !== "string" || notes.length > 2000) return "Notes must be text no longer than 2000 characters.";
  if (typeof flowIntensity !== "string" || (flowIntensity && !FLOW_INTENSITIES.has(flowIntensity))) {
    return "Choose a valid flow intensity.";
  }
  if (periodEndDate !== undefined && periodEndDate !== null && periodEndDate !== "" &&
      (!isValidDate(periodEndDate) || periodEndDate < logDate)) {
    return "Period end date must be a valid date on or after this date.";
  }
  return null;
}

function validateSymptomLog(body) {
  const logDate = body && body.logDate;
  const painLevel = body && body.painLevel;
  const symptoms = body && body.symptoms;
  const notes = body && body.notes === undefined ? "" : body && body.notes;
  if (!isValidDate(logDate)) return "A valid logDate in YYYY-MM-DD format is required.";
  if (!PAIN_LEVELS.has(painLevel)) return "Choose a valid pain level.";
  if (!Array.isArray(symptoms) || symptoms.length > SYMPTOMS.size ||
      symptoms.some((symptom) => !SYMPTOMS.has(symptom)) || new Set(symptoms).size !== symptoms.length) {
    return "Choose valid, unique symptoms.";
  }
  if (typeof notes !== "string" || notes.length > 2000) {
    return "Notes must be text no longer than 2000 characters.";
  }
  if (painLevel === "None" && symptoms.length === 0 && !notes.trim()) {
    return "Add at least one symptom, pain level, or note.";
  }
  return null;
}

function parseSymptoms(value) {
  return value ? JSON.parse(value) : [];
}

function cycleRecord(row) {
  if (!row) return row;
  return { ...row, symptoms: parseSymptoms(row.symptoms) };
}

function symptomRecord(row) {
  if (!row) return row;
  return { ...row, symptoms: parseSymptoms(row.symptoms) };
}

function validateExpense(body) {
  const expenseDate = body && body.expenseDate;
  const category = body && body.category;
  const amount = body && body.amount;
  const notes = body && body.notes === undefined ? "" : body && body.notes;
  if (!isValidDate(expenseDate)) return "A valid expenseDate in YYYY-MM-DD format is required.";
  if (!CATEGORIES.includes(category)) return "Choose a valid expense category.";
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) {
    return "Amount must be a positive number.";
  }
  if (typeof notes !== "string" || notes.length > 500) {
    return "Notes must be text no longer than 500 characters.";
  }
  return null;
}

app.get("/api/health", (request, response) => {
  return response.json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

app.use(express.json({ limit: "32kb" }));

app.post("/api/auth/register", (request, response) => {
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
  const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
  const password = request.body?.password;
  if (!name || name.length > 80) {
    return response.status(400).json({ error: "Name is required and must be 80 characters or fewer." });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response.status(400).json({ error: "Enter a valid email address." });
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 256) {
    return response.status(400).json({ error: "Password must be between 8 and 256 characters." });
  }
  const recoveryQuestionInput = request.body?.recoveryQuestion ?? "";
  const recoveryAnswerInput = request.body?.recoveryAnswer ?? "";
  if (typeof recoveryQuestionInput !== "string" || typeof recoveryAnswerInput !== "string") {
    return response.status(400).json({ error: "Choose a security question and enter a security answer." });
  }
  const recoveryQuestion = recoveryQuestionInput.trim();
  const recoveryAnswer = recoveryAnswerInput.trim();
  if (Boolean(recoveryQuestion) !== Boolean(recoveryAnswer)) {
    return response.status(400).json({ error: "Choose both a security question and answer, or leave both blank." });
  }
  if (recoveryQuestion && !RECOVERY_QUESTIONS.includes(recoveryQuestion)) {
    return response.status(400).json({ error: "Choose a valid security question." });
  }
  if (recoveryAnswer.length > 256) {
    return response.status(400).json({ error: "Security answers must be 256 characters or fewer." });
  }
  if (get("SELECT id FROM users WHERE email = ?", [email])) {
    return response.status(409).json({ error: "An account with this email already exists." });
  }
  database.run("BEGIN TRANSACTION");
  let user;
  try {
    const result = run(
      "INSERT INTO users (name, email, password_hash, recovery_question, recovery_answer_hash) VALUES (?, ?, ?, ?, ?)",
      [
        name,
        email,
        hashPassword(password),
        recoveryQuestion || null,
        recoveryAnswer ? hashRecoveryAnswer(recoveryAnswer) : null
      ]
    );
    user = { id: result.lastInsertRowid, name, email };
    database.run("INSERT INTO user_settings (user_id, key, value) VALUES (?, 'default_cycle_length', '20')", [user.id]);
    database.run("INSERT INTO user_settings (user_id, key, value) VALUES (?, 'monthly_budget', '1000')", [user.id]);
    database.run("COMMIT");
  } catch (error) {
    database.run("ROLLBACK");
    throw error;
  }
  persistDatabase();
  setSessionCookie(response, user.id);
  return response.status(201).json({ user });
});

app.post("/api/auth/login", (request, response) => {
  const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
  const password = request.body?.password;
  if (!email || typeof password !== "string" || password.length > 256) {
    return response.status(400).json({ error: "Email and password are required." });
  }
  const user = get("SELECT id, name, email, password_hash AS passwordHash FROM users WHERE email = ?", [email]);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return response.status(401).json({ error: "Email or password is incorrect." });
  }
  setSessionCookie(response, user.id);
  return response.json({ user: publicUser(user) });
});

app.post("/api/auth/recovery-question", (request, response) => {
  const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response.status(400).json({ error: "Enter a valid email address." });
  }
  const user = get(
    "SELECT recovery_question AS recoveryQuestion FROM users WHERE email = ?",
    [email]
  );
  if (!user || !user.recoveryQuestion) {
    return response.status(404).json({ error: "No security question is configured for this account." });
  }
  return response.json({ question: user.recoveryQuestion });
});

app.post("/api/auth/reset-password", (request, response) => {
  const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
  const securityAnswer = typeof request.body?.securityAnswer === "string" ? request.body.securityAnswer : "";
  const newPassword = request.body?.newPassword;
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return response.status(400).json({ error: "Enter a valid email address." });
  }
  if (!securityAnswer.trim() || securityAnswer.length > 256) {
    return response.status(400).json({ error: "Enter your security answer." });
  }
  if (typeof newPassword !== "string" || newPassword.length < 8 || newPassword.length > 256) {
    return response.status(400).json({ error: "New password must be between 8 and 256 characters." });
  }

  const attemptKey = recoveryAttemptKey(request, email);
  const lockRemaining = recoveryLockRemaining(attemptKey);
  if (lockRemaining) {
    return response.status(429).json({
      error: `Too many recovery attempts. Try again in ${Math.ceil(lockRemaining / 1000)} seconds.`
    });
  }
  const user = get(
    "SELECT id, recovery_answer_hash AS recoveryAnswerHash FROM users WHERE email = ?",
    [email]
  );
  if (!user || !user.recoveryAnswerHash ||
      !verifyPassword(normalizedRecoveryAnswer(securityAnswer), user.recoveryAnswerHash)) {
    recordRecoveryFailure(attemptKey);
    return response.status(401).json({ error: "Email or security answer is incorrect." });
  }

  database.run("UPDATE users SET password_hash = ? WHERE id = ?", [hashPassword(newPassword), user.id]);
  persistDatabase();
  recoveryFailures.delete(attemptKey);
  clearSessionCookie(response);
  return response.json({ message: "Password updated. Sign in with your new password." });
});

app.post("/api/auth/logout", (request, response) => {
  clearSessionCookie(response);
  return response.status(204).end();
});

app.get("/api/auth/me", (request, response) => {
  const user = userFromRequest(request);
  if (!user) return response.status(401).json({ error: "Not logged in." });
  return response.json({ user: publicUser(user) });
});

app.get("/api/auth/recovery-question", requireAuth, (request, response) => {
  const user = get("SELECT recovery_question AS recoveryQuestion FROM users WHERE id = ?", [request.user.id]);
  return response.json({ recoveryQuestion: user.recoveryQuestion || "" });
});

app.put("/api/auth/recovery-question", requireAuth, (request, response) => {
  const question = typeof request.body?.recoveryQuestion === "string"
    ? request.body.recoveryQuestion.trim()
    : "";
  const answer = typeof request.body?.recoveryAnswer === "string"
    ? request.body.recoveryAnswer.trim()
    : "";
  if (!RECOVERY_QUESTIONS.includes(question)) {
    return response.status(400).json({ error: "Choose a valid security question." });
  }
  if (!answer || answer.length > 256) {
    return response.status(400).json({ error: "Security answers must be between 1 and 256 characters." });
  }
  database.run(
    "UPDATE users SET recovery_question = ?, recovery_answer_hash = ? WHERE id = ?",
    [question, hashRecoveryAnswer(answer), request.user.id]
  );
  persistDatabase();
  return response.json({ recoveryQuestion: question });
});

app.use([
  "/api/cycles", "/api/expenses", "/api/settings", "/api/symptoms",
  "/api/daily-logs", "/api/self-care", "/api/analytics", "/api/export"
], requireAuth);

function readSettings(userId) {
  const values = Object.fromEntries(
    all("SELECT key, value FROM user_settings WHERE user_id = ?", [userId]).map((row) => [row.key, row.value])
  );
  return {
    defaultCycleLength: Number(values.default_cycle_length || 20),
    defaultPeriodDuration: Number(values.default_period_duration || 5),
    monthlyBudget: Number(values.monthly_budget || 1000),
    preferredCurrency: values.preferred_currency || "₹",
    theme: values.theme === "dark" ? "dark" : "light"
  };
}

app.get("/api/cycles", (request, response) => {
  const cycles = all(
    "SELECT id, start_date AS startDate, end_date AS endDate, flow, notes, duration_days AS durationDays, pain_level AS painLevel, symptoms, created_at AS createdAt FROM cycles WHERE user_id = ? ORDER BY start_date DESC, id DESC",
    [request.user.id]
  );
  const chronological = cycles.slice().reverse();
  const gaps = [];
  for (let index = 1; index < chronological.length; index += 1) {
    const previous = Date.parse(`${chronological[index - 1].startDate}T00:00:00.000Z`);
    const current = Date.parse(`${chronological[index].startDate}T00:00:00.000Z`);
    const days = (current - previous) / 86400000;
    if (days > 0) gaps.push(days);
  }
  const settings = readSettings(request.user.id);
  const averageCycleLength = gaps.length
    ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length)
    : settings.defaultCycleLength;
  const recentGaps = gaps.slice(-6);
  const shortCycleAlert = recentGaps.slice(-3).filter((gap) => gap < 21).length >= 2;
  const irregularCycleAlert = recentGaps.length >= 3 &&
    Math.max(...recentGaps) - Math.min(...recentGaps) > 7;
  let nextExpectedPeriodDate = null;
  if (chronological.length) {
    const latest = new Date(`${chronological[chronological.length - 1].startDate}T00:00:00.000Z`);
    latest.setUTCDate(latest.getUTCDate() + averageCycleLength);
    nextExpectedPeriodDate = latest.toISOString().slice(0, 10);
  }
  response.json({
    cycles: cycles.map(cycleRecord),
    averageCycleLength,
    nextExpectedPeriodDate,
    shortCycleAlert,
    irregularCycleAlert
  });
});

app.post("/api/cycles", (request, response) => {
  const error = validateCycle(request.body);
  if (error) return response.status(400).json({ error });
  const result = run(
    "INSERT INTO cycles (user_id, start_date, end_date, flow, notes, duration_days, pain_level, symptoms) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [
      request.user.id,
      request.body.startDate,
      request.body.endDate || null,
      request.body.flow,
      request.body.notes || "",
      request.body.endDate
        ? Math.floor((Date.parse(`${request.body.endDate}T00:00:00.000Z`) - Date.parse(`${request.body.startDate}T00:00:00.000Z`)) / 86400000) + 1
        : request.body.durationDays || null,
      request.body.painLevel || "None",
      JSON.stringify(request.body.symptoms || [])
    ]
  );
  persistDatabase();
  const cycle = get(
    "SELECT id, start_date AS startDate, end_date AS endDate, flow, notes, duration_days AS durationDays, pain_level AS painLevel, symptoms, created_at AS createdAt FROM cycles WHERE id = ? AND user_id = ?",
    [result.lastInsertRowid, request.user.id]
  );
  return response.status(201).json(cycleRecord(cycle));
});

app.put("/api/cycles/:id", (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return response.status(400).json({ error: "A valid cycle id is required." });
  }
  const error = validateCycle(request.body);
  if (error) return response.status(400).json({ error });
  const existing = get("SELECT id FROM cycles WHERE id = ? AND user_id = ?", [id, request.user.id]);
  if (!existing) return response.status(404).json({ error: "Period entry not found." });
  run(
    "UPDATE cycles SET start_date = ?, end_date = ?, flow = ?, notes = ?, duration_days = ?, pain_level = ?, symptoms = ? WHERE id = ? AND user_id = ?",
    [
      request.body.startDate,
      request.body.endDate || null,
      request.body.flow,
      request.body.notes || "",
      request.body.endDate
        ? Math.floor((Date.parse(`${request.body.endDate}T00:00:00.000Z`) - Date.parse(`${request.body.startDate}T00:00:00.000Z`)) / 86400000) + 1
        : request.body.durationDays || null,
      request.body.painLevel || "None",
      JSON.stringify(request.body.symptoms || []),
      id,
      request.user.id
    ]
  );
  persistDatabase();
  const cycle = get(
    "SELECT id, start_date AS startDate, end_date AS endDate, flow, notes, duration_days AS durationDays, pain_level AS painLevel, symptoms, created_at AS createdAt FROM cycles WHERE id = ? AND user_id = ?",
    [id, request.user.id]
  );
  return response.json(cycleRecord(cycle));
});

app.delete("/api/cycles/:id", (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return response.status(400).json({ error: "A valid cycle id is required." });
  }
  const result = run("DELETE FROM cycles WHERE id = ? AND user_id = ?", [id, request.user.id]);
  if (!result.changes) return response.status(404).json({ error: "Period entry not found." });
  persistDatabase();
  return response.status(204).end();
});

app.get("/api/expenses", (request, response) => {
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const selectedMonth = request.query.month || currentMonth;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth)) {
    return response.status(400).json({ error: "Month must be in YYYY-MM format." });
  }
  const expenses = all(
    "SELECT id, expense_date AS expenseDate, category, amount, notes, created_at AS createdAt FROM expense_entries WHERE user_id = ? ORDER BY expense_date DESC, id DESC",
    [request.user.id]
  );
  const currentMonthExpenses = expenses.filter((expense) => expense.expenseDate.slice(0, 7) === currentMonth);
  const selectedMonthExpenses = expenses.filter((expense) => expense.expenseDate.slice(0, 7) === selectedMonth);
  const totalSpentThisMonth = currentMonthExpenses.reduce((total, expense) => total + expense.amount, 0);
  const categoryTotals = CATEGORIES.map((category) => ({
    category,
    amount: selectedMonthExpenses
      .filter((expense) => expense.category === category)
      .reduce((total, expense) => total + expense.amount, 0)
  })).filter((item) => item.amount > 0).sort((a, b) => b.amount - a.amount);
  const selectedMonthTotal = selectedMonthExpenses.reduce((total, expense) => total + expense.amount, 0);
  response.json({ expenses, totalSpentThisMonth, selectedMonth, selectedMonthTotal, categoryTotals });
});

app.post("/api/expenses", (request, response) => {
  const error = validateExpense(request.body);
  if (error) return response.status(400).json({ error });
  const result = run(
    "INSERT INTO expense_entries (user_id, expense_date, category, amount, notes) VALUES (?, ?, ?, ?, ?)",
    [request.user.id, request.body.expenseDate, request.body.category, request.body.amount, request.body.notes || ""]
  );
  persistDatabase();
  const expense = get(
    "SELECT id, expense_date AS expenseDate, category, amount, notes, created_at AS createdAt FROM expense_entries WHERE id = ? AND user_id = ?",
    [result.lastInsertRowid, request.user.id]
  );
  return response.status(201).json(expense);
});

app.put("/api/expenses/:id", (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return response.status(400).json({ error: "A valid expense id is required." });
  }
  const error = validateExpense(request.body);
  if (error) return response.status(400).json({ error });
  const existing = get("SELECT id FROM expense_entries WHERE id = ? AND user_id = ?", [id, request.user.id]);
  if (!existing) return response.status(404).json({ error: "Expense not found." });
  run(
    "UPDATE expense_entries SET expense_date = ?, category = ?, amount = ?, notes = ? WHERE id = ? AND user_id = ?",
    [request.body.expenseDate, request.body.category, request.body.amount, request.body.notes || "", id, request.user.id]
  );
  persistDatabase();
  const expense = get(
    "SELECT id, expense_date AS expenseDate, category, amount, notes, created_at AS createdAt FROM expense_entries WHERE id = ? AND user_id = ?",
    [id, request.user.id]
  );
  return response.json(expense);
});

app.delete("/api/expenses/:id", (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return response.status(400).json({ error: "A valid expense id is required." });
  }
  const result = run("DELETE FROM expense_entries WHERE id = ? AND user_id = ?", [id, request.user.id]);
  if (!result.changes) return response.status(404).json({ error: "Expense not found." });
  persistDatabase();
  return response.status(204).end();
});

app.get("/api/symptoms", (request, response) => {
  const logs = all(
    "SELECT id, log_date AS logDate, pain_level AS painLevel, symptoms, notes, created_at AS createdAt FROM symptom_logs WHERE user_id = ? ORDER BY log_date DESC, id DESC",
    [request.user.id]
  );
  return response.json({ logs: logs.map(symptomRecord) });
});

app.post("/api/symptoms", (request, response) => {
  const error = validateSymptomLog(request.body);
  if (error) return response.status(400).json({ error });
  if (get("SELECT id FROM symptom_logs WHERE user_id = ? AND log_date = ?", [request.user.id, request.body.logDate])) {
    return response.status(409).json({ error: "A daily log already exists for this date. Edit the existing log instead." });
  }
  const result = run(
    "INSERT INTO symptom_logs (user_id, log_date, pain_level, symptoms, notes) VALUES (?, ?, ?, ?, ?)",
    [request.user.id, request.body.logDate, request.body.painLevel, JSON.stringify(request.body.symptoms), request.body.notes || ""]
  );
  persistDatabase();
  const log = get(
    "SELECT id, log_date AS logDate, pain_level AS painLevel, symptoms, notes, created_at AS createdAt FROM symptom_logs WHERE id = ? AND user_id = ?",
    [result.lastInsertRowid, request.user.id]
  );
  return response.status(201).json(symptomRecord(log));
});

app.put("/api/symptoms/:id", (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return response.status(400).json({ error: "A valid symptom log id is required." });
  }
  const error = validateSymptomLog(request.body);
  if (error) return response.status(400).json({ error });
  const existing = get("SELECT id FROM symptom_logs WHERE id = ? AND user_id = ?", [id, request.user.id]);
  if (!existing) return response.status(404).json({ error: "Symptom log not found." });
  run(
    "UPDATE symptom_logs SET log_date = ?, pain_level = ?, symptoms = ?, notes = ? WHERE id = ? AND user_id = ?",
    [request.body.logDate, request.body.painLevel, JSON.stringify(request.body.symptoms), request.body.notes || "", id, request.user.id]
  );
  persistDatabase();
  const log = get(
    "SELECT id, log_date AS logDate, pain_level AS painLevel, symptoms, notes, created_at AS createdAt FROM symptom_logs WHERE id = ? AND user_id = ?",
    [id, request.user.id]
  );
  return response.json(symptomRecord(log));
});

app.delete("/api/symptoms/:id", (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    return response.status(400).json({ error: "A valid symptom log id is required." });
  }
  const result = run("DELETE FROM symptom_logs WHERE id = ? AND user_id = ?", [id, request.user.id]);
  if (!result.changes) return response.status(404).json({ error: "Symptom log not found." });
  persistDatabase();
  return response.status(204).end();
});

app.get("/api/daily-logs", (request, response) => {
  const logs = all(
    `SELECT log_date AS logDate, mood, energy_level AS energyLevel, pain_level AS painLevel,
      water_glasses AS waterGlasses, sleep_hours AS sleepHours, symptoms,
      medication_taken AS medicationTaken, notes, flow_intensity AS flowIntensity,
      period_end_date AS periodEndDate
     FROM daily_logs WHERE user_id = ? ORDER BY log_date DESC`,
    [request.user.id]
  ).map((log) => ({
    ...log,
    symptoms: parseSymptoms(log.symptoms),
    medicationTaken: Boolean(log.medicationTaken)
  }));
  return response.json({ logs });
});

app.put("/api/daily-logs/:date", (request, response) => {
  const error = validateDailyLog(request.body, request.params.date);
  if (error) return response.status(400).json({ error });
  const body = request.body;
  run(
    `INSERT INTO daily_logs (
      user_id, log_date, mood, energy_level, pain_level, water_glasses, sleep_hours,
      symptoms, medication_taken, notes, flow_intensity, period_end_date, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, log_date) DO UPDATE SET
      mood = excluded.mood, energy_level = excluded.energy_level, pain_level = excluded.pain_level,
      water_glasses = excluded.water_glasses, sleep_hours = excluded.sleep_hours,
      symptoms = excluded.symptoms, medication_taken = excluded.medication_taken,
      notes = excluded.notes, flow_intensity = excluded.flow_intensity,
      period_end_date = excluded.period_end_date, updated_at = CURRENT_TIMESTAMP`,
    [
      request.user.id, request.params.date, body.mood || "", body.energyLevel ?? null,
      body.painLevel, body.waterGlasses, body.sleepHours ?? null, JSON.stringify(body.symptoms),
      body.medicationTaken ? 1 : 0, body.notes || "", body.flowIntensity || "",
      body.periodEndDate || null
    ]
  );
  persistDatabase();
  const saved = get(
    `SELECT log_date AS logDate, mood, energy_level AS energyLevel, pain_level AS painLevel,
      water_glasses AS waterGlasses, sleep_hours AS sleepHours, symptoms,
      medication_taken AS medicationTaken, notes, flow_intensity AS flowIntensity,
      period_end_date AS periodEndDate FROM daily_logs WHERE user_id = ? AND log_date = ?`,
    [request.user.id, request.params.date]
  );
  return response.json({ ...saved, symptoms: parseSymptoms(saved.symptoms), medicationTaken: Boolean(saved.medicationTaken) });
});

app.get("/api/self-care", (request, response) => {
  const logDate = request.query.date;
  if (!isValidDate(logDate)) return response.status(400).json({ error: "A valid date in YYYY-MM-DD format is required." });
  const entry = get(
    "SELECT checklist FROM self_care_logs WHERE user_id = ? AND log_date = ?",
    [request.user.id, logDate]
  );
  return response.json({ logDate, checklist: entry ? parseSymptoms(entry.checklist) : [] });
});

app.put("/api/self-care", (request, response) => {
  const logDate = request.body && request.body.logDate;
  const checklist = request.body && request.body.checklist;
  if (!isValidDate(logDate)) return response.status(400).json({ error: "A valid logDate in YYYY-MM-DD format is required." });
  if (!Array.isArray(checklist) || checklist.some((item) => !SELF_CARE_ITEMS.has(item)) ||
      new Set(checklist).size !== checklist.length) {
    return response.status(400).json({ error: "Choose valid, unique self-care items." });
  }
  run(
    `INSERT INTO self_care_logs (user_id, log_date, checklist, updated_at)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id, log_date) DO UPDATE SET checklist = excluded.checklist, updated_at = CURRENT_TIMESTAMP`,
    [request.user.id, logDate, JSON.stringify(checklist)]
  );
  persistDatabase();
  return response.json({ logDate, checklist });
});

app.get("/api/analytics", (request, response) => {
  const now = new Date();
  const months = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const month = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    months.push(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`);
  }
  const expenses = all(
    "SELECT category, amount, expense_date AS expenseDate FROM expense_entries WHERE user_id = ?",
    [request.user.id]
  );
  const monthlyTotals = months.map((month) => ({
    month,
    amount: expenses.filter((expense) => expense.expenseDate.slice(0, 7) === month)
      .reduce((sum, expense) => sum + expense.amount, 0)
  }));
  const categoryTotals = CATEGORIES.map((category) => ({
    category,
    amount: expenses.filter((expense) => expense.category === category)
      .reduce((sum, expense) => sum + expense.amount, 0)
  })).filter((item) => item.amount > 0).sort((a, b) => b.amount - a.amount);
  return response.json({ monthlyTotals, categoryTotals });
});

app.get("/api/export/json", (request, response) => {
  const cycles = all(
    "SELECT id, start_date AS startDate, end_date AS endDate, flow, notes, duration_days AS durationDays, created_at AS createdAt FROM cycles WHERE user_id = ? ORDER BY start_date",
    [request.user.id]
  );
  const expenses = all(
    "SELECT id, expense_date AS expenseDate, category, amount, notes, created_at AS createdAt FROM expense_entries WHERE user_id = ? ORDER BY expense_date",
    [request.user.id]
  );
  const dailyLogs = all(
    `SELECT log_date AS logDate, mood, energy_level AS energyLevel, pain_level AS painLevel,
      water_glasses AS waterGlasses, sleep_hours AS sleepHours, symptoms,
      medication_taken AS medicationTaken, notes, flow_intensity AS flowIntensity,
      period_end_date AS periodEndDate FROM daily_logs WHERE user_id = ? ORDER BY log_date`
    , [request.user.id]
  ).map((log) => ({ ...log, symptoms: parseSymptoms(log.symptoms), medicationTaken: Boolean(log.medicationTaken) }));
  const selfCare = all(
    "SELECT log_date AS logDate, checklist FROM self_care_logs WHERE user_id = ? ORDER BY log_date",
    [request.user.id]
  ).map((entry) => ({ logDate: entry.logDate, checklist: parseSymptoms(entry.checklist) }));
  const data = {
    exportedAt: new Date().toISOString(),
    user: { name: request.user.name, email: request.user.email },
    settings: readSettings(request.user.id),
    cycles,
    expenses,
    dailyLogs,
    selfCare
  };
  response.set("Content-Disposition", 'attachment; filename="cycle-care-backup.json"');
  return response.json(data);
});

app.get("/api/settings", (request, response) => {
  response.json(readSettings(request.user.id));
});

app.put("/api/settings", (request, response) => {
  const { defaultCycleLength, defaultPeriodDuration, monthlyBudget, preferredCurrency, theme } = request.body || {};
  const updateCycleLength = defaultCycleLength !== undefined;
  const updatePeriodDuration = defaultPeriodDuration !== undefined;
  const updateBudget = monthlyBudget !== undefined;
  const updateCurrency = preferredCurrency !== undefined;
  const updateTheme = theme !== undefined;
  if (!updateCycleLength && !updatePeriodDuration && !updateBudget && !updateCurrency && !updateTheme) {
    return response.status(400).json({ error: "Provide at least one setting to update." });
  }
  if (updateCycleLength && (!Number.isInteger(defaultCycleLength) || defaultCycleLength < 15 || defaultCycleLength > 45)) {
    return response.status(400).json({ error: "Default cycle length must be a whole number from 15 to 45 days." });
  }
  if (updateBudget && (typeof monthlyBudget !== "number" || !Number.isFinite(monthlyBudget) || monthlyBudget < 0)) {
    return response.status(400).json({ error: "Monthly budget must be zero or a positive amount." });
  }
  if (updatePeriodDuration && (!Number.isInteger(defaultPeriodDuration) || defaultPeriodDuration < 1 || defaultPeriodDuration > 15)) {
    return response.status(400).json({ error: "Default period duration must be a whole number from 1 to 15 days." });
  }
  if (updateCurrency && (typeof preferredCurrency !== "string" || preferredCurrency.length < 1 || preferredCurrency.length > 4)) {
    return response.status(400).json({ error: "Currency symbol must be between 1 and 4 characters." });
  }
  if (updateTheme && theme !== "light" && theme !== "dark") {
    return response.status(400).json({ error: "Theme must be light or dark." });
  }
  database.run("BEGIN TRANSACTION");
  try {
    if (updateCycleLength) {
      database.run(
        "INSERT INTO user_settings (user_id, key, value) VALUES (?, 'default_cycle_length', ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value",
        [request.user.id, String(defaultCycleLength)]
      );
    }
    if (updateBudget) {
      database.run(
        "INSERT INTO user_settings (user_id, key, value) VALUES (?, 'monthly_budget', ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value",
        [request.user.id, String(monthlyBudget)]
      );
    }
    if (updatePeriodDuration) {
      database.run(
        "INSERT INTO user_settings (user_id, key, value) VALUES (?, 'default_period_duration', ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value",
        [request.user.id, String(defaultPeriodDuration)]
      );
    }
    if (updateCurrency) {
      database.run(
        "INSERT INTO user_settings (user_id, key, value) VALUES (?, 'preferred_currency', ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value",
        [request.user.id, preferredCurrency.trim()]
      );
    }
    if (updateTheme) {
      database.run(
        "INSERT INTO user_settings (user_id, key, value) VALUES (?, 'theme', ?) ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value",
        [request.user.id, theme]
      );
    }
    database.run("COMMIT");
  } catch (error) {
    database.run("ROLLBACK");
    throw error;
  }
  persistDatabase();
  return response.json(readSettings(request.user.id));
});

app.get("/sw.js", (request, response) => {
  response.set("Cache-Control", "no-store").type("application/javascript").send([
    "self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));",
    "self.addEventListener('activate',event=>event.waitUntil((async()=>{",
    "const keys=(await caches.keys()).filter(key=>key.startsWith('period-tracker-'));",
    "await Promise.all(keys.map(key=>caches.delete(key)));",
    "await self.registration.unregister();",
    "})()));"
  ].join(""));
});
app.use(express.static(path.join(__dirname, "public")));
app.use((request, response) => response.status(404).json({ error: "Not found." }));

app.use((error, request, response, next) => {
  if (response.headersSent) return next(error);
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return response.status(400).json({ error: "Request body must be valid JSON." });
  }
  if (error.type === "entity.too.large") {
    return response.status(413).json({ error: "Request body is too large." });
  }
  if (Number.isInteger(error.status) && error.status >= 400 && error.status < 500) {
    return response.status(error.status).json({ error: "Request could not be processed." });
  }
  console.error("Request failed:", error);
  return response.status(500).json({ error: "An unexpected server error occurred." });
});

function finishShutdown() {
  let exitCode = 0;
  if (database) {
    try {
      persistDatabase();
    } catch (error) {
      console.error("Could not save the SQLite database during shutdown:", error);
      exitCode = 1;
    }
    try {
      database.close();
    } catch (error) {
      console.error("Could not close the SQLite database:", error);
      exitCode = 1;
    }
    database = null;
  }
  process.exitCode = exitCode;
}

function stopServer() {
  if (shutdownRequested) return;
  shutdownRequested = true;

  if (server) {
    server.close((error) => {
      if (error) {
        console.error("Could not close the HTTP server cleanly:", error);
        process.exitCode = 1;
      }
      finishShutdown();
    });
  } else if (startupComplete) {
    finishShutdown();
  }
}

process.on("SIGINT", stopServer);
process.on("SIGTERM", stopServer);

initSqlJs().then((SQL) => {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  database = fs.existsSync(databasePath)
    ? new SQL.Database(fs.readFileSync(databasePath))
    : new SQL.Database();
  migrateDatabase();
  startupComplete = true;
  if (shutdownRequested) {
    finishShutdown();
    return;
  }
  server = app.listen(port, "0.0.0.0", () => {
    console.log(`Budget-Friendly Period Tracker is running at http://localhost:${port}`);
  });
}).catch((error) => {
  console.error("Could not initialize the SQLite database:", error);
  process.exitCode = 1;
});
