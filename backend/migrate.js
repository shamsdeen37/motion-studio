import { readFileSync } from 'node:fs';
import { pool } from './store.js';
await pool.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
console.log('schema ready');
await pool.end();
