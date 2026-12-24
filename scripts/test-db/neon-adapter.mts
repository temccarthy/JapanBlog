// Lets the site's normal Neon driver talk to a local Postgres, for tests only.
// The driver sends each query, or batch of queries, as an HTTP request; this
// server takes those requests and runs them with `pg`. redirect-neon.cjs is
// what points the driver here.
import { createServer, type IncomingMessage } from "node:http";
import pg from "pg";

type Query = { query: string; params: unknown[] };

// The error fields the Neon driver copies from a 400 response onto
// NeonDbError. `code` and `constraint` are what the site's own catches read.
const ERROR_FIELDS = [
  "severity", "code", "detail", "hint", "position", "internalPosition",
  "internalQuery", "where", "schema", "table", "column", "dataType",
  "constraint", "file", "line", "routine",
] as const;

const ISOLATION_LEVELS: Record<string, string> = {
  ReadUncommitted: "READ UNCOMMITTED",
  ReadCommitted: "READ COMMITTED",
  RepeatableRead: "REPEATABLE READ",
  Serializable: "SERIALIZABLE",
};

// Every value goes back as Postgres's own text: the driver parses it.
const RAW_TEXT = { getTypeParser: () => (value: string) => value };

async function run(client: pg.PoolClient, { query, params }: Query, arrayMode: boolean) {
  const result = await client.query({
    text: query,
    values: params,
    types: RAW_TEXT,
    // One statement per request, as Neon's HTTP endpoint allows.
    queryMode: "extended",
    ...(arrayMode ? { rowMode: "array" } : {}),
  } as pg.QueryConfig);
  return {
    command: result.command,
    rowCount: result.rowCount,
    fields: result.fields,
    rows: result.rows,
  };
}

function beginStatement(headers: IncomingMessage["headers"]) {
  const level = ISOLATION_LEVELS[String(headers["neon-batch-isolation-level"])];
  return [
    "BEGIN",
    level ? `ISOLATION LEVEL ${level}` : "",
    headers["neon-batch-read-only"] === "true" ? "READ ONLY" : "",
    headers["neon-batch-deferrable"] === "true" ? "DEFERRABLE" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export async function startNeonAdapter(postgresPort: number) {
  const pools = new Map<string, pg.Pool>();

  function poolFor(database: string) {
    let pool = pools.get(database);
    if (!pool) {
      pool = new pg.Pool({ host: "127.0.0.1", port: postgresPort, user: "test", database, max: 20 });
      // An idle connection dropping when Postgres stops must not crash us.
      pool.on("error", () => {});
      pools.set(database, pool);
    }
    return pool;
  }

  async function handle(request: IncomingMessage) {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const { headers } = request;
    const database = new URL(String(headers["neon-connection-string"])).pathname.slice(1);
    const arrayMode = headers["neon-array-mode"] === "true";

    const client = await poolFor(database).connect();
    try {
      if (!body.queries) return await run(client, body, arrayMode);
      await client.query(beginStatement(headers));
      try {
        const results = [];
        for (const query of body.queries as Query[]) {
          results.push(await run(client, query, arrayMode));
        }
        await client.query("COMMIT");
        return { results };
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    } finally {
      client.release();
    }
  }

  const server = createServer((request, response) => {
    const send = (status: number, value: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    handle(request).then(
      (value) => send(200, value),
      (error) => {
        const fields = Object.fromEntries(ERROR_FIELDS.map((field) => [field, error[field]]));
        send(400, { message: String(error.message), ...fields });
      },
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  server.unref();
  const address = server.address() as { port: number };

  return {
    url: `http://127.0.0.1:${address.port}/sql`,
    // Closes our connections to one database, so it can be used as a template.
    async release(database: string) {
      await pools.get(database)?.end();
      pools.delete(database);
    },
    async close() {
      server.close();
      server.closeAllConnections();
      await Promise.all([...pools.values()].map((pool) => pool.end()));
      pools.clear();
    },
  };
}
