import { envSchema } from '../src/lib/schema/env';
import { config } from 'dotenv';
config();


export function validateEnv() {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error('❌ Invalid environment variables:');
    const formatted = result.error.format();
    
    Object.entries(formatted).forEach(([key, value]) => {
      if (key !== '_errors') {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const error = (value as any)._errors?.join(', ');
        if (error) {
          console.error(`   - ${key}: ${error}`);
        }
      }
    });

    process.exit(1);
  }

  console.error('✅ Environment variables validated successfully.');
}

if (import.meta.url.endsWith('validate-env.ts')) {
  validateEnv();
}
