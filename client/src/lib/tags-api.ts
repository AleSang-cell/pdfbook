import type { CreateTagInput, Tag } from "@pdfbook/shared";
import { apiFetch } from "./api";

export function listTags(options: { signal?: AbortSignal } = {}): Promise<Tag[]> {
  return apiFetch<Tag[]>("/tags", { signal: options.signal });
}

/** Rechaza con TAG_NAME_TAKEN (409) si ya existe una con ese nombre (sin distinguir mayúsculas) */
export function createTag(name: string): Promise<Tag> {
  const input: CreateTagInput = { name };
  return apiFetch<Tag>("/tags", { method: "POST", json: input });
}
