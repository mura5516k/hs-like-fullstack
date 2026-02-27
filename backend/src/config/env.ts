import dotenv from "dotenv";

dotenv.config();

const defaultPort = 3000;
const parsedPort = Number(process.env.PORT ?? defaultPort);

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  PORT: Number.isNaN(parsedPort) ? defaultPort : parsedPort,
  DATABASE_URL: process.env.DATABASE_URL ?? "",
  JWT_SECRET: process.env.JWT_SECRET ?? ""
};
