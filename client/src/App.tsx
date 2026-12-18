import { Route, Routes } from "react-router";
import { useAuth } from "./auth/auth-context";
import { LoadingScreen } from "./components/LoadingScreen";
import { ComingSoonPage } from "./pages/ComingSoonPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { LibraryPage } from "./pages/LibraryPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { WelcomePage } from "./pages/WelcomePage";
import { PublicOnly, RequireAuth } from "./routes/guards";

export function App() {
  const { status } = useAuth();

  // Mientras se recupera la sesión, nada de rutas: así no se ve el login por un instante
  if (status === "loading") return <LoadingScreen />;

  return (
    <Routes>
      <Route element={<PublicOnly />}>
        <Route index element={<WelcomePage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route path="library" element={<LibraryPage />} />
        {/* Provisorias: las reemplazan las etapas 3 (lector) y 5 (vista de Notas) */}
        <Route
          path="books/:bookId/read"
          element={<ComingSoonPage pageTitle="Lector" heading="El lector llega pronto" />}
        />
        <Route
          path="books/:bookId/notes"
          element={<ComingSoonPage pageTitle="Notas" heading="La vista de notas llega pronto" />}
        />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
