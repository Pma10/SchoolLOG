import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().default("postgres://postgres:postgres@localhost:5432/schoollog"),
  PORT: z.coerce.number().default(3000),
  NEIS_KEY: z.string().default(""),
  GOOGLE_CLIENT_ID: z.string().default(""),
  RESEND_API_KEY: z.string().default(""),
  MAIL_FROM: z.string().default("SchoolLOG <no-reply@schoollog.pma.kr>"),
  VAPID_PUBLIC_KEY: z.string().default(""),
  VAPID_PRIVATE_KEY: z.string().default(""),
  VAPID_SUBJECT: z.string().default("mailto:admin@example.com"),
  NODE_ENV: z.string().default("development"),
  WEB_DIST: z.string().default("../web/dist"),
});

export const loadConfig = (env: NodeJS.ProcessEnv = process.env) => schema.parse(env);
export type Config = ReturnType<typeof loadConfig>;
