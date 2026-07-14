const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

/* ---------------------------------------------------------
   Helpers
--------------------------------------------------------- */
function genId() {
  const now = new Date();
  const prefix = "TSK-" + String(now.getFullYear()).slice(2) + String(now.getMonth() + 1).padStart(2, "0") + "-";
  const rows = db.prepare("SELECT id FROM tasks WHERE id LIKE ?").all(prefix + "%");
  const nums = rows
    .map((r) => parseInt(r.id.split("-").pop(), 10))
    .filter((n) => !isNaN(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return prefix + String(next).padStart(3, "0");
}

const TASK_FIELDS = [
  "date", "taskName", "workTopic", "platform", "category", "assignedBy",
  "assignedTo", "priority", "startDate", "endDate", "status", "remarks",
  "followUp", "attachment",
];

function sanitize(body) {
  const clean = {};
  TASK_FIELDS.forEach((f) => { clean[f] = body[f] ?? ""; });
  return clean;
}

/* ---------------------------------------------------------
   Routes: Tasks CRUD
--------------------------------------------------------- */

// GET all tasks
app.get("/api/tasks", (req, res) => {
  const rows = db.prepare("SELECT * FROM tasks ORDER BY date DESC").all();
  res.json(rows);
});

// GET single task
app.get("/api/tasks/:id", (req, res) => {
  const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(req.params.id);
  if (!row) return res.status(404).json({ error: "Task not found" });
  res.json(row);
});

// POST create task
app.post("/api/tasks", (req, res) => {
  const data = sanitize(req.body);
  if (!data.taskName || !data.taskName.trim()) {
    return res.status(400).json({ error: "taskName is required" });
  }
  const id = genId();
  const cols = ["id", ...TASK_FIELDS];
  const placeholders = cols.map(() => "?").join(",");
  const stmt = db.prepare(`INSERT INTO tasks (${cols.join(",")}) VALUES (${placeholders})`);
  stmt.run(id, ...TASK_FIELDS.map((f) => data[f]));
  const created = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  res.status(201).json(created);
});

// PUT update task
app.put("/api/tasks/:id", (req, res) => {
  const existing = db.prepare("SELECT * FROM tasks WHERE id = ?").get(req.params.id);
  if (!existing) return res.status(404).json({ error: "Task not found" });
  const data = sanitize(req.body);
  if (!data.taskName || !data.taskName.trim()) {
    return res.status(400).json({ error: "taskName is required" });
  }
  const setClause = TASK_FIELDS.map((f) => `${f} = ?`).join(", ");
  db.prepare(`UPDATE tasks SET ${setClause}, updatedAt = datetime('now') WHERE id = ?`)
    .run(...TASK_FIELDS.map((f) => data[f]), req.params.id);
  const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(req.params.id);
  res.json(updated);
});

// DELETE single task
app.delete("/api/tasks/:id", (req, res) => {
  const info = db.prepare("DELETE FROM tasks WHERE id = ?").run(req.params.id);
  if (info.changes === 0) return res.status(404).json({ error: "Task not found" });
  res.json({ deleted: req.params.id });
});

// DELETE all tasks
app.delete("/api/tasks", (req, res) => {
  db.prepare("DELETE FROM tasks").run();
  res.json({ deleted: "all" });
});

/* ---------------------------------------------------------
   Route: Daily Report (generated on demand)
--------------------------------------------------------- */
app.get("/api/daily-report", (req, res) => {
  const date = req.query.date;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: "Query param 'date' is required in YYYY-MM-DD format" });
  }

  const tasks = db.prepare("SELECT * FROM tasks WHERE date = ? ORDER BY taskName").all(date);

  const byStatus = { Pending: 0, "In Progress": 0, Completed: 0, Hold: 0, Cancelled: 0 };
  tasks.forEach((t) => { if (byStatus[t.status] !== undefined) byStatus[t.status]++; });

  const byPriority = { High: 0, Medium: 0, Low: 0 };
  tasks.forEach((t) => { if (byPriority[t.priority] !== undefined) byPriority[t.priority]++; });

  const employeeMap = {};
  tasks.forEach((t) => {
    const name = t.assignedTo || "Unassigned";
    if (!employeeMap[name]) employeeMap[name] = { assigned: 0, completed: 0 };
    employeeMap[name].assigned++;
    if (t.status === "Completed") employeeMap[name].completed++;
  });
  const byEmployee = Object.entries(employeeMap).map(([name, v]) => ({
    name,
    assigned: v.assigned,
    completed: v.completed,
    rate: v.assigned ? Math.round((v.completed / v.assigned) * 100) : 0,
  }));

  res.json({
    date,
    total: tasks.length,
    byStatus,
    byPriority,
    byEmployee,
    tasks,
  });
});

/* ---------------------------------------------------------
   Health check + boot
--------------------------------------------------------- */
app.get("/api/health", (req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`DM Report server running at http://localhost:${PORT}`);
});