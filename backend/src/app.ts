import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";

import authRouter from "./auth/routes.js";
import charactersRouter from "./characters/routes.js";
import inventoryRouter from "./inventory/routes.js";
import rankingRouter from "./ranking/routes.js";

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(morgan("dev"));

app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, service: "backend" });
});

app.get("/api/v1", (_req, res) => {
  res.status(200).json({ message: "Diablo-like backend API" });
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/characters", charactersRouter);
app.use("/api/v1/characters/:characterId/inventory", inventoryRouter);
app.use("/api/v1/ranking", rankingRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
});

export default app;