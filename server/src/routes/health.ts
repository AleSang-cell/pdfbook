import type { HealthResponse } from "@pdfbook/shared";
import { sql } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";

export const healthRouter = Router();

async function checkDb(): Promise<HealthResponse["db"]> {
  try {
    await db.execute(sql`SELECT 1`);
    return "ok";
  } catch (error) {
    console.error("La base de datos no responde:", error);
    return "error";
  }
}

healthRouter.get("/", async (_req, res) => {
  const dbStatus = await checkDb();
  const body: HealthResponse = {
    status: "ok",
    db: dbStatus,
    timestamp: new Date().toISOString(),
  };
  res.status(dbStatus === "ok" ? 200 : 503).json(body);
});
