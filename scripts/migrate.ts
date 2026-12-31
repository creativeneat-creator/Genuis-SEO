import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { Client } from 'pg';

async function main() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL manquant dans .env ou les variables d’environnement.');
  }

  const migrationsDir = path.resolve(process.cwd(), 'supabase/migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = new Client({
    connectionString: dbUrl,
    ssl: {
      rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
    },
  });

  const force = process.argv.includes('--force');

  await client.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        filename TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const appliedRes = await client.query<{ filename: string }>(
      `SELECT filename FROM public.schema_migrations;`
    );
    const appliedSet = new Set(appliedRes.rows.map((r) => r.filename));

    for (const file of files) {
      if (!force && appliedSet.has(file)) {
        console.log(`SKIP ${file} (already applied)`);
        continue;
      }
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log(`Applying ${file}...`);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          `INSERT INTO public.schema_migrations (filename) VALUES ($1) ON CONFLICT (filename) DO UPDATE SET applied_at = NOW();`,
          [file]
        );
        await client.query('COMMIT');
        console.log(`OK ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    const rlsRes = await client.query(`
      SELECT tablename, rowsecurity
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY tablename;
    `);
    const policiesRes = await client.query(`
      SELECT count(*)::int AS total_policies
      FROM pg_policies
      WHERE schemaname = 'public';
    `);
    const metricsRes = await client.query(`SELECT * FROM public.genius_seo_db_metrics();`);
    console.log('Tables:', rlsRes.rows.length, 'RLS enabled:', rlsRes.rows.filter((r) => r.rowsecurity).length);
    console.log('RLS policies:', policiesRes.rows[0].total_policies);
    console.log('DB metrics:', metricsRes.rows[0]);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
