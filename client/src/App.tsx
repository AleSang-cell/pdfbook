import { Route, Routes } from "react-router";
import { useAuth } from "./auth/auth-context";
import { LoadingScreen } from "./components/LoadingScreen";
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
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
