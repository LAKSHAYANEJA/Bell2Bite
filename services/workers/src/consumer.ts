import { z } from 'zod';
import type { WorkerDbHandle } from './db.js';

const PubSubEnvelopeSchema = z.object({
  message: z.object({
    messageId: z.string().min(1),
    data: z.string().min(1),
    attributes: z.record(z.string(), z.string()).optional(),
    publishTime: z.string().optional(),
  }),
  subscription: z.string().optional().default('bell2bite-workers'),
});

const OutboxPayloadSchema = z.object({
  schema_version: z.string().default('1.0'),
  outbox_event_id: z.string().uuid().optional(),
  aggregate_type: z.string().min(1),
  aggregate_id: z.string().uuid().optional(),
  event_name: z.string().min(1),
  payload: z.record(z.string(), z.unknown()).optional().default({}),
  occurred_at: z.string().optional(),
});

export class InvalidPubSubPushError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPubSubPushError';
  }
}

export interface PubSubPushResult {
  status: 'processed' | 'duplicate';
  message_id: string;
  event_name: string;
  outbox_event_id: string | null;
}

/**
 * Decodes and processes a GCP Pub/Sub HTTP Push message idempotently.
 * Duplicate redeliveries return { status: 'duplicate' } so Cloud Run acks cleanly.
 */
export async function handlePubSubPush(
  db: WorkerDbHandle,
  rawBody: unknown
): Promise<PubSubPushResult> {
  const envParsed = PubSubEnvelopeSchema.safeParse(rawBody);
  if (!envParsed.success) {
    throw new InvalidPubSubPushError(
      `Invalid Pub/Sub push envelope: ${envParsed.error.issues[0]?.message ?? 'malformed payload'}`
    );
  }

  const { message, subscription } = envParsed.data;
  let decodedJson: unknown;
  try {
    const rawText = Buffer.from(message.data, 'base64').toString('utf8');
    decodedJson = JSON.parse(rawText);
  } catch {
    throw new InvalidPubSubPushError('Pub/Sub message.data must be base64-encoded JSON');
  }

  const payloadParsed = OutboxPayloadSchema.safeParse(decodedJson);
  if (!payloadParsed.success) {
    throw new InvalidPubSubPushError(
      `Invalid domain event payload: ${payloadParsed.error.issues[0]?.message ?? 'schema mismatch'}`
    );
  }

  const evt = payloadParsed.data;

  return db.withTransaction(async (client) => {
    const inserted = await client.query<{ message_id: string }>(
      `
      INSERT INTO processed_pubsub_events (
        message_id,
        subscription,
        outbox_event_id,
        event_name,
        aggregate_type,
        aggregate_id,
        status
      ) VALUES ($1, $2, $3::uuid, $4, $5, $6::uuid, 'processed')
      ON CONFLICT (message_id) DO NOTHING
      RETURNING message_id
      `,
      [
        message.messageId,
        subscription,
        evt.outbox_event_id ?? null,
        evt.event_name,
        evt.aggregate_type,
        evt.aggregate_id ?? null,
      ]
    );

    if (inserted.rowCount === 0) {
      return {
        status: 'duplicate',
        message_id: message.messageId,
        event_name: evt.event_name,
        outbox_event_id: evt.outbox_event_id ?? null,
      };
    }

    return {
      status: 'processed',
      message_id: message.messageId,
      event_name: evt.event_name,
      outbox_event_id: evt.outbox_event_id ?? null,
    };
  });
}
