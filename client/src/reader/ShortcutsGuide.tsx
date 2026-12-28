import { Icon } from '../components/Icon';

interface Shortcut {
  keys: string[];
  action: string;
  detail?: string;
}

const READING: Shortcut[] = [
  { keys: ['Ctrl', 'F'], action: 'Buscar en el libro' },
  { keys: ['B'], action: 'Marcar la página' },
];

const ANNOTATING: Shortcut[] = [
  { keys: ['H'], action: 'Subrayar lo seleccionado', detail: 'Con el último color que usaste' },
  { keys: ['N'], action: 'Escribir una nota', detail: 'En lo seleccionado o en la página' },
  { keys: ['A'], action: 'Ver las anotaciones' },
];

const GENERAL: Shortcut[] = [
  { keys: ['Esc'], action: 'Cerrar lo que esté abierto' },
  { keys: ['?'], action: 'Mostrar u ocultar esta guía' },
];

/** No se cierra con un clic afuera, para poder probar los atajos con la guía a la vista. */
export function ShortcutsGuide({ onClose }: { onClose: () => void }) {
  return (
    <aside className="shortcuts-guide" aria-label="Atajos de teclado">
      <header>
        <h2>Atajos</h2>
        <button
          className="icon-button"
          type="button"
          title="Cerrar (Esc)"
          aria-label="Cerrar los atajos"
          onClick={onClose}
        >
          <Icon>
            <path d="m5 5 10 10M15 5 5 15" />
          </Icon>
        </button>
      </header>
      <h3>Leer</h3>
      <ShortcutList shortcuts={READING} />
      <h3>Anotar</h3>
      <ShortcutList shortcuts={ANNOTATING} />
      <ShortcutList shortcuts={GENERAL} />
    </aside>
  );
}

function ShortcutList({ shortcuts }: { shortcuts: Shortcut[] }) {
  return (
    <dl>
      {shortcuts.map(({ keys, action, detail }) => (
        <div key={action}>
          <dt>
            {keys.map((key) => (
              <kbd key={key}>{key}</kbd>
            ))}
          </dt>
          <dd>
            {action}
            {detail && <small className="muted">{detail}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}
