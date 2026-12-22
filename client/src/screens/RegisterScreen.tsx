import { registerSchema, validate } from '@pdfbook/shared';
import { Link } from 'react-router';
import { AuthForm } from '../components/AuthForm';
import { useSession } from '../session/session-context';

export function RegisterScreen() {
  const { register } = useSession();

  return (
    <AuthForm
      title="Crear cuenta"
      submitLabel="Crear cuenta"
      fields={[
        { name: 'name', label: 'Nombre', type: 'text', autoComplete: 'name' },
        { name: 'email', label: 'Email', type: 'email', autoComplete: 'username' },
        { name: 'password', label: 'Contraseña', type: 'password', autoComplete: 'new-password' },
      ]}
      validate={(input) => validate(registerSchema, input)}
      onSubmit={register}
      footer={
        <>
          ¿Ya tenés cuenta? <Link to="/login">Entrar</Link>
        </>
      }
    />
  );
}
