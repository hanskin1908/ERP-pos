import { config } from 'dotenv';
import { z } from 'zod';

config();

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().min(1).default('127.0.0.1'),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(10, 'JWT_SECRET must be at least 10 characters long'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  POS_CASH_TOLERANCE: z.coerce.number().min(0).default(5),
  SECURITY_ALERT_WEBHOOK_URL: z
    .string()
    .url('SECURITY_ALERT_WEBHOOK_URL must be a valid URL')
    .optional(),
  POS_LIMIT_ONE_SESSION_PER_USER: z
    .string()
    .optional()
    .transform((value) => (value ? value.toLowerCase() === 'true' || value === '1' : false))
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Surface env validation errors early to avoid silent misconfiguration.
  console.error('Environment validation failed:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const env = parsed.data;

export default env;
