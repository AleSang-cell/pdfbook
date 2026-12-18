import { createTagSchema } from "@pdfbook/shared";
import { Router } from "express";
import { getUserId, requireAuth } from "../middleware/require-auth.js";
import * as tagsService from "../services/tags.js";

export const tagsRouter = Router();

tagsRouter.use(requireAuth);

tagsRouter.get("/", async (req, res) => {
  res.json(await tagsService.listTags(getUserId(req)));
});

tagsRouter.post("/", async (req, res) => {
  const input = createTagSchema.parse(req.body);
  res.status(201).json(await tagsService.createTag(getUserId(req), input));
});
