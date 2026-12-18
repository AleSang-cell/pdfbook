import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth/auth-context";
import button from "../styles/button.module.css";
import styles from "./AppHeader.module.css";

export function AppHeader() {
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className={styles.header}>
      <Link to="/library" className={styles.brand}>
        PDFBOOK!
      </Link>
      <div className={styles.account}>
        {user && <span className={styles.user}>{user.name}</span>}
        <button
          type="button"
          className={`${button.button} ${button.secondary}`}
          onClick={() => void handleLogout()}
          disabled={loggingOut}
        >
          {loggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
        </button>
      </div>
    </header>
  );
}
