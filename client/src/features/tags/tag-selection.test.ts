import type { Tag } from "@pdfbook/shared";
import { describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../lib/api";
import {
  addTagByName,
  emptyTagSelection,
  removeNewTag,
  resolveTagIds,
  sortTags,
  tagSelectionFromTags,
  toggleTag,
  type TagSelection,
} from "./tag-selection";

const fiction: Tag = { id: "t-fiction", name: "Ficción" };
const essays: Tag = { id: "t-essays", name: "Ensayos" };

const tagTaken = () =>
  new ApiRequestError(409, {
    code: "TAG_NAME_TAKEN",
    message: "Ya tenés una etiqueta con ese nombre",
  });

describe("sortTags y tagSelectionFromTags", () => {
  it("ordena por nombre sin distinguir mayúsculas, como GET /tags", () => {
    const zen: Tag = { id: "t-zen", name: "zen" };
    expect(sortTags([zen, fiction, essays]).map((t) => t.name)).toEqual([
      "Ensayos",
      "Ficción",
      "zen",
    ]);
  });

  it("las etiquetas de un libro son la selección inicial al editarlo", () => {
    expect(tagSelectionFromTags([fiction, essays])).toEqual({
      selectedIds: ["t-fiction", "t-essays"],
      newNames: [],
    });
  });
});

describe("addTagByName", () => {
  it("agrega un nombre nuevo, sin los espacios de los costados", () => {
    const result = addTagByName(emptyTagSelection, [fiction], "  Historia ");
    expect(result).toEqual({ ok: true, selection: { selectedIds: [], newNames: ["Historia"] } });
  });

  it("si coincide con una existente sin distinguir mayúsculas, elige la existente", () => {
    const result = addTagByName(emptyTagSelection, [fiction, essays], "FICCIÓN");
    expect(result).toEqual({
      ok: true,
      selection: { selectedIds: ["t-fiction"], newNames: [] },
    });
  });

  it("no repite una existente que ya estaba elegida", () => {
    const selection: TagSelection = { selectedIds: ["t-fiction"], newNames: [] };
    expect(addTagByName(selection, [fiction], "ficción")).toEqual({ ok: true, selection });
  });

  it("no repite una nueva ya agregada, aunque cambien las mayúsculas", () => {
    const selection: TagSelection = { selectedIds: [], newNames: ["Historia"] };
    expect(addTagByName(selection, [], "historia")).toEqual({ ok: true, selection });
  });

  it("rechaza un nombre vacío o demasiado largo con el mensaje del schema", () => {
    expect(addTagByName(emptyTagSelection, [], "   ")).toEqual({
      ok: false,
      error: "El nombre de la etiqueta es obligatorio",
    });
    expect(addTagByName(emptyTagSelection, [], "x".repeat(41))).toMatchObject({ ok: false });
  });
});

describe("toggleTag y removeNewTag", () => {
  it("elige y deselecciona una existente", () => {
    const selected = toggleTag(emptyTagSelection, "t-fiction");
    expect(selected.selectedIds).toEqual(["t-fiction"]);
    expect(toggleTag(selected, "t-fiction").selectedIds).toEqual([]);
  });

  it("quita una nueva sin distinguir mayúsculas", () => {
    const selection: TagSelection = { selectedIds: [], newNames: ["Historia", "Arte"] };
    expect(removeNewTag(selection, "HISTORIA").newNames).toEqual(["Arte"]);
  });
});

describe("resolveTagIds", () => {
  it("crea las nuevas y devuelve los ids de todas, con la lista actualizada", async () => {
    const createTag = vi.fn((name: string) => Promise.resolve({ id: `t-${name}`, name }));
    const listTags = vi.fn(() => Promise.resolve([] as Tag[]));

    const result = await resolveTagIds(
      { selectedIds: ["t-fiction"], newNames: ["Historia"] },
      [fiction],
      { createTag, listTags },
    );

    expect(result.tagIds).toEqual(["t-fiction", "t-Historia"]);
    expect(result.tags).toEqual([fiction, { id: "t-Historia", name: "Historia" }]);
    expect(createTag).toHaveBeenCalledWith("Historia");
    expect(listTags).not.toHaveBeenCalled();
  });

  it("con TAG_NAME_TAKEN recarga la lista y usa la existente", async () => {
    const createTag = vi.fn(() => Promise.reject(tagTaken()));
    // Otra pestaña la creó con otras mayúsculas
    const listTags = vi.fn(() => Promise.resolve([fiction, { id: "t-hist", name: "HISTORIA" }]));

    const result = await resolveTagIds({ selectedIds: [], newNames: ["Historia"] }, [fiction], {
      createTag,
      listTags,
    });

    expect(result.tagIds).toEqual(["t-hist"]);
    expect(result.tags).toContainEqual({ id: "t-hist", name: "HISTORIA" });
    expect(listTags).toHaveBeenCalledTimes(1);
  });

  it("no repite ids si una nueva resulta ser una ya elegida", async () => {
    const createTag = vi.fn(() => Promise.reject(tagTaken()));
    const listTags = vi.fn(() => Promise.resolve([{ id: "t-hist", name: "Historia" }]));

    const result = await resolveTagIds({ selectedIds: ["t-hist"], newNames: ["historia"] }, [], {
      createTag,
      listTags,
    });

    expect(result.tagIds).toEqual(["t-hist"]);
  });

  it("si una nueva ya está en la lista conocida, no la crea", async () => {
    const createTag = vi.fn();
    const result = await resolveTagIds({ selectedIds: [], newNames: ["ensayos"] }, [essays], {
      createTag,
      listTags: vi.fn(),
    });
    expect(result.tagIds).toEqual(["t-essays"]);
    expect(createTag).not.toHaveBeenCalled();
  });

  it("los otros errores (o TAG_NAME_TAKEN sin la etiqueta en la lista) se propagan", async () => {
    const network = new ApiRequestError(0, { code: "NETWORK_ERROR", message: "Sin conexión" });
    await expect(
      resolveTagIds({ selectedIds: [], newNames: ["A"] }, [], {
        createTag: () => Promise.reject(network),
        listTags: vi.fn(),
      }),
    ).rejects.toBe(network);

    await expect(
      resolveTagIds({ selectedIds: [], newNames: ["A"] }, [], {
        createTag: () => Promise.reject(tagTaken()),
        listTags: () => Promise.resolve([]),
      }),
    ).rejects.toMatchObject({ error: { code: "TAG_NAME_TAKEN" } });
  });
});
