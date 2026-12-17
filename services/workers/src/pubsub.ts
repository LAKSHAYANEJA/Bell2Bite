import type { WorkerConfig } from './config.js';

export interface OutboundPubSubMessage {
  data: Record<string, unknown>;
  attributes?: Record<string, string>;
}

export interface PubSubPublisher {
  mode: 'dry_run' | 'gcp';
  publish(messages: OutboundPubSubMessage[]): Promise<string[]>;
}

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

/**
 * Creates a lightweight Pub/Sub REST publisher without heavyweight gRPC bindings.
 * Uses the Cloud Run / GCE metadata server for workload identity OAuth tokens when PUBSUB_MODE=gcp.
 */
export function createPubSubPublisher(
  config: WorkerConfig,
  fetchImpl: typeof fetch = globalThis.fetch
): PubSubPublisher {
  if (config.PUBSUB_MODE === 'dry_run') {
    return {
      mode: 'dry_run',
      async publish(messages) {
        return messages.map((msg, idx) => {
          const eventId =
            typeof msg.data.outbox_event_id === 'string'
              ? msg.data.outbox_event_id
              : `msg_${idx}`;
          return `dryrun_${eventId}`;
        });
      },
    };
  }

  let cachedToken: CachedToken | null = null;

  async function getAccessToken(): Promise<string> {
    if (cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) {
      return cachedToken.accessToken;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetchImpl(METADATA_TOKEN_URL, {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`GCP metadata token fetch failed with HTTP ${res.status}`);
      }
      const json = (await res.json()) as {
        access_token?: string;
        expires_in?: number;
      };
      if (!json.access_token) {
        throw new Error('GCP metadata response omitted access_token');
      }
      cachedToken = {
        accessToken: json.access_token,
        expiresAtMs: Date.now() + Math.max(60, json.expires_in ?? 300) * 1000,
      };
      return cachedToken.accessToken;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    mode: 'gcp',
    async publish(messages) {
      if (messages.length === 0) return [];
      const token = await getAccessToken();
      const topicPath = `projects/${encodeURIComponent(config.GCP_PROJECT_ID)}/topics/${encodeURIComponent(config.PUBSUB_TOPIC)}`;
      const endpoint = `https://pubsub.googleapis.com/v1/${topicPath}:publish`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.PUBSUB_PUBLISH_TIMEOUT_MS);
      try {
        const res = await fetchImpl(endpoint, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messages: messages.map((msg) => ({
              data: Buffer.from(JSON.stringify(msg.data), 'utf8').toString('base64'),
              attributes: msg.attributes ?? {},
            })),
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const text = await res.text().catch(() => '');
          throw new Error(
            `Pub/Sub publish failed (${res.status}): ${text.slice(0, 200)}`
          );
        }

        const body = (await res.json()) as { messageIds?: string[] };
        if (!Array.isArray(body.messageIds) || body.messageIds.length !== messages.length) {
          throw new Error('Pub/Sub response missing expected messageIds');
        }
        return body.messageIds;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
