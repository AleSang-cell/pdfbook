import { registerSchema } from "@pdfbook/shared";
import { Link } from "react-router";
import { useAuth } from "../../auth/auth-context";
import { TextField } from "../../components/TextField";
import button from "../../styles/button.module.css";
import styles from "./AuthLayout.module.css";
import { AuthLayout } from "./AuthLayout";
import { useAuthForm } from "./use-auth-form";

const FIELDS = ["name", "email", "password"] as const;

// Sale del esquema de shared/, así el texto no se desincroniza de la validación
const { minLength, maxLength } = registerSchema.shape.password;
const PASSWORD_HINT = `Entre ${minLength} y ${maxLength} caracteres`;

export function RegisterPage() {
  const { register } = useAuth();
  const form = useAuthForm({ fields: FIELDS, schema: registerSchema, onSubmit: register });

  return (
    <AuthLayout
      title="Creá tu cuenta"
      footer={
        <>
          ¿Ya tenés cuenta? <Link to="/login">Entrá</Link>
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
          ref={form.inputRef("name")}
          label="Nombre"
          type="text"
          name="name"
          autoComplete="name"
          value={form.values.name}
          onChange={form.onChange("name")}
          error={form.errors.name}
        />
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
          autoComplete="new-password"
          hint={PASSWORD_HINT}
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
          {form.submitting ? "Creando cuenta…" : "Crear cuenta"}
        </button>
      </form>
    </AuthLayout>
  );
}
