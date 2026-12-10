import 'dotenv/config';
import { Pool } from 'pg';
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const r = await pool.query("select table_name from information_schema.tables where table_schema='public' order by 1");
console.log(r.rows.length + ' таблиц: ' + r.rows.map((x) => x.table_name).join(', '));
await pool.end();
