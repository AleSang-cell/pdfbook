import { loginSchema, validate } from '@pdfbook/shared';
import { Link } from 'react-router';
import { AuthForm } from '../components/AuthForm';
import { useSession } from '../session/session-context';

export function LoginScreen() {
  const { login } = useSession();

  return (
    <AuthForm
      title="Entrar"
      submitLabel="Entrar"
      fields={[
        { name: 'email', label: 'Email', type: 'email', autoComplete: 'username' },
        {
          name: 'password',
          label: 'Contraseña',
          type: 'password',
          autoComplete: 'current-password',
        },
      ]}
      validate={(input) => validate(loginSchema, input)}
      onSubmit={login}
      footer={
        <>
          ¿No tenés cuenta? <Link to="/register">Crear cuenta</Link>
        </>
      }
    />
  );
}
