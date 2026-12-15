import createClient from "openapi-fetch";

import type { paths } from "./schema";

/**
 * Typed API client. Paths, params and bodies are checked against schema.d.ts,
 * which `make api-types` regenerates from the backend's OpenAPI schema.
 * "/api" is proxied to the backend by Vite (see vite.config.ts).
 */
export const api = createClient<paths>({ baseUrl: "/api" });
