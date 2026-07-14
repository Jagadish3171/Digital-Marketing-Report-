const path = require("path");
const Database = require("better-sqlite3");

const dbPath = path.join(__dirname, "dm_reports.db");
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    date TEXT,
    taskName TEXT,
    workTopic TEXT,
    platform TEXT,
    category TEXT,
    assignedBy TEXT,
    assignedTo TEXT,
    priority TEXT,
    startDate TEXT,
    endDate TEXT,
    status TEXT,
    remarks TEXT,
    followUp TEXT,
    attachment TEXT,
    createdAt TEXT DEFAULT (datetime('now')),
    updatedAt TEXT DEFAULT (datetime('now'))
  )
`);

module.exports = db;