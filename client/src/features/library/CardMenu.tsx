import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import styles from "./library.module.css";

type CardMenuProps = {
  bookTitle: string;
  /** id del botón "⋯": el foco vuelve a él al cerrar los diálogos */
  buttonId: string;
  onEdit: () => void;
  onDelete: () => void;
};

/**
 * Menú "⋯" de una tarjeta (patrón menu button de WAI-ARIA): flechas, Inicio y Fin recorren
 * las opciones, Esc cierra y devuelve el foco al botón, Tab o un clic afuera cierran.
 */
export function CardMenu({ bookTitle, buttonId, onEdit, onDelete }: CardMenuProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemsRef = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    itemsRef.current[0]?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }

  function choose(action: () => void) {
    setOpen(false);
    action();
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    const items = itemsRef.current.filter((item): item is HTMLButtonElement => item !== null);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    switch (event.key) {
      case "ArrowDown":
        next = (index + 1) % items.length;
        break;
      case "ArrowUp":
        next = (index - 1 + items.length) % items.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = items.length - 1;
        break;
      case "Escape":
        event.preventDefault();
        // Que no llegue a un diálogo de más arriba
        event.stopPropagation();
        close(true);
        return;
      case "Tab":
        // El foco sigue su camino natural; el menú se cierra
        setOpen(false);
        return;
      default:
        return;
    }
    event.preventDefault();
    items[next]?.focus();
  }

  return (
    <div ref={containerRef} className={styles.menu}>
      <button
        ref={buttonRef}
        id={buttonId}
        type="button"
        className={styles.menuButton}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Más acciones para «${bookTitle}»`}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
          } else if (event.key === "Escape" && open) {
            event.preventDefault();
            close(true);
          }
        }}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <ul
          id={menuId}
          role="menu"
          aria-labelledby={buttonId}
          className={styles.menuList}
          onKeyDown={handleMenuKeyDown}
        >
          <li role="none">
            <button
              ref={(el) => {
                itemsRef.current[0] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={styles.menuItem}
              onClick={() => choose(onEdit)}
            >
              Editar
            </button>
          </li>
          <li role="none">
            <button
              ref={(el) => {
                itemsRef.current[1] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={`${styles.menuItem} ${styles.menuItemDanger}`}
              onClick={() => choose(onDelete)}
            >
              Borrar
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
