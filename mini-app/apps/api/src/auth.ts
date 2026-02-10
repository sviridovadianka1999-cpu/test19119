import jwt from "jsonwebtoken";
import { Request, Response, NextFunction } from "express";
import { config } from "./config.js";
import { prisma } from "./prisma.js";

export type AuthPayload = {
  userId: string;
  telegramUserId: string;
};

export function signToken(payload: AuthPayload) {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: "30d" });
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const token = header.replace("Bearer ", "").trim();
  try {
    const payload = jwt.verify(token, config.jwtSecret) as AuthPayload;
    (req as Request & { auth: AuthPayload }).auth = payload;
    return next();
  } catch (error) {
    return res.status(401).json({ error: "invalid_token" });
  }
}

export async function adminMiddleware(req: Request, res: Response, next: NextFunction) {
  const auth = (req as Request & { auth?: AuthPayload }).auth;
  if (!auth) {
    return res.status(401).json({ error: "unauthorized" });
  }
  const admin = await prisma.admin.findUnique({ where: { telegramUserId: auth.telegramUserId } });
  if (!admin) {
    return res.status(403).json({ error: "forbidden" });
  }
  return next();
}
