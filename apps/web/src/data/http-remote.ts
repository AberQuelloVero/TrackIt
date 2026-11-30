import { PushResponseSchema, type PushRequest, type PushResponse, type SyncRemote } from '@trackit/core';

export class RemoteError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'RemoteError';
  }
}

export interface ServerStatus {
  movements: number;
  recurring: number;
}

export interface RemoteConfig {
  serverUrl: string;
  token: string;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function endpoint(serverUrl: string, path: string): string {
  return `${serverUrl.trim().replace(/\/+$/, '')}/api/v1${path}`;
}

/** Cloud driver speaking to the TrackIt server (apps/server) over HTTP. */
export class HttpSyncRemote implements SyncRemote {
  constructor(
    private readonly config: RemoteConfig,
    private readonly fetchImpl: FetchLike = (input, init) => fetch(input, init),
  ) {}

  private async request(path: string, init: RequestInit = {}): Promise<unknown> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (init.body) headers['Content-Type'] = 'application/json';
    if (this.config.token) headers.Authorization = `Bearer ${this.config.token}`;
    let response: Response;
    try {
      response = await this.fetchImpl(endpoint(this.config.serverUrl, path), { ...init, headers });
    } catch (error) {
      throw new RemoteError(error instanceof Error ? error.message : String(error));
    }
    if (!response.ok) throw new RemoteError(`HTTP ${response.status}`, response.status);
    return response.json();
  }

  async push(request: PushRequest): Promise<PushResponse> {
    return PushResponseSchema.parse(await this.request('/sync/push', { method: 'POST', body: JSON.stringify(request) }));
  }

  /** Reads the server counters. Doubles as an authenticated connection test. */
  async status(): Promise<ServerStatus> {
    const data = (await this.request('/sync/status')) as Partial<ServerStatus>;
    return { movements: Number(data.movements ?? 0), recurring: Number(data.recurring ?? 0) };
  }
}
