import { z } from 'zod';

const required = 'es obligatoria';

const envSchema = z.object({
  PORT: z.coerce.number('tiene que ser un número').int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string(required).min(1, required),
  JWT_SECRET: z
    .string(required)
    .min(1, { error: required, abort: true })
    .min(32, 'tiene que tener al menos 32 caracteres'),
  NODE_ENV: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const problems = result.error.issues.map(
    (issue) => `- ${issue.path.join('.')}: ${issue.message}`,
  );
  throw new Error(`Revisá las variables de entorno en el .env:\n${problems.join('\n')}`);
}
