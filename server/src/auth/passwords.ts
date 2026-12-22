import { hash, verify } from '@node-rs/argon2';

// La librería usa argon2id por defecto; un test lo comprueba.
export function hashPassword(password: string) {
  return hash(password);
}

let placeholderHash: Promise<string> | undefined;

/**
 * Si el usuario no existe, verifica igual contra un hash cualquiera: así el tiempo de
 * respuesta no revela qué emails están registrados.
 */
export async function verifyPassword(passwordHash: string | undefined, password: string) {
  if (passwordHash !== undefined) return verify(passwordHash, password);

  placeholderHash ??= hash('placeholder');
  await verify(await placeholderHash, password);
  return false;
}
