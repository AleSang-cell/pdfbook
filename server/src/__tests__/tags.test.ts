import type { ApiError, Tag } from "@pdfbook/shared";
import { describe, expect, it } from "vitest";
import { api, bearer, registerUser } from "./helpers.js";

const postTag = (token: string, body: object) =>
  api().post("/tags").set("Authorization", bearer(token)).send(body);

describe("POST /tags", () => {
  it("crea la etiqueta con el nombre recortado: 201 Tag", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const res = await postTag(token, { name: "  Física " });
    expect(res.status).toBe(201);
    expect(res.body).toEqual<Tag>({ id: expect.any(String), name: "Física" });
  });

  it("el mismo nombre con otras mayúsculas → 409 TAG_NAME_TAKEN", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    await postTag(token, { name: "Física" });
    const res = await postTag(token, { name: "FÍSICA" });
    expect(res.status).toBe(409);
    expect((res.body as ApiError).error.code).toBe("TAG_NAME_TAKEN");
  });

  it("el mismo nombre en otro usuario se permite", async () => {
    const a = await registerUser("a@pdfbook.test");
    const b = await registerUser("b@pdfbook.test");
    await postTag(a.token, { name: "Física" });
    expect((await postTag(b.token, { name: "Física" })).status).toBe(201);
  });

  it("nombre inválido → 400", async () => {
    const { token } = await registerUser("a@pdfbook.test");
    const res = await postTag(token, { name: "   " });
    expect(res.status).toBe(400);
    expect((res.body as ApiError).error.details).toHaveProperty("name");
  });
});

describe("GET /tags", () => {
  it("devuelve solo las del usuario, ordenadas sin distinguir mayúsculas", async () => {
    const a = await registerUser("a@pdfbook.test");
    const b = await registerUser("b@pdfbook.test");
    for (const name of ["zeta", "Beta", "alfa"]) await postTag(a.token, { name });
    await postTag(b.token, { name: "Ajena" });

    const res = await api().get("/tags").set("Authorization", bearer(a.token));
    expect(res.status).toBe(200);
    expect((res.body as Tag[]).map((tag) => tag.name)).toEqual(["alfa", "Beta", "zeta"]);
  });
});
