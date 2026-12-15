#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createPgPool, repoRoot } from './db-env.mjs';

export async function runMigrations(externalPool) {
  const pool = externalPool ?? (await createPgPool());
  const ownsPool = !externalPool;
  const migrationsDir = path.join(repoRoot, 'database', 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename TEXT PRIMARY KEY,
        checksum TEXT NOT NULL,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    const appliedRes = await client.query(
      'SELECT filename, checksum FROM schema_migrations'
    );
    const applied = new Map(
      appliedRes.rows.map((r) => [r.filename, r.checksum])
    );

    const newlyApplied = [];
    for (const file of files) {
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');

      if (applied.has(file)) {
        if (applied.get(file) !== checksum) {
          throw new Error(
            `Migration ${file} checksum mismatch! Never edit an already-applied migration.`
          );
        }
        continue;
      }

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (filename, checksum) VALUES ($1, $2)',
          [file, checksum]
        );
        await client.query('COMMIT');
        newlyApplied.push(file);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }

    return newlyApplied;
  } finally {
    client.release();
    if (ownsPool) {
      await pool.end();
    }
  }
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('migrate.mjs')) {
  runMigrations()
    .then((applied) => {
      console.log(
        applied.length
          ? `[db:migrate] Applied migrations: ${applied.join(', ')}`
          : '[db:migrate] Schema already up to date.'
      );
    })
    .catch((err) => {
      console.error('[db:migrate] Failed:', err);
      process.exit(1);
    });
}
