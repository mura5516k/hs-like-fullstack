import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { env } from "../config/env.js";

export type AuthenticatedRequest = Request & {
  user?: {
    userId: string;
    email: string;
  };
};

type JwtPayload = {
  sub: string;
  email: string;
};

export const requireAuth = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const header = req.header("authorization");

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const token = header.slice(7);

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    req.user = {
      userId: payload.sub,
      email: payload.email
    };
    return next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
};