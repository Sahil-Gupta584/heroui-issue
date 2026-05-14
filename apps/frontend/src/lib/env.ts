import { envSchema } from "./schema/env";

// Lazy initialization to avoid circular dependencies
let _envData: ReturnType<typeof envSchema.parse> | null = null;

function initEnv() {
  if (typeof window !== 'undefined') return null;
  if (_envData) return _envData;

  const _env = envSchema.safeParse(process.env);

  if (!_env.success) {
    console.error('❌ Invalid environment variables:', _env.error.issues);
    throw new Error('Invalid environment variables');
  }

  _envData = _env.data;
  return _envData;
}

export const env = new Proxy({} as ReturnType<typeof envSchema.parse>, {
  get(_, prop) {
    const data = initEnv();
    return data?.[prop as keyof typeof data];
  }
});
