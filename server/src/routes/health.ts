import type { HealthResponse } from "@pdfbook/shared";
import { Router } from "express";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  const body: HealthResponse = { status: "ok", timestamp: new Date().toISOString() };
  res.json(body);
});
