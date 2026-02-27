import { Router } from "express";
import { z } from "zod";

import { prisma } from "../lib/prisma.js";
import type { AuthenticatedRequest } from "../auth/require-auth.js";
import { requireAuth } from "../auth/require-auth.js";

const charactersRouter = Router();

const createCharacterSchema = z.object({
  name: z.string().trim().min(1).max(20)
});

const updateCharacterSchema = z
  .object({
    name: z.string().trim().min(1).max(20).optional(),
    level: z.number().int().min(1).max(100).optional(),
    exp: z.number().int().min(0).optional(),
    hp: z.number().int().min(0).optional(),
    maxHp: z.number().int().min(1).optional(),
    posX: z.number().finite().optional(),
    posY: z.number().finite().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required"
  });

const characterSelect = {
  id: true,
  name: true,
  level: true,
  exp: true,
  hp: true,
  maxHp: true,
  posX: true,
  posY: true,
  createdAt: true,
  updatedAt: true
} as const;

charactersRouter.get("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const characters = await prisma.character.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: characterSelect
  });

  return res.status(200).json({ characters });
});

charactersRouter.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.userId;

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const parsed = createCharacterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", details: parsed.error.flatten() });
  }

  const character = await prisma.character.create({
    data: {
      name: parsed.data.name,
      userId
    },
    select: characterSelect
  });

  return res.status(201).json({ character });
});

charactersRouter.put("/:id", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.userId;
  const characterId = req.params.id;

  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const parsed = updateCharacterSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", details: parsed.error.flatten() });
  }

  const existing = await prisma.character.findFirst({
    where: {
      id: characterId,
      userId
    },
    select: { id: true }
  });

  if (!existing) {
    return res.status(404).json({ error: "Character not found" });
  }

  const character = await prisma.character.update({
    where: { id: characterId },
    data: parsed.data,
    select: characterSelect
  });

  return res.status(200).json({ character });
});

export default charactersRouter;