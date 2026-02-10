import express from "express";
import cors from "cors";
import { z } from "zod";
import multer from "multer";
import xlsx from "xlsx";
import { v2 as cloudinary } from "cloudinary";
import { Readable } from "stream";
import { prisma } from "./prisma.js";
import { config } from "./config.js";
import { authMiddleware, adminMiddleware, signToken } from "./auth.js";
import { extractTelegramUser, notifyAdmin, validateInitData } from "./telegram.js";
import { gsBookings } from "./gsBookings.js";

const app = express();

app.use(cors({ origin: config.baseUrl, credentials: true }));
app.use(express.json());

cloudinary.config(true);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }
});

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }
});

const authSchema = z.object({
  initData: z.string().optional(),
  devUser: z
    .object({
      id: z.number(),
      first_name: z.string().optional(),
      last_name: z.string().optional(),
      username: z.string().optional()
    })
    .optional()
});

app.post("/auth/telegram", async (req, res) => {
  const parsed = authSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const { initData, devUser } = parsed.data;
  let telegramUser = null;
  if (initData && validateInitData(initData, config.telegramBotToken)) {
    telegramUser = extractTelegramUser(initData);
  } else if (config.devBypassAuth && devUser) {
    telegramUser = devUser;
  }
  if (!telegramUser) {
    return res.status(401).json({ error: "invalid_init_data" });
  }
  const name = [telegramUser.first_name, telegramUser.last_name].filter(Boolean).join(" ");
  const user = await prisma.user.upsert({
    where: { telegramUserId: String(telegramUser.id) },
    update: { name },
    create: { telegramUserId: String(telegramUser.id), name }
  });
  const token = signToken({ userId: user.id, telegramUserId: user.telegramUserId });
  return res.json({ token, user });
});

app.get("/tables", async (_req, res) => {
  const tables = await prisma.table.findMany({ orderBy: { number: "asc" } });
  return res.json(tables);
});

const availabilityQuery = z.object({
  date: z.string(),
  time: z.string(),
  guestCount: z.coerce.number().int().min(1)
});

const formatGsDateTime = (date: string, time: string) => {
  const isoMatch = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${day}.${month}.${year} ${time}`;
  }
  return `${date} ${time}`;
};

const parseGsDateTime = (value: string) => {
  const match = value.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (match) {
    const [, day, month, year, hour = "00", minute = "00", second = "00"] = match;
    return new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute),
      Number(second)
    );
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
};

app.get("/availability", async (req, res) => {
  const parsed = availabilityQuery.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_query" });
  }
  const { date, time, guestCount } = parsed.data;
  const gsDateTime = formatGsDateTime(date, time);

  const tables = await prisma.table.findMany({ orderBy: { number: "asc" } });
  let busyTables: number[] = [];
  try {
    const gsAvailability = await gsBookings.availability(gsDateTime);
    busyTables = gsAvailability.busyTables;
  } catch {
    return res.status(502).json({ error: "gs_unavailable" });
  }

  const items = tables.map((table) => {
    if (guestCount > table.capacityMax) {
      return { tableId: table.id, status: "unavailable", reason: "не вмещает" };
    }
    if (busyTables.includes(table.number)) {
      return { tableId: table.id, status: "unavailable", reason: "занято" };
    }
    return { tableId: table.id, status: "available", reason: "" };
  });

  const startAt = new Date(`${date}T${time}:00`);
  const endAt = new Date(startAt.getTime() + config.bookingDurationMin * 60 * 1000);
  return res.json({ startAt, endAt, items });
});

const reservationSchema = z.object({
  date: z.string(),
  time: z.string(),
  guestCount: z.number().int().min(1),
  tableId: z.string(),
  name: z.string().min(2),
  phone: z.string().min(6),
  comment: z.string().optional(),
  deposit: z.number().int().min(0).optional()
});

const calculateDeposit = (guestCount: number) => {
  if (guestCount <= 0) return 0;
  if (guestCount === 1) return 2000;
  if (guestCount === 2) return 3000;
  if (guestCount === 3) return 4000;
  return guestCount * 1000;
};

app.post("/reservations", authMiddleware, async (req, res) => {
  const parsed = reservationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const { date, time, guestCount, tableId, name, phone, comment } = parsed.data;
  const deposit = calculateDeposit(guestCount);
  if (guestCount > config.maxGuests) {
    return res.status(400).json({ error: "guest_limit" });
  }
  const auth = (req as express.Request & { auth: { telegramUserId: string } }).auth;
  const table = await prisma.table.findUnique({ where: { id: tableId } });
  if (!table) {
    return res.status(404).json({ error: "table_not_found" });
  }
  if (guestCount > table.capacityMax) {
    return res.status(400).json({ error: "capacity_exceeded" });
  }

  const datetime = formatGsDateTime(date, time);
  try {
    await gsBookings.create({
      datetime,
      table: table.number,
      name,
      phone,
      tgid: auth.telegramUserId,
      guests: guestCount,
      comment: comment ?? "",
      deposit
    });
  } catch (error) {
    if (gsBookings.isGsError(error)) {
      if (error.code === "already_booked") {
        return res.status(409).json({ error: "active_reservation" });
      }
      if (error.code === "table_busy") {
        return res.status(409).json({ error: "conflict" });
      }
      if (error.code === "unauthorized") {
        return res.status(502).json({ error: "gs_unauthorized" });
      }
    }
    return res.status(500).json({ error: "server_error" });
  }

  const startAt = new Date(`${date}T${time}:00`);
  const endAt = new Date(startAt.getTime() + config.bookingDurationMin * 60 * 1000);
  return res.json({
    reservation: {
      id: `gs:${auth.telegramUserId}`,
      startAt,
      endAt,
      guestCount,
      deposit,
      status: "confirmed",
      table
    }
  });
});

app.get("/reservations/my", authMiddleware, async (req, res) => {
  const auth = (req as express.Request & { auth: { telegramUserId: string } }).auth;
  try {
    const data = await gsBookings.getByTgId(auth.telegramUserId);
    if (!data.reservation) {
      return res.json([]);
    }
    const startAt = parseGsDateTime(data.reservation.datetime);
    const endAt = new Date(startAt.getTime() + config.bookingDurationMin * 60 * 1000);
    const table = await prisma.table.findFirst({ where: { number: data.reservation.table } });
    const fallbackTable = {
      id: `gs-${data.reservation.table}`,
      number: data.reservation.table,
      capacityMax: Math.max(data.reservation.guests, 1),
      positionMeta: { x: 0, y: 0, w: 0, h: 0, label: String(data.reservation.table) }
    };
    return res.json([
      {
        id: `gs:${auth.telegramUserId}`,
        startAt,
        endAt,
        guestCount: data.reservation.guests,
        deposit: calculateDeposit(data.reservation.guests),
        status: "confirmed",
        table: table ?? fallbackTable
      }
    ]);
  } catch (error) {
    if (gsBookings.isGsError(error) && error.code === "unauthorized") {
      return res.status(502).json({ error: "gs_unauthorized" });
    }
    return res.status(500).json({ error: "server_error" });
  }
});

app.post("/reservations/:id/cancel", authMiddleware, async (req, res) => {
  const auth = (req as express.Request & { auth: { telegramUserId: string } }).auth;
  try {
    await gsBookings.remove(auth.telegramUserId);
  } catch (error) {
    if (gsBookings.isGsError(error)) {
      if (error.code === "not_found") {
        return res.status(404).json({ error: "not_found" });
      }
      if (error.code === "unauthorized") {
        return res.status(502).json({ error: "gs_unauthorized" });
      }
    }
    return res.status(500).json({ error: "server_error" });
  }
  return res.json({
    reservation: {
      id: `gs:${auth.telegramUserId}`,
      startAt: new Date(),
      endAt: new Date(),
      guestCount: 1,
      deposit: 0,
      status: "cancelled",
      table: {
        id: "gs-0",
        number: 0,
        capacityMax: 1,
        positionMeta: { x: 0, y: 0, w: 0, h: 0, label: "0" }
      }
    }
  });
});

app.get("/events", async (_req, res) => {
  const events = await prisma.event.findMany({
    where: { isActive: true },
    orderBy: { startAt: "asc" }
  });
  return res.json(events);
});

app.get("/posts", async (_req, res) => {
  const posts = await prisma.post.findMany({
    where: { isActive: true },
    orderBy: [{ pinned: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }]
  });
  return res.json(posts);
});

app.get("/posts/:id", async (req, res) => {
  const post = await prisma.post.findUnique({ where: { id: req.params.id } });
  if (!post || !post.isActive) {
    return res.status(404).json({ error: "not_found" });
  }
  return res.json(post);
});

app.get("/afisha", async (_req, res) => {
  const items = await prisma.afishaItem.findMany({ orderBy: { createdAt: "desc" } });
  return res.json(items);
});

app.get("/promotions", async (_req, res) => {
  const promotions = await prisma.promotion.findMany({
    where: { isActive: true },
    orderBy: { createdAt: "desc" }
  });
  return res.json(promotions);
});

app.get("/menu", async (_req, res) => {
  const categories = await prisma.menuCategory.findMany({
    include: { items: { orderBy: { name: "asc" } } },
    orderBy: { sortOrder: "asc" }
  });
  return res.json(categories);
});

const banquetSchema = z.object({
  date: z.string(),
  guestCount: z.number().int().min(1),
  budget: z.number().int().positive().optional(),
  contact: z.string().min(4),
  comment: z.string().optional()
});

app.post("/banquet-leads", async (req, res) => {
  const parsed = banquetSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const { date, guestCount, budget, contact, comment } = parsed.data;
  const lead = await prisma.banquetLead.create({
    data: {
      date: new Date(date),
      guestCount,
      budget,
      contact,
      comment
    }
  });
  await notifyAdmin(`Новая заявка на банкет: ${guestCount} гостей, дата ${date}, контакт ${contact}.`);
  return res.json({ lead });
});

const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().optional(),
  contact: z.string().optional()
});

app.post("/feedback", async (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const feedback = await prisma.feedback.create({ data: parsed.data });
  await notifyAdmin(`Новый отзыв: ${feedback.rating}/5. ${feedback.comment ?? ""}`.trim());
  return res.json({ feedback });
});

app.get("/loyalty", authMiddleware, async (req, res) => {
  const auth = (req as express.Request & { auth: { userId: string } }).auth;
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    include: { loyaltyHistory: { orderBy: { createdAt: "desc" } } }
  });
  if (!user) {
    return res.status(404).json({ error: "not_found" });
  }
  return res.json({ balance: user.loyaltyBalance, history: user.loyaltyHistory });
});

app.get("/admin/reservations", authMiddleware, adminMiddleware, async (_req, res) => {
  try {
    const data = await gsBookings.adminListBookingsUpcoming();
    return res.json(data.bookings);
  } catch (error) {
    if (gsBookings.isGsError(error) && error.code === "unauthorized") {
      return res.status(502).json({ error: "gs_unauthorized" });
    }
    return res.status(500).json({ error: "server_error" });
  }
});

app.post("/admin/reservations/:id/status", authMiddleware, adminMiddleware, async (req, res) => {
  const body = z.object({ status: z.enum(["pending", "confirmed", "cancelled", "no_show"]) }).safeParse(req.body);
  if (!body.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  return res.json({ ok: true });
});

app.post("/admin/reservations/:tgId/update", authMiddleware, adminMiddleware, async (req, res) => {
  const parsed = z
    .object({
      patch: z
        .object({
          datetime: z.string().optional(),
          table: z.number().int().optional(),
          name: z.string().optional(),
          phone: z.string().optional(),
          guests: z.number().int().optional(),
          comment: z.string().nullable().optional(),
          deposit: z.number().int().nullable().optional()
        })
        .refine((patch) => Object.keys(patch).length > 0, "empty_patch")
    })
    .safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }

  try {
    await gsBookings.adminUpdateBookingByTgId(req.params.tgId, parsed.data.patch);
    return res.json({ ok: true });
  } catch (error) {
    if (gsBookings.isGsError(error)) {
      if (error.code === "not_found") return res.status(404).json({ error: "not_found" });
      if (error.code === "unauthorized") return res.status(502).json({ error: "gs_unauthorized" });
      if (error.code === "table_busy") return res.status(409).json({ error: "conflict" });
    }
    return res.status(500).json({ error: "server_error" });
  }
});

app.delete("/admin/reservations/:tgId", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await gsBookings.adminDeleteBookingByTgId(req.params.tgId);
    return res.json({ ok: true });
  } catch (error) {
    if (gsBookings.isGsError(error)) {
      if (error.code === "not_found") return res.status(404).json({ error: "not_found" });
      if (error.code === "unauthorized") return res.status(502).json({ error: "gs_unauthorized" });
    }
    return res.status(500).json({ error: "server_error" });
  }
});

app.get("/admin/events", authMiddleware, adminMiddleware, async (_req, res) => {
  const events = await prisma.event.findMany({ orderBy: { startAt: "asc" } });
  return res.json(events);
});

app.post("/admin/events", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    title: z.string().min(2),
    startAt: z.string(),
    imageUrl: z.string().optional(),
    description: z.string().optional(),
    isActive: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const event = await prisma.event.create({
    data: {
      title: parsed.data.title,
      startAt: new Date(parsed.data.startAt),
      imageUrl: parsed.data.imageUrl,
      description: parsed.data.description,
      isActive: parsed.data.isActive ?? true
    }
  });
  return res.json(event);
});

app.put("/admin/events/:id", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    title: z.string().min(2),
    startAt: z.string(),
    imageUrl: z.string().optional(),
    description: z.string().optional(),
    isActive: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const event = await prisma.event.update({
    where: { id: req.params.id },
    data: {
      title: parsed.data.title,
      startAt: new Date(parsed.data.startAt),
      imageUrl: parsed.data.imageUrl,
      description: parsed.data.description,
      isActive: parsed.data.isActive ?? true
    }
  });
  return res.json(event);
});

app.delete("/admin/events/:id", authMiddleware, adminMiddleware, async (req, res) => {
  await prisma.event.delete({ where: { id: req.params.id } });
  return res.json({ ok: true });
});


app.post("/admin/uploads/image", authMiddleware, adminMiddleware, (req, res) => {
  imageUpload.single("file")(req, res, async (error) => {
    if (error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "file_too_large" });
    }
    if (error) {
      return res.status(400).json({ error: "invalid_file" });
    }

    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: "file_required" });
    }

    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      return res.status(400).json({ error: "invalid_file_type" });
    }

    try {
      const imageUrl = await new Promise<string>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            folder: config.cloudinaryFolder,
            transformation: [{ width: 1080, crop: "limit" }, { quality: "auto" }, { fetch_format: "auto" }]
          },
          (uploadError, result) => {
            if (uploadError || !result?.secure_url) {
              reject(uploadError ?? new Error("upload_failed"));
              return;
            }
            resolve(result.secure_url);
          }
        );

        Readable.from(file.buffer).pipe(stream);
      });

      return res.json({ imageUrl });
    } catch {
      return res.status(502).json({ error: "upload_failed" });
    }
  });
});

app.get("/admin/posts", authMiddleware, adminMiddleware, async (_req, res) => {
  const posts = await prisma.post.findMany({
    orderBy: [{ pinned: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }]
  });
  return res.json(posts);
});

app.post("/admin/posts", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    title: z.string().min(2),
    body: z.string().min(2),
    eventDate: z.string(),
    category: z.enum(["news", "parties", "promotions"]),
    entryType: z.enum(["free", "paid"]).optional(),
    entryPrice: z.number().int().min(0).max(100000).nullable().optional(),
    imageUrl: z.string().optional(),
    buttonLabel: z.string().optional(),
    buttonUrl: z.string().optional(),
    isActive: z.boolean().optional(),
    pinned: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  if (parsed.data.category === "parties" && (parsed.data.entryType ?? "free") === "paid" && parsed.data.entryPrice == null) {
    return res.status(400).json({ error: "entry_price_required" });
  }
  const maxOrder = await prisma.post.aggregate({ _max: { sortOrder: true } });
  const nextOrder = (maxOrder._max.sortOrder ?? 0) + 1;
  const post = await prisma.post.create({
    data: {
      title: parsed.data.title,
      body: parsed.data.body,
      eventDate: new Date(parsed.data.eventDate),
      category: parsed.data.category,
      entryType: parsed.data.category === "parties" ? parsed.data.entryType ?? "free" : "free",
      entryPrice:
        parsed.data.category === "parties" && (parsed.data.entryType ?? "free") === "paid"
          ? parsed.data.entryPrice ?? null
          : null,
      imageUrl: parsed.data.imageUrl,
      buttonLabel: parsed.data.buttonLabel,
      buttonUrl: parsed.data.buttonUrl,
      isActive: parsed.data.isActive ?? true,
      pinned: parsed.data.pinned ?? false,
      sortOrder: nextOrder
    }
  });
  return res.json(post);
});

app.put("/admin/posts/:id", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    title: z.string().min(2),
    body: z.string().min(2),
    eventDate: z.string(),
    category: z.enum(["news", "parties", "promotions"]),
    entryType: z.enum(["free", "paid"]).optional(),
    entryPrice: z.number().int().min(0).max(100000).nullable().optional(),
    imageUrl: z.string().optional(),
    buttonLabel: z.string().optional(),
    buttonUrl: z.string().optional(),
    isActive: z.boolean().optional(),
    pinned: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  if (parsed.data.category === "parties" && (parsed.data.entryType ?? "free") === "paid" && parsed.data.entryPrice == null) {
    return res.status(400).json({ error: "entry_price_required" });
  }
  const post = await prisma.post.update({
    where: { id: req.params.id },
    data: {
      title: parsed.data.title,
      body: parsed.data.body,
      eventDate: new Date(parsed.data.eventDate),
      category: parsed.data.category,
      entryType: parsed.data.category === "parties" ? parsed.data.entryType ?? "free" : "free",
      entryPrice:
        parsed.data.category === "parties" && (parsed.data.entryType ?? "free") === "paid"
          ? parsed.data.entryPrice ?? null
          : null,
      imageUrl: parsed.data.imageUrl,
      buttonLabel: parsed.data.buttonLabel,
      buttonUrl: parsed.data.buttonUrl,
      isActive: parsed.data.isActive ?? true,
      pinned: parsed.data.pinned ?? false
    }
  });
  return res.json(post);
});

app.post("/admin/posts/:id/move", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({ direction: z.enum(["up", "down"]) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const current = await prisma.post.findUnique({ where: { id: req.params.id } });
  if (!current) {
    return res.status(404).json({ error: "not_found" });
  }
  const neighbors = await prisma.post.findMany({
    where: { pinned: current.pinned },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }]
  });
  const index = neighbors.findIndex((item) => item.id === current.id);
  if (index === -1) {
    return res.json({ ok: true });
  }
  const swapIndex = parsed.data.direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= neighbors.length) {
    return res.json({ ok: true });
  }
  const swapWith = neighbors[swapIndex];
  await prisma.$transaction(async (tx) => {
    await tx.post.update({ where: { id: current.id }, data: { sortOrder: swapWith.sortOrder } });
    await tx.post.update({ where: { id: swapWith.id }, data: { sortOrder: current.sortOrder } });
  });
  return res.json({ ok: true });
});

app.delete("/admin/posts/:id", authMiddleware, adminMiddleware, async (req, res) => {
  await prisma.post.delete({ where: { id: req.params.id } });
  return res.json({ ok: true });
});

app.get("/admin/afisha", authMiddleware, adminMiddleware, async (_req, res) => {
  const items = await prisma.afishaItem.findMany({ orderBy: { createdAt: "desc" } });
  return res.json(items);
});

app.post("/admin/afisha", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    body: z.string().min(2),
    imageUrl: z.string().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const item = await prisma.afishaItem.create({
    data: {
      body: parsed.data.body,
      imageUrl: parsed.data.imageUrl
    }
  });
  return res.json(item);
});

app.put("/admin/afisha/:id", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    body: z.string().min(2),
    imageUrl: z.string().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const item = await prisma.afishaItem.update({
    where: { id: req.params.id },
    data: {
      body: parsed.data.body,
      imageUrl: parsed.data.imageUrl
    }
  });
  return res.json(item);
});

app.delete("/admin/afisha/:id", authMiddleware, adminMiddleware, async (req, res) => {
  await prisma.afishaItem.delete({ where: { id: req.params.id } });
  return res.json({ ok: true });
});

app.get("/admin/promotions", authMiddleware, adminMiddleware, async (_req, res) => {
  const promos = await prisma.promotion.findMany({ orderBy: { createdAt: "desc" } });
  return res.json(promos);
});

app.post("/admin/promotions", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    title: z.string().min(2),
    body: z.string().min(2),
    startAt: z.string().optional(),
    endAt: z.string().optional(),
    isActive: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const promo = await prisma.promotion.create({
    data: {
      title: parsed.data.title,
      body: parsed.data.body,
      startAt: parsed.data.startAt ? new Date(parsed.data.startAt) : null,
      endAt: parsed.data.endAt ? new Date(parsed.data.endAt) : null,
      isActive: parsed.data.isActive ?? true
    }
  });
  return res.json(promo);
});

app.put("/admin/promotions/:id", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    title: z.string().min(2),
    body: z.string().min(2),
    startAt: z.string().optional(),
    endAt: z.string().optional(),
    isActive: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const promo = await prisma.promotion.update({
    where: { id: req.params.id },
    data: {
      title: parsed.data.title,
      body: parsed.data.body,
      startAt: parsed.data.startAt ? new Date(parsed.data.startAt) : null,
      endAt: parsed.data.endAt ? new Date(parsed.data.endAt) : null,
      isActive: parsed.data.isActive ?? true
    }
  });
  return res.json(promo);
});

app.delete("/admin/promotions/:id", authMiddleware, adminMiddleware, async (req, res) => {
  await prisma.promotion.delete({ where: { id: req.params.id } });
  return res.json({ ok: true });
});

app.get("/admin/menu", authMiddleware, adminMiddleware, async (_req, res) => {
  const categories = await prisma.menuCategory.findMany({
    include: { items: true },
    orderBy: { sortOrder: "asc" }
  });
  return res.json(categories);
});

app.post("/admin/menu/clear", authMiddleware, adminMiddleware, async (_req, res) => {
  await prisma.$transaction(async (tx) => {
    await tx.menuItem.deleteMany();
    await tx.menuCategory.deleteMany();
  });
  return res.json({ ok: true });
});

app.post("/admin/menu/category", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({ name: z.string().min(2), sortOrder: z.number().int().optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const category = await prisma.menuCategory.create({
    data: { name: parsed.data.name, sortOrder: parsed.data.sortOrder ?? 0 }
  });
  return res.json(category);
});

app.delete("/admin/menu/category/:id", authMiddleware, adminMiddleware, async (req, res) => {
  const categoryId = req.params.id;
  await prisma.$transaction(async (tx) => {
    await tx.menuItem.deleteMany({ where: { categoryId } });
    await tx.menuCategory.delete({ where: { id: categoryId } });
  });
  return res.json({ ok: true });
});

app.post("/admin/menu/item", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    categoryId: z.string(),
    name: z.string().min(2),
    description: z.string().optional(),
    price: z.number().int().positive(),
    isNew: z.boolean().optional(),
    isHit: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const item = await prisma.menuItem.create({ data: parsed.data });
  return res.json(item);
});

app.post("/admin/menu/import", authMiddleware, adminMiddleware, upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "file_required" });
  }
  let rows: Record<string, unknown>[];
  try {
    const workbook = xlsx.read(req.file.buffer, { type: "buffer" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawRows = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: "" }) as unknown[][];
    const [headerRow, ...dataRows] = rawRows;
    if (!headerRow || headerRow.length === 0) {
      return res.status(400).json({ error: "invalid_headers" });
    }
    const normalizedHeaders = headerRow.map((cell) => String(cell).trim().toLowerCase());
    const headerMap = new Map<string, number>();
    normalizedHeaders.forEach((header, index) => {
      if (!header) return;
      headerMap.set(header, index);
    });
    const getIndex = (name: string) => headerMap.get(name.toLowerCase());
    const nameIndex = getIndex("коктейль");
    const categoryIndex = getIndex("категория");
    const priceIndex = getIndex("цена");
    const descriptionIndex = getIndex("описание");
    if (nameIndex === undefined || categoryIndex === undefined || priceIndex === undefined || descriptionIndex === undefined) {
      return res.status(400).json({ error: "invalid_headers" });
    }
    rows = dataRows.map((row) => ({
      Коктейль: row[nameIndex],
      Категория: row[categoryIndex],
      Цена: row[priceIndex],
      Описание: row[descriptionIndex]
    }));
  } catch {
    return res.status(400).json({ error: "invalid_file" });
  }
  const grouped = new Map<string, { name: string; price: number; description?: string }[]>();
  for (const [index, row] of rows.entries()) {
    const name = String(row["Коктейль"] ?? "").trim();
    const category = String(row["Категория"] ?? "").trim();
    const rawPrice = String(row["Цена"] ?? "")
      .replace(",", ".")
      .replace(/[^\d.]/g, "");
    const price = Number(rawPrice);
    const description = String(row["Описание"] ?? "").trim();
    if (!name && !category && !rawPrice && !description) {
      continue;
    }
    if (!name || !category || !Number.isFinite(price)) {
      return res.status(400).json({ error: "invalid_payload", row: index + 2 });
    }
    const entry = { name, price: Math.round(price), description: description || undefined };
    if (!grouped.has(category)) {
      grouped.set(category, []);
    }
    grouped.get(category)?.push(entry);
  }
  await prisma.$transaction(async (tx) => {
    await tx.menuItem.deleteMany();
    await tx.menuCategory.deleteMany();
    let order = 0;
    for (const [categoryName, items] of grouped.entries()) {
      const category = await tx.menuCategory.create({
        data: { name: categoryName, sortOrder: order }
      });
      order += 1;
      await tx.menuItem.createMany({
        data: items.map((item) => ({
          categoryId: category.id,
          name: item.name,
          price: item.price,
          description: item.description,
          isHit: false,
          isNew: false
        }))
      });
    }
  });
  return res.json({ ok: true });
});

app.put("/admin/menu/item/:id", authMiddleware, adminMiddleware, async (req, res) => {
  const schema = z.object({
    name: z.string().min(2),
    description: z.string().optional(),
    price: z.number().int().positive(),
    isNew: z.boolean().optional(),
    isHit: z.boolean().optional()
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "invalid_payload" });
  }
  const item = await prisma.menuItem.update({ where: { id: req.params.id }, data: parsed.data });
  return res.json(item);
});

app.delete("/admin/menu/item/:id", authMiddleware, adminMiddleware, async (req, res) => {
  await prisma.menuItem.delete({ where: { id: req.params.id } });
  return res.json({ ok: true });
});

app.get("/admin/banquet-leads", authMiddleware, adminMiddleware, async (_req, res) => {
  const leads = await prisma.banquetLead.findMany({ orderBy: { createdAt: "desc" } });
  return res.json(leads);
});

app.post("/admin/banquet-leads/:id/confirm", authMiddleware, adminMiddleware, async (req, res) => {
  const lead = await prisma.banquetLead.update({
    where: { id: req.params.id },
    data: { confirmed: true }
  });
  return res.json(lead);
});

app.delete("/admin/banquet-leads/:id", authMiddleware, adminMiddleware, async (req, res) => {
  await prisma.banquetLead.delete({ where: { id: req.params.id } });
  return res.json({ ok: true });
});

app.get("/admin/feedback", authMiddleware, adminMiddleware, async (_req, res) => {
  const feedback = await prisma.feedback.findMany({ orderBy: { createdAt: "desc" } });
  return res.json(feedback);
});

app.listen(config.port, () => {
  console.log(`API running on :${config.port}`);
});
