const DOCS_ASSISTANT_BASE_URL = 'https://prod-1-data.ke.pinecone.io';
const DOCS_ASSISTANT_NAME = 'pinecone-docs';
export const DOCS_MCP_URL = `${DOCS_ASSISTANT_BASE_URL}/mcp/assistants/${DOCS_ASSISTANT_NAME}`;

export const {PINECONE_API_KEY} = process.env;

/** Longest a single Pinecone API request may take, response body included. */
export const REQUEST_TIMEOUT_MS = 60_000;

/** Longest an index-creation tool waits for the new index to become ready. */
export const INDEX_READY_TIMEOUT_MS = 300_000;
