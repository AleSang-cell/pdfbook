import { loginSchema } from "@pdfbook/shared";
import { Link } from "react-router";
import { useAuth } from "../../auth/auth-context";
import { TextField } from "../../components/TextField";
import button from "../../styles/button.module.css";
import styles from "./AuthLayout.module.css";
import { AuthLayout } from "./AuthLayout";
import { useAuthForm } from "./use-auth-form";

const FIELDS = ["email", "password"] as const;

export function LoginPage() {
  const { login } = useAuth();
  const form = useAuthForm({ fields: FIELDS, schema: loginSchema, onSubmit: login });

  return (
    <AuthLayout
      title="Entrá a tu cuenta"
      footer={
        <>
          ¿No tenés cuenta? <Link to="/register">Creá una</Link>
        </>
      }
    >
      <form className={styles.form} onSubmit={form.handleSubmit} noValidate>
        {form.formError && (
          <p className={styles.formError} role="alert">
            {form.formError}
          </p>
        )}
        <TextField
          ref={form.inputRef("email")}
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={form.values.email}
          onChange={form.onChange("email")}
          error={form.errors.email}
        />
        <TextField
          ref={form.inputRef("password")}
          label="Contraseña"
          type="password"
          name="password"
          autoComplete="current-password"
          revealable
          value={form.values.password}
          onChange={form.onChange("password")}
          error={form.errors.password}
        />
        <button
          type="submit"
          className={`${button.button} ${button.primary} ${button.block} ${styles.submit}`}
          disabled={form.submitting}
        >
          {form.submitting ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </AuthLayout>
  );
}
