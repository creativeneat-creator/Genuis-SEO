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
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  try {
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      console.log(`Applying ${file}...`);
      await client.query(sql);
      console.log(`OK ${file}`);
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
