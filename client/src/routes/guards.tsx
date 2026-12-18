import { Navigate, Outlet } from "react-router";
import { useAuth } from "../auth/auth-context";

/** Rutas que necesitan sesión: sin sesión, al login */
export function RequireAuth() {
  const { status } = useAuth();
  return status === "authenticated" ? <Outlet /> : <Navigate to="/login" replace />;
}

/** Bienvenida, login y registro: con sesión, a la biblioteca */
export function PublicOnly() {
  const { status } = useAuth();
  return status === "authenticated" ? <Navigate to="/library" replace /> : <Outlet />;
}
