import { Router } from "express";
import { z } from "zod";

import { prisma } from "../lib/prisma.js";

const rankingRouter = Router();

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.enum(["level", "exp"]).default("level")
});

rankingRouter.get("/", async (req, res) => {
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid query", details: parsed.error.flatten() });
  }

  const { limit, sortBy } = parsed.data;

  const rankings = await prisma.character.findMany({
    take: limit,
    orderBy:
      sortBy === "exp"
        ? [{ exp: "desc" }, { level: "desc" }, { updatedAt: "asc" }]
        : [{ level: "desc" }, { exp: "desc" }, { updatedAt: "asc" }],
    select: {
      id: true,
      name: true,
      level: true,
      exp: true,
      updatedAt: true
    }
  });

  const rows = rankings.map((character, index) => ({
    rank: index + 1,
    ...character
  }));

  return res.status(200).json({
    sortBy,
    limit,
    total: rows.length,
    rankings: rows
  });
});

export default rankingRouter;