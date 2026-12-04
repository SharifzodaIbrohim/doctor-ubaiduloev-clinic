const express = require("express");
const helmet = require("helmet");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "appointments.json");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

async function readAll() {
  try { return JSON.parse(await fs.readFile(DATA_FILE, "utf8")); }
  catch (e) { if (e.code === "ENOENT") return []; throw e; }
}
async function saveAll(items) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(DATA_FILE, JSON.stringify(items, null, 2));
}
const clean = (v, n) => String(v ?? "").trim().slice(0, n);
function validate(body) {
  const item = { patientName: clean(body.patientName, 120), phone: clean(body.phone, 40), preferredDate: clean(body.preferredDate, 20), preferredTime: clean(body.preferredTime, 10), reason: clean(body.reason, 1000) };
  const missing = Object.entries(item).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) return { error: "Лутфан ҳамаи майдонҳои ҳатмиро пур кунед.", missing };
  return { item };
}
function adminOnly(req, res, next) {
  if (!ADMIN_TOKEN || req.get("x-admin-token") !== ADMIN_TOKEN) return res.status(401).json({ error: "Дастрасӣ танҳо барои админ аст." });
  next();
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.post("/api/appointments", async (req, res, next) => {
  try {
    const result = validate(req.body);
    if (result.error) return res.status(400).json(result);
    const items = await readAll();
    const item = { id: crypto.randomUUID(), ...result.item, status: "pending", createdAt: new Date().toISOString() };
    items.push(item); await saveAll(items);
    res.status(201).json({ message: "Дархост қабул шуд. Админ/менеҷер барои тасдиқ бо шумо тамос мегирад.", appointmentId: item.id });
  } catch (e) { next(e); }
});
app.get("/api/appointments", adminOnly, async (_req, res, next) => {
  try { res.json({ appointments: await readAll() }); } catch (e) { next(e); }
});
app.patch("/api/appointments/:id", adminOnly, async (req, res, next) => {
  try {
    const allowed = ["pending", "confirmed", "declined"];
    if (!allowed.includes(req.body.status)) return res.status(400).json({ error: "Статуси нодуруст аст." });
    const items = await readAll(); const i = items.findIndex(x => x.id === req.params.id);
    if (i < 0) return res.status(404).json({ error: "Дархост ёфт нашуд." });
    items[i].status = req.body.status; items[i].updatedAt = new Date().toISOString(); await saveAll(items);
    res.json({ appointment: items[i] });
  } catch (e) { next(e); }
});
app.use((e, _req, res, _next) => { console.error(e); res.status(500).json({ error: "Хатои дохилии сервер." }); });
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Clinic website running on http://localhost:${PORT}`));
