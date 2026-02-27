import { ItemSlot } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";

import type { AuthenticatedRequest } from "../auth/require-auth.js";
import { requireAuth } from "../auth/require-auth.js";
import { prisma } from "../lib/prisma.js";

const inventoryRouter = Router({ mergeParams: true });

const paramsSchema = z.object({
  characterId: z.string().min(1),
  itemId: z.string().min(1).optional()
});

const createItemSchema = z.object({
  name: z.string().trim().min(1).max(40),
  slot: z.nativeEnum(ItemSlot),
  rarity: z.string().trim().min(1).max(20).default("common"),
  attack: z.number().int().min(0).max(9999).default(0),
  defense: z.number().int().min(0).max(9999).default(0),
  quantity: z.number().int().min(1).max(999).default(1)
});

const itemSelect = {
  id: true,
  name: true,
  slot: true,
  rarity: true,
  attack: true,
  defense: true,
  quantity: true,
  isEquipped: true,
  createdAt: true,
  updatedAt: true
} as const;

const assertOwnedCharacter = async (userId: string, characterId: string) => {
  const character = await prisma.character.findFirst({
    where: { id: characterId, userId },
    select: { id: true }
  });

  return Boolean(character);
};

inventoryRouter.get("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const params = paramsSchema.safeParse(req.params);
  if (!params.success || !params.data.characterId) {
    return res.status(400).json({ error: "Invalid character id" });
  }

  const { characterId } = params.data;

  const isOwned = await assertOwnedCharacter(userId, characterId);
  if (!isOwned) {
    return res.status(404).json({ error: "Character not found" });
  }

  const items = await prisma.inventoryItem.findMany({
    where: { characterId },
    orderBy: [{ isEquipped: "desc" }, { updatedAt: "desc" }],
    select: itemSelect
  });

  return res.status(200).json({ items });
});

inventoryRouter.post("/", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const params = paramsSchema.safeParse(req.params);
  if (!params.success || !params.data.characterId) {
    return res.status(400).json({ error: "Invalid character id" });
  }

  const parsed = createItemSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid request", details: parsed.error.flatten() });
  }

  const { characterId } = params.data;

  const isOwned = await assertOwnedCharacter(userId, characterId);
  if (!isOwned) {
    return res.status(404).json({ error: "Character not found" });
  }

  const item = await prisma.inventoryItem.create({
    data: {
      characterId,
      ...parsed.data
    },
    select: itemSelect
  });

  return res.status(201).json({ item });
});

inventoryRouter.put("/:itemId/equip", requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.user?.userId;
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const params = paramsSchema.safeParse(req.params);
  if (!params.success || !params.data.characterId || !params.data.itemId) {
    return res.status(400).json({ error: "Invalid path params" });
  }

  const { characterId, itemId } = params.data;

  const isOwned = await assertOwnedCharacter(userId, characterId);
  if (!isOwned) {
    return res.status(404).json({ error: "Character not found" });
  }

  const target = await prisma.inventoryItem.findFirst({
    where: {
      id: itemId,
      characterId
    },
    select: {
      id: true,
      slot: true
    }
  });

  if (!target) {
    return res.status(404).json({ error: "Item not found" });
  }

  const [, item] = await prisma.$transaction([
    prisma.inventoryItem.updateMany({
      where: {
        characterId,
        slot: target.slot,
        isEquipped: true
      },
      data: { isEquipped: false }
    }),
    prisma.inventoryItem.update({
      where: { id: target.id },
      data: { isEquipped: true },
      select: itemSelect
    })
  ]);

  return res.status(200).json({ item });
});

export default inventoryRouter;