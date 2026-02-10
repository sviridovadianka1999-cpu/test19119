import dotenv from "dotenv";

dotenv.config();

export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: process.env.DATABASE_URL ?? "",
  jwtSecret: process.env.JWT_SECRET ?? "dev-secret",
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN ?? "",
  adminChatId: process.env.ADMIN_CHAT_ID ?? "",
  baseUrl: process.env.BASE_URL ?? "http://localhost:5173",
  bookingDurationMin: Number(process.env.BOOKING_DURATION_MIN ?? 120),
  maxGuests: Number(process.env.MAX_GUESTS ?? 12),
  devBypassAuth: process.env.DEV_BYPASS_AUTH === "true",
  gsWebAppUrl: process.env.GS_WEBAPP_URL ?? "",
  gsApiKey: process.env.GS_API_KEY ?? "",
  cloudinaryUrl: process.env.CLOUDINARY_URL ?? "",
  cloudinaryFolder: process.env.CLOUDINARY_FOLDER ?? "nude-bar/posts"
};
