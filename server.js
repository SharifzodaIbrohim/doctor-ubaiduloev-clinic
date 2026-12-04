const express = require("express");
const helmet = require("helmet");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const { Pool } = require("pg");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "appointments.json");
const requestLog = new Map();
const pool = process.env.DATABASE_URL ? new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : undefined
}) : null;
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

async function readAll() {
  if (pool) {
    const { rows } = await pool.query("SELECT id, patient_name AS \"patientName\", phone, preferred_date AS \"preferredDate\", preferred_time AS \"preferredTime\", reason, status, created_at AS \"createdAt\", updated_at AS \"updatedAt\" FROM appointments ORDER BY created_at DESC");
    return rows;
  }
  try { return JSON.parse(await fs.readFile(DATA_FILE, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return []; throw e; }
}
async function saveAll(items) {
  if (pool) return;
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(items, null, 2));
}
async function insertAppointment(item) {
  if (!pool) {
    const items = await readAll(); items.push(item); await saveAll(items); return;
  }
  await pool.query("INSERT INTO appointments (id, patient_name, phone, preferred_date, preferred_time, reason, status, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [item.id, item.patientName, item.phone, item.preferredDate, item.preferredTime, item.reason, item.status, item.createdAt]);
}
async function updateAppointment(id, status) {
  if (!pool) {
    const items = await readAll(); const i = items.findIndex(x => x.id === id);
    if (i < 0) return null;
    items[i].status = status; items[i].updatedAt = new Date().toISOString(); await saveAll(items); return items[i];
  }
  const { rows } = await pool.query("UPDATE appointments SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING id, patient_name AS \"patientName\", phone, preferred_date AS \"preferredDate\", preferred_time AS \"preferredTime\", reason, status, created_at AS \"createdAt\", updated_at AS \"updatedAt\"", [status, id]);
  return rows[0] || null;
}
async function initDatabase() {
  if (!pool) return;
  await pool.query(`CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    patient_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    preferred_date DATE NOT NULL,
    preferred_time TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','declined')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ
  )`);
}
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
function validate(body) {
  const item = { patientName: clean(body.patientName, 120), phone: clean(body.phone, 40), preferredDate: clean(body.preferredDate, 20), preferredTime: clean(body.preferredTime, 10), reason: clean(body.reason, 1000) };
  const missing = Object.entries(item).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) return { error: "Лутфан ҳамаи майдонҳои ҳатмиро пур кунед.", missing };
  if (!/^\+?[0-9 ()-]{7,25}$/.test(item.phone)) return { error: "Рақами телефонро дуруст ворид кунед." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.preferredDate) || Number.isNaN(Date.parse(item.preferredDate))) return { error: "Санаи пешниҳодӣ нодуруст аст." };
  if (item.preferredDate < new Date().toISOString().slice(0, 10)) return { error: "Санаи гузашта интихоб карда намешавад." };
  if (!/^\d{2}:\d{2}$/.test(item.preferredTime)) return { error: "Вақти пешниҳодӣ нодуруст аст." };
  const hour = Number(item.preferredTime.slice(0, 2));
  const minute = Number(item.preferredTime.slice(3));
  const weekday = new Date(`${item.preferredDate}T12:00:00`).getDay();
  const minutes = hour * 60 + minute;
  const closing = weekday === 6 ? 14 * 60 : weekday === 0 ? 0 : 17 * 60;
  if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) return { error: "Вақти пешниҳодӣ нодуруст аст." };
  if (weekday === 0 || minutes < 8 * 60 || minutes >= closing) return { error: "Ин вақт берун аз реҷаи кори клиника аст." };
  return { item };
}
function requestLimit(req, res, next) {
  const key = req.ip || "unknown";
  const now = Date.now();
  const recent = (requestLog.get(key) || []).filter(time => now - time < 15 * 60 * 1000);
  if (recent.length >= 5) return res.status(429).json({ error: "Дархостҳо зиёд шуданд. Лутфан баъдтар кӯшиш кунед." });
  recent.push(now); requestLog.set(key, recent); next();
}
function adminOnly(req, res, next) {
  const supplied = req.get("x-admin-token") || "";
  const expected = Buffer.from(ADMIN_TOKEN);
  const actual = Buffer.from(supplied);
  const valid = expected.length > 0 && expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  if (!valid) return res.status(401).json({ error: "Дастрасӣ танҳо барои админ аст." });
  next();
}

app.get("/api/health", async (_req, res) => {
  try {
    if (pool) await pool.query("SELECT 1");
    res.json({ ok: true, database: pool ? "connected" : "local-fallback" });
  } catch (_error) { res.status(503).json({ ok: false, database: "unavailable" }); }
});
app.post("/api/appointments", requestLimit, async (req, res, next) => {
  try {
    const result = validate(req.body);
    if (result.error) return res.status(400).json(result);
    const item = { id: crypto.randomUUID(), ...result.item, status: "pending", createdAt: new Date().toISOString() };
    await insertAppointment(item);
    res.status(201).json({ message: "Дархост қабул шуд. Админ/менеҷер барои тасдиқ бо шумо тамос мегирад.", appointmentId: item.id });
  } catch (e) { next(e); }
});
app.get("/api/appointments", adminOnly, async (req, res, next) => {
  try {
    const status = ["pending", "confirmed", "declined"].includes(req.query.status) ? req.query.status : null;
    const appointments = await readAll();
    res.json({ appointments: status ? appointments.filter(item => item.status === status) : appointments });
  } catch (e) { next(e); }
});
app.patch("/api/appointments/:id", adminOnly, async (req, res, next) => {
  try {
    const allowed = ["pending", "confirmed", "declined"];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ error: "Статуси нодуруст аст." });
    const appointment = await updateAppointment(req.params.id, req.body.status);
    if (!appointment) return res.status(404).json({ error: "Дархост ёфт нашуд." });
    res.json({ appointment });
  } catch (e) { next(e); }
});
app.use((e, _req, res, _next) => { console.error(e); res.status(500).json({ error: "Хатои дохилии сервер." }); });
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
initDatabase().then(() => app.listen(PORT, () => console.log(`Clinic website running on http://localhost:${PORT}`))).catch(error => {
  console.error("Database initialization failed", error);
  process.exit(1);
});
