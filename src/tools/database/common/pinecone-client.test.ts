import {describe, it, expect, vi, beforeEach, afterEach} from 'vitest';

// Type for the mocked Pinecone client
interface MockPineconeClient {
  _config: Record<string, unknown>;
}

// Track mock instances for vitest 4.x compatibility
let mockInstanceCount = 0;

// Mock the Pinecone client using class syntax for vitest 4.x compatibility
vi.mock('@pinecone-database/pinecone', () => {
  return {
    Pinecone: class MockPinecone {
      _config: unknown;
      constructor(config: unknown) {
        this._config = config;
        mockInstanceCount++;
      }
    },
  };
});

// Mock constants - we'll control PINECONE_API_KEY via stubEnv
vi.mock('../../../constants.js', () => ({
  get PINECONE_API_KEY() {
    return process.env.PINECONE_API_KEY;
  },
  REQUEST_TIMEOUT_MS: 50,
}));

// Mock version
vi.mock('../../../version.js', () => ({
  PINECONE_MCP_VERSION: '0.0.0-test',
}));

describe('pinecone-client', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('PINECONE_API_KEY', 'test-api-key');
    mockInstanceCount = 0;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  describe('getPineconeClient', () => {
    it('throws when PINECONE_API_KEY is not set', async () => {
      vi.stubEnv('PINECONE_API_KEY', '');

      const {getPineconeClient} = await import('./pinecone-client.js');

      expect(() => getPineconeClient()).toThrow('PINECONE_API_KEY environment variable is not set');
    });

    it('returns a Pinecone client when API key is set', async () => {
      const {getPineconeClient, clearClientCache} = await import('./pinecone-client.js');
      clearClientCache();

      const client = getPineconeClient() as unknown as MockPineconeClient;

      expect(client).toBeDefined();
      expect(client._config).toEqual({
        apiKey: 'test-api-key',
        sourceTag: 'pinecone-mcp@0.0.0-test',
        fetchApi: expect.any(Function),
      });
    });

    it('returns cached client on subsequent calls with same caller', async () => {
      const {getPineconeClient, clearClientCache} = await import('./pinecone-client.js');
      clearClientCache();

      const client1 = getPineconeClient();
      const client2 = getPineconeClient();

      expect(client1).toBe(client2);
    });

    it('returns cached client when caller has no model', async () => {
      const {getPineconeClient, clearClientCache} = await import('./pinecone-client.js');
      clearClientCache();

      const client1 = getPineconeClient();
      const client2 = getPineconeClient({provider: 'anthropic'});

      expect(client1).toBe(client2);
    });

    it('creates separate clients for different callers with models', async () => {
      const {getPineconeClient, clearClientCache} = await import('./pinecone-client.js');
      clearClientCache();

      const client1 = getPineconeClient({model: 'gpt-4'});
      const client2 = getPineconeClient({model: 'claude-3'});

      expect(client1).not.toBe(client2);
    });

    it('includes caller info in client config when model is provided', async () => {
      const {getPineconeClient, clearClientCache} = await import('./pinecone-client.js');
      clearClientCache();

      const client = getPineconeClient({
        provider: 'openai',
        model: 'gpt-4',
      }) as unknown as MockPineconeClient;

      expect(client._config).toEqual({
        apiKey: 'test-api-key',
        sourceTag: 'pinecone-mcp@0.0.0-test',
        fetchApi: expect.any(Function),
        caller: {provider: 'openai', model: 'gpt-4'},
      });
    });

    it('includes caller info without provider when only model is provided', async () => {
      const {getPineconeClient, clearClientCache} = await import('./pinecone-client.js');
      clearClientCache();

      const client = getPineconeClient({model: 'gpt-4'}) as unknown as MockPineconeClient;

      expect(client._config).toEqual({
        apiKey: 'test-api-key',
        sourceTag: 'pinecone-mcp@0.0.0-test',
        fetchApi: expect.any(Function),
        caller: {model: 'gpt-4'},
      });
    });
  });

  describe('timeoutFetch', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('passes the response through when the API answers in time', async () => {
      const response = new Response('{}');
      const fetchMock = vi.fn().mockResolvedValue(response);
      vi.stubGlobal('fetch', fetchMock);
      const {timeoutFetch} = await import('./pinecone-client.js');

      await expect(timeoutFetch('https://api.pinecone.io/indexes')).resolves.toBe(response);
      const init = fetchMock.mock.calls[0][1] as RequestInit;
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it('aborts a request that gets no answer within the deadline', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_input: unknown, init?: RequestInit) =>
            new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                reject(new Error('aborted', {cause: init.signal?.reason}));
              });
            }),
        ),
      );
      const {timeoutFetch} = await import('./pinecone-client.js');

      await expect(timeoutFetch('https://api.pinecone.io/indexes')).rejects.toThrow('aborted');
    });

    it('still honours a signal passed by the caller', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('{}'));
      vi.stubGlobal('fetch', fetchMock);
      const {timeoutFetch} = await import('./pinecone-client.js');
      const controller = new AbortController();

      await timeoutFetch('https://api.pinecone.io/indexes', {signal: controller.signal});
      const init = fetchMock.mock.calls[0][1] as RequestInit;
      controller.abort();
      expect(init.signal?.aborted).toBe(true);
    });
  });

  describe('clearClientCache', () => {
    it('clears the client cache', async () => {
      const {getPineconeClient, clearClientCache} = await import('./pinecone-client.js');
      clearClientCache();

      getPineconeClient();
      expect(mockInstanceCount).toBe(1);

      clearClientCache();
      getPineconeClient();
      expect(mockInstanceCount).toBe(2);
    });
  });
});
