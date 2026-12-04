require("dotenv").config();

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { MongoClient } = require("mongodb");
const { rateLimit } = require("express-rate-limit");
const { ObjectId } = require("mongodb");

const app = express();
const port = Number(process.env.PORT) || 3000;
const jwtSecret = process.env.JWT_SECRET;
const ownerEmail = process.env.OWNER_EMAIL?.trim();
const ownerPassword = process.env.OWNER_PASSWORD;
const ownerPasswordHash = process.env.OWNER_PASSWORD_HASH;

if (!process.env.MONGODB_URI || !jwtSecret || !ownerEmail || (!ownerPassword && !ownerPasswordHash)) {
  throw new Error("Configura MONGODB_URI, JWT_SECRET, OWNER_EMAIL y OWNER_PASSWORD o OWNER_PASSWORD_HASH.");
}

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json({ limit: "20kb" }));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Demasiados intentos. Espera unos minutos e intenta de nuevo." }
});

const defaultSettings = {
  shopName: "Barber Carlos",
  address: "",
  phone: "",
  currency: "ARS",
  slotMinutes: 30,
  schedule: [
    { day: 0, enabled: false, start: "09:00", end: "18:00" },
    { day: 1, enabled: true, start: "09:00", end: "18:00" },
    { day: 2, enabled: true, start: "09:00", end: "18:00" },
    { day: 3, enabled: true, start: "09:00", end: "18:00" },
    { day: 4, enabled: true, start: "09:00", end: "18:00" },
    { day: 5, enabled: true, start: "09:00", end: "18:00" },
    { day: 6, enabled: true, start: "09:00", end: "14:00" }
  ],
  services: [
    { id: "corte", name: "Corte", duration: 30, price: 8000 },
    { id: "barba", name: "Arreglo de barba", duration: 30, price: 5000 },
    { id: "corte-barba", name: "Corte + barba", duration: 60, price: 12000 }
  ],
  closedDates: [],
  publicNote: "Reserva tu horario y te esperamos."
};

let appointments;
let settingsCollection;
let bookingLocks;
const weekdayNames = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function businessDateTime() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: process.env.BUSINESS_TIME_ZONE || "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date()).reduce((result, part) => {
    result[part.type] = part.value;
    return result;
  }, {});
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

function isValidDateString(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function minutes(value) {
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return NaN;
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
}

function timeFromMinutes(value) {
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}

function publicSettings(settings) {
  return {
    shopName: settings.shopName,
    address: settings.address,
    phone: settings.phone,
    currency: settings.currency,
    slotMinutes: settings.slotMinutes,
    schedule: settings.schedule,
    services: settings.services,
    publicNote: settings.publicNote
  };
}

async function getSettings() {
  let settings = await settingsCollection.findOne({ _id: "main" });
  if (!settings) {
    await settingsCollection.updateOne(
      { _id: "main" },
      { $setOnInsert: defaultSettings },
      { upsert: true }
    );
    settings = await settingsCollection.findOne({ _id: "main" });
  }
  return settings;
}

function normalizeAppointment(item) {
  return {
    id: String(item._id),
    date: item.date || item.fecha || "",
    time: item.time || item.hora || "",
    name: item.name || item.nombre || "",
    phone: item.phone || item.telefono || "",
    service: item.service || item.servicio || "",
    duration: Number(item.duration) || 30,
    price: Number(item.price) || 0,
    status: item.status || "pending",
    notes: item.notes || item.nota || "",
    reviewToken: item.reviewToken || null,
    createdAt: item.createdAt || null
  };
}

function authenticate(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return res.status(401).json({ error: "Inicia sesión para continuar." });
  try {
    req.owner = jwt.verify(token, jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ error: "La sesión venció. Inicia sesión nuevamente." });
  }
}

function validateSettings(value) {
  if (!value || typeof value !== "object") return "La configuración no es válida.";
  if (typeof value.shopName !== "string" || !value.shopName.trim() || value.shopName.length > 80) return "El nombre del local es obligatorio (máximo 80 caracteres).";
  if (!Array.isArray(value.schedule) || value.schedule.length !== 7) return "Configura los siete días de la semana.";
  if (!Array.isArray(value.services) || value.services.length < 1 || value.services.length > 20) return "Debe haber entre 1 y 20 servicios.";
  if (!Array.isArray(value.closedDates) || value.closedDates.some(date => !isValidDateString(date))) return "Hay una fecha de cierre no válida.";
  if (![15, 20, 30, 45, 60].includes(Number(value.slotMinutes))) return "El intervalo de turnos no es válido.";
  for (const [index, day] of value.schedule.entries()) {
    if (!day || Number(day.day) !== index || typeof day.enabled !== "boolean") return "La configuración de días no es válida.";
    const start = minutes(day.start);
    const end = minutes(day.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return `Revisa el horario del ${weekdayNames[index]}.`;
  }
  const ids = new Set();
  for (const service of value.services) {
    if (!service || typeof service.name !== "string" || !service.name.trim() || service.name.length > 60) return "Cada servicio necesita un nombre de hasta 60 caracteres.";
    if (!Number.isInteger(Number(service.duration)) || service.duration < 15 || service.duration > 240) return `La duración del servicio ${service.name} debe ser de 15 a 240 minutos.`;
    if (!Number.isFinite(Number(service.price)) || Number(service.price) < 0) return `El precio de ${service.name} no es válido.`;
    if (typeof service.id !== "string" || !/^[a-z0-9-]{1,40}$/.test(service.id) || ids.has(service.id)) return "Los identificadores de los servicios deben ser únicos.";
    ids.add(service.id);
  }
  return null;
}

async function getAvailability(date, serviceId) {
  const settings = await getSettings();
  if (!isValidDateString(date)) return { error: "La fecha no es válida.", status: 400 };
  const chosenService = settings.services.find(service => service.id === serviceId);
  if (!chosenService) return { error: "El servicio seleccionado no existe.", status: 400 };

  const dayIndex = new Date(`${date}T12:00:00`).getDay();
  const day = settings.schedule.find(item => item.day === dayIndex);
  if (!day?.enabled || settings.closedDates.includes(date)) return { date, service: chosenService, slots: [] };

  const records = await appointments.find({
    $and: [
      { $or: [{ date }, { fecha: date }] },
      { status: { $nin: ["cancelled", "canceled"] } }
    ]
  }).toArray();
  const busy = records.map(normalizeAppointment).filter(item => Number.isFinite(minutes(item.time))).map(item => {
    const from = minutes(item.time);
    return [from, from + item.duration];
  });
  const open = minutes(day.start);
  const close = minutes(day.end);
  const step = Number(settings.slotMinutes);
  const duration = Number(chosenService.duration);
  const now = businessDateTime();
  const earliest = date < now.date ? close : date === now.date ? minutes(now.time) : open;
  const slots = [];

  for (let start = open; start + duration <= close; start += step) {
    const end = start + duration;
    if (start >= earliest && !busy.some(([busyStart, busyEnd]) => start < busyEnd && end > busyStart)) {
      slots.push(timeFromMinutes(start));
    }
  }
  return { date, service: chosenService, slots };
}

app.post("/api/auth/login", loginLimiter, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  const emailMatches = email === ownerEmail.toLowerCase();
  let passwordMatches = false;
  if (ownerPasswordHash) {
    passwordMatches = await bcrypt.compare(password, ownerPasswordHash);
  } else if (ownerPassword) {
    const supplied = Buffer.from(password);
    const expected = Buffer.from(ownerPassword);
    passwordMatches = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
  }
  if (!emailMatches || !passwordMatches) return res.status(401).json({ error: "Correo o contraseña incorrectos." });
  const token = jwt.sign({ email: ownerEmail }, jwtSecret, { expiresIn: "12h" });
  return res.json({ token, owner: { email: ownerEmail } });
});

app.get("/api/public/settings", async (req, res, next) => {
  try {
    return res.json(publicSettings(await getSettings()));
  } catch (error) {
    return next(error);
  }
});

app.get("/api/public/availability", async (req, res, next) => {
  try {
    const result = await getAvailability(req.query.date, req.query.service);
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.json(result);
  } catch (error) {
    return next(error);
  }
});

app.get("/api/public/reviews", async (req, res, next) => {
  try {
    const records = await appointments.find(
      { "review.approved": true },
      { projection: { name: 1, nombre: 1, service: 1, servicio: 1, date: 1, fecha: 1, review: 1 } }
    ).sort({ "review.submittedAt": -1 }).limit(24).toArray();
    return res.json(records.map(item => ({
      name: (item.name || item.nombre || "Cliente").trim().split(/\s+/)[0],
      service: item.service || item.servicio || "",
      date: item.date || item.fecha || "",
      rating: item.review.rating,
      comment: item.review.comment
    })));
  } catch (error) {
    return next(error);
  }
});

app.post("/api/public/reviews/:token", async (req, res, next) => {
  try {
    const { token } = req.params;
    const { rating, comment } = req.body || {};
    if (!/^[a-f0-9]{64}$/i.test(token)) return res.status(400).json({ error: "El enlace de reseña no es válido." });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: "Selecciona una calificación de 1 a 5." });
    if (typeof comment !== "string" || comment.trim().length < 3 || comment.trim().length > 500) {
      return res.status(400).json({ error: "El comentario debe tener entre 3 y 500 caracteres." });
    }
    const result = await appointments.updateOne(
      { reviewToken: token, status: "completed", review: { $exists: false } },
      { $set: { review: { rating, comment: comment.trim(), submittedAt: new Date().toISOString(), approved: false } } }
    );
    if (!result.matchedCount) return res.status(404).json({ error: "El enlace ya se usó o el turno no está disponible para reseñas." });
    return res.status(201).json({ message: "¡Gracias! Tu reseña quedó pendiente de aprobación." });
  } catch (error) {
    return next(error);
  }
});

app.post("/api/public/appointments", async (req, res, next) => {
  try {
    const { name, phone, service: serviceId, date, time, notes } = req.body || {};
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) return res.status(400).json({ error: "Escribe tu nombre (entre 2 y 80 caracteres)." });
    if (typeof phone !== "string" || phone.trim().length < 6 || phone.trim().length > 30) return res.status(400).json({ error: "Escribe un teléfono válido." });
    if (typeof notes === "string" && notes.length > 300) return res.status(400).json({ error: "La nota no puede superar los 300 caracteres." });
    const settings = await getSettings();
    const chosenService = settings.services.find(item => item.id === serviceId);
    if (!chosenService) return res.status(400).json({ error: "El servicio seleccionado no existe." });
    if (!isValidDateString(date) || date < businessDateTime().date) return res.status(400).json({ error: "Selecciona una fecha válida a partir de hoy." });
    const availability = await getAvailability(date, serviceId);
    if (availability.error) return res.status(400).json({ error: availability.error });
    if (!availability.slots.includes(time)) return res.status(409).json({ error: "Ese horario ya no está disponible. Elige otro." });

    const appointment = {
      date,
      time,
      name: name.trim(),
      phone: phone.trim(),
      service: chosenService.name,
      serviceId: chosenService.id,
      duration: Number(chosenService.duration),
      price: Number(chosenService.price),
      status: "pending",
      notes: typeof notes === "string" ? notes.trim() : "",
      createdAt: new Date().toISOString()
    };
    const lockId = new ObjectId();
    const startMinutes = minutes(time);
    const lockMinutes = [];
    for (let minute = startMinutes; minute < startMinutes + appointment.duration; minute += 5) {
      lockMinutes.push({
        date,
        minute,
        bookingId: lockId,
        expiresAt: new Date(Date.now() + 60 * 1000)
      });
    }
    try {
      await bookingLocks.insertMany(lockMinutes, { ordered: true });
    } catch (error) {
      await bookingLocks.deleteMany({ bookingId: lockId });
      if (error.code === 11000) return res.status(409).json({ error: "Ese horario acaba de ser reservado. Elige otro." });
      throw error;
    }
    let result;
    try {
      result = await appointments.insertOne(appointment);
    } catch (error) {
      await bookingLocks.deleteMany({ bookingId: lockId });
      throw error;
    }
    await bookingLocks.deleteMany({ bookingId: lockId }).catch(error => {
      console.error("No se pudieron liberar los bloqueos del turno:", error);
    });
    return res.status(201).json({ message: "¡Tu solicitud de turno fue enviada!", appointment: { ...appointment, id: String(result.insertedId) } });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/admin/appointments", authenticate, async (req, res, next) => {
  try {
    const { from, to } = req.query;
    if (!isValidDateString(from) || !isValidDateString(to) || from > to) return res.status(400).json({ error: "El rango de fechas no es válido." });
    const records = await appointments.find({
      $or: [
        { date: { $gte: from, $lte: to } },
        { fecha: { $gte: from, $lte: to } }
      ]
    }).sort({ date: 1, time: 1 }).toArray();
    return res.json(records.map(normalizeAppointment));
  } catch (error) {
    return next(error);
  }
});

app.get("/api/admin/statistics", authenticate, async (req, res, next) => {
  try {
    const month = typeof req.query.month === "string" ? req.query.month : "";
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ error: "El mes seleccionado no es válido." });
    const [year, monthNumber] = month.split("-").map(Number);
    const from = `${month}-01`;
    const to = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
    const records = await appointments.find({
      $or: [
        { date: { $gte: from, $lte: to } },
        { fecha: { $gte: from, $lte: to } }
      ]
    }).toArray();
    const stats = { total: records.length, pending: 0, confirmed: 0, completed: 0, cancelled: 0, noShow: 0, revenue: 0, reviews: 0, ratingTotal: 0, services: {} };
    for (const item of records) {
      const appointment = normalizeAppointment(item);
      if (appointment.status === "pending") stats.pending++;
      if (appointment.status === "confirmed") stats.confirmed++;
      if (appointment.status === "completed") {
        stats.completed++;
        stats.revenue += appointment.price;
      }
      if (appointment.status === "cancelled" || appointment.status === "canceled") stats.cancelled++;
      if (appointment.status === "no_show") stats.noShow++;
      if (item.review) {
        stats.reviews++;
        stats.ratingTotal += Number(item.review.rating) || 0;
      }
      if (appointment.service) {
        stats.services[appointment.service] = (stats.services[appointment.service] || 0) + 1;
      }
    }
    stats.averageRating = stats.reviews ? Number((stats.ratingTotal / stats.reviews).toFixed(1)) : 0;
    delete stats.ratingTotal;
    return res.json(stats);
  } catch (error) {
    return next(error);
  }
});

app.get("/api/admin/reviews", authenticate, async (req, res, next) => {
  try {
    const records = await appointments.find(
      { review: { $exists: true }, "review.approved": { $ne: true }, "review.rejected": { $ne: true } },
      { projection: { name: 1, nombre: 1, service: 1, servicio: 1, date: 1, fecha: 1, review: 1 } }
    ).sort({ "review.submittedAt": -1 }).toArray();
    return res.json(records.map(item => ({
      id: String(item._id),
      name: item.name || item.nombre || "Cliente",
      service: item.service || item.servicio || "",
      date: item.date || item.fecha || "",
      rating: item.review.rating,
      comment: item.review.comment,
      submittedAt: item.review.submittedAt
    })));
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/admin/reviews/:id", authenticate, async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "La reseña no es válida." });
    if (typeof req.body?.approved !== "boolean") return res.status(400).json({ error: "Indica si la reseña debe aprobarse." });
    const result = await appointments.updateOne(
      { _id: new ObjectId(req.params.id), review: { $exists: true } },
      { $set: { "review.approved": req.body.approved, "review.rejected": !req.body.approved } }
    );
    if (!result.matchedCount) return res.status(404).json({ error: "No se encontró la reseña." });
    return res.json({ message: req.body.approved ? "Reseña publicada." : "Reseña ocultada." });
  } catch (error) {
    return next(error);
  }
});

app.patch("/api/admin/appointments/:id", authenticate, async (req, res, next) => {
  try {
    const statuses = ["pending", "confirmed", "cancelled", "completed", "no_show"];
    if (!statuses.includes(req.body?.status)) return res.status(400).json({ error: "El estado seleccionado no es válido." });
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "El turno no es válido." });
    const result = await appointments.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: { status: req.body.status, updatedAt: new Date().toISOString() } }
    );
    if (!result.matchedCount) return res.status(404).json({ error: "No se encontró el turno." });
    let reviewToken;
    if (req.body.status === "completed") {
      const candidate = crypto.randomBytes(32).toString("hex");
      await appointments.updateOne(
        { _id: new ObjectId(req.params.id), $or: [{ reviewToken: { $exists: false } }, { reviewToken: null }] },
        { $set: { reviewToken: candidate } }
      );
      const appointment = await appointments.findOne(
        { _id: new ObjectId(req.params.id) },
        { projection: { reviewToken: 1 } }
      );
      reviewToken = appointment?.reviewToken;
    }
    return res.json({ message: "Estado del turno actualizado.", reviewToken });
  } catch (error) {
    return next(error);
  }
});

app.get("/api/admin/settings", authenticate, async (req, res, next) => {
  try {
    const settings = await getSettings();
    const { _id, ...value } = settings;
    return res.json(value);
  } catch (error) {
    return next(error);
  }
});

app.put("/api/admin/settings", authenticate, async (req, res, next) => {
  try {
    const errorMessage = validateSettings(req.body);
    if (errorMessage) return res.status(400).json({ error: errorMessage });
    const settings = {
      ...req.body,
      shopName: req.body.shopName.trim(),
      address: typeof req.body.address === "string" ? req.body.address.trim().slice(0, 120) : "",
      phone: typeof req.body.phone === "string" ? req.body.phone.trim().slice(0, 30) : "",
      publicNote: typeof req.body.publicNote === "string" ? req.body.publicNote.trim().slice(0, 240) : "",
      slotMinutes: Number(req.body.slotMinutes),
      services: req.body.services.map(service => ({
        id: service.id,
        name: service.name.trim(),
        duration: Number(service.duration),
        price: Number(service.price)
      })),
      schedule: req.body.schedule.map(day => ({
        day: Number(day.day),
        enabled: day.enabled,
        start: day.start,
        end: day.end
      })),
      closedDates: [...new Set(req.body.closedDates)]
    };
    await settingsCollection.updateOne({ _id: "main" }, { $set: settings }, { upsert: true });
    return res.json({ message: "Configuración guardada.", settings });
  } catch (error) {
    return next(error);
  }
});

const frontendBuild = path.resolve(__dirname, "..", "FrontEnd", "BarberCarlos", "dist");
const frontendIndex = path.join(frontendBuild, "index.html");
app.use(express.static(frontendBuild));
app.get("*", (req, res) => {
  if (req.path === "/api" || req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Endpoint no encontrado." });
  }
  if (!fs.existsSync(frontendIndex)) {
    return res.status(404).send("El frontend se publica como un servicio separado.");
  }
  return res.sendFile(frontendIndex);
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  return res.status(500).json({ error: "Ocurrió un error interno. Intenta de nuevo." });
});

async function start() {
  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const database = client.db(process.env.MONGODB_DB || "BarberCarlos");
  appointments = database.collection("turnos");
  settingsCollection = database.collection("barber_settings");
  bookingLocks = database.collection("barber_booking_locks");
  await bookingLocks.createIndex({ date: 1, minute: 1 }, { unique: true });
  await bookingLocks.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  app.listen(port, () => console.log(`Barber Carlos disponible en http://localhost:${port}`));
}

start().catch(error => {
  console.error("No se pudo iniciar la aplicación:", error);
  process.exitCode = 1;
});
