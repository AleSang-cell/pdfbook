import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { LibraryScreen } from './screens/LibraryScreen';
import { LoginScreen } from './screens/LoginScreen';
import { NotesScreen } from './screens/NotesScreen';
import { RegisterScreen } from './screens/RegisterScreen';
import { UnavailableScreen } from './screens/UnavailableScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { useSession } from './session/session-context';

// Trae PDF.js, que pesa mucho: se descarga recién al abrir un libro.
const ReaderScreen = lazy(async () => {
  const { ReaderScreen } = await import('./screens/ReaderScreen');
  return { default: ReaderScreen };
});

export function App() {
  const { state } = useSession();
  /** La etiqueta elegida en la biblioteca. Está acá para conservarla al ir al lector y volver. */
  const [tagId, setTagId] = useState<string | null>(null);

  // Las rutas se montan recién cuando se sabe si hay sesión.
  if (state.status === 'loading') return <p className="loading">Cargando…</p>;
  if (state.status === 'unavailable') return <UnavailableScreen />;

  return (
    <BrowserRouter>
      {state.status === 'authenticated' ? (
        <Routes>
          <Route
            path="/library"
            element={
              <LibraryScreen user={state.user} tagId={tagId} onTagChange={setTagId} />
            }
          />
          <Route
            path="/books/:bookId"
            element={
              <Suspense fallback={<p className="loading">Abriendo el libro…</p>}>
                <ReaderScreen />
              </Suspense>
            }
          />
          <Route path="/books/:bookId/notes" element={<NotesScreen />} />
          <Route path="*" element={<Navigate to="/library" replace />} />
        </Routes>
      ) : (
        <Routes>
          <Route path="/" element={<WelcomeScreen />} />
          <Route path="/login" element={<LoginScreen />} />
          <Route path="/register" element={<RegisterScreen />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}
