import { z } from "zod";

export const TAG_NAME_MAX = 40;

export const tagNameSchema = z
  .string({ error: "El nombre de la etiqueta es obligatorio" })
  .trim()
  .min(1, { error: "El nombre de la etiqueta es obligatorio" })
  .max(TAG_NAME_MAX, {
    error: `El nombre de la etiqueta puede tener hasta ${TAG_NAME_MAX} caracteres`,
  });

export const createTagSchema = z.object(
  { name: tagNameSchema },
  { error: "El cuerpo de la solicitud debe ser un objeto JSON" },
);

export type CreateTagInput = z.infer<typeof createTagSchema>;

export type Tag = {
  id: string;
  name: string;
};
