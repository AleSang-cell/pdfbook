import type { Tag } from "@pdfbook/shared";
import { Link } from "react-router";
import tagStyles from "../tags/tags.module.css";
import { TAG_PARAM } from "./library-view";
import styles from "./library.module.css";

type TagFilterBarProps = {
  tags: readonly Tag[];
  /** La etiqueta del filtro, o null si se ven todos */
  activeTagId: string | null;
};

/**
 * Filtro por etiqueta. Son enlaces: el filtro vive en la URL (?tag=<id>), así sobrevive a
 * recargar y funciona con atrás y adelante.
 */
export function TagFilterBar({ tags, activeTagId }: TagFilterBarProps) {
  return (
    <nav className={styles.filters} aria-label="Filtrar por etiqueta">
      <ul className={tagStyles.chips}>
        <li>
          <Link
            to="/library"
            className={tagStyles.chip}
            aria-current={activeTagId === null ? "true" : undefined}
          >
            Todas
          </Link>
        </li>
        {tags.map((tag) => (
          <li key={tag.id}>
            <Link
              to={`/library?${new URLSearchParams({ [TAG_PARAM]: tag.id }).toString()}`}
              className={tagStyles.chip}
              aria-current={activeTagId === tag.id ? "true" : undefined}
            >
              {tag.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
