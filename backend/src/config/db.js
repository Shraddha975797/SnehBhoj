// PostgreSQL access to the Supabase database. All values are passed as parameters.
// `tx` runs several statements as one transaction: everything is saved, or nothing is.
import pg from 'pg';

pg.types.setTypeParser(1082, (value) => value); // date  -> 'YYYY-MM-DD' (no time-zone shifting)
pg.types.setTypeParser(1083, (value) => value.slice(0, 5)); // time -> 'HH:MM'
pg.types.setTypeParser(1700, Number); // numeric
pg.types.setTypeParser(20, Number); // bigint (counts and sums)

const wrap = (client) => ({
  rows: async (sql, params) => (await client.query(sql, params)).rows,
  one: async (sql, params) => (await client.query(sql, params)).rows[0] ?? null,
});

export function createDb({ connectionString, caCert = null, ssl = true, max = 10 }) {
  const pool = new pg.Pool({
    connectionString,
    max,
    // With a CA certificate the server is verified; without one the link is encrypted only.
    ssl: !ssl ? false : caCert ? { ca: caCert, rejectUnauthorized: true } : { rejectUnauthorized: false },
  });
  pool.on('error', (error) => console.error('Database connection error:', error.message));

  return {
    ...wrap(pool),
    async tx(work) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work(wrap(client));
        await client.query('commit');
        return result;
      } catch (error) {
        await client.query('rollback').catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    },
    end: () => pool.end(),
  };
}
