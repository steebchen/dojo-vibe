import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "../../drizzle/schema";

const pool = new Pool({
	connectionString:
		process.env.DATABASE_URL || "postgres://postgres:pw@localhost:5433/myapp",
});

export const db = drizzle({
	client: pool,
	schema,
});

export { schema };
