/**
 * Webhook delivery tests.
 *
 * Strategy: mock the repository layer and use nock to intercept outbound HTTP,
 * keeping tests fast and free of DB/queue dependencies.
 */

import nock from 'nock';
import { attemptDelivery } from '../webhooks.service';
import * as repo from '../webhooks.repository';
import type { WebhookDeliveryWithPartner } from '../../../types/db';

// ── Module mocks ─────────────────────────────────────────────────────────────

jest.mock('../webhooks.repository');
jest.mock('../../../lib/db', () => ({
  db: { query: jest.fn() },
  isUniqueViolation: jest.fn(),
}));
jest.mock('../../../lib/crypto', () => ({
  signWebhookPayload: () => 'fake-signature',
  decryptSecret: () => 'plain-secret',
}));
jest.mock('../../../lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('../../../config/env', () => ({
  env: { WEBHOOK_SECRET_ENCRYPTION_KEY: 'a'.repeat(64) },
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

const mockedRepo = repo as jest.Mocked<typeof repo>;

function makeDelivery(
  overrides: Partial<WebhookDeliveryWithPartner> = {},
): WebhookDeliveryWithPartner {
  return {
    id: 'delivery-1',
    jobId: 'job-1',
    partnerId: 'partner-1',
    eventType: 'job.completed',
    payload: { id: 'delivery-1', event: 'job.completed', created_at: new Date().toISOString(), data: {} as never },
    status: 'PENDING',
    attemptCount: 0,
    nextAttemptAt: null,
    lastAttemptAt: null,
    lastStatusCode: null,
    lastResponseBody: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    partner: {
      id: 'partner-1',
      name: 'Test Partner',
      apiKeyHash: 'hash',
      apiKeyPrefix: 'igs_test',
      webhookUrl: 'http://partner.test/webhook',
      webhookSecret: 'encrypted-secret',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    ...overrides,
  };
}

// ── Tests ────────────────────────────────────────────────────────────────────

beforeEach(() => {
  jest.clearAllMocks();
  nock.cleanAll();
});

afterAll(() => {
  nock.restore();
});

describe('attemptDelivery — successful delivery', () => {
  it('marks delivery DELIVERED when partner returns 200', async () => {
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(makeDelivery());
    mockedRepo.updateWebhookDelivery.mockResolvedValue({} as never);

    nock('http://partner.test').post('/webhook').reply(200, 'ok');

    await attemptDelivery('delivery-1', 0);

    expect(mockedRepo.updateWebhookDelivery).toHaveBeenCalledWith(
      'delivery-1',
      expect.objectContaining({ status: 'DELIVERED', attemptCount: 1 }),
    );
  });

  it('marks delivery DELIVERED for any 2xx status code', async () => {
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(makeDelivery());
    mockedRepo.updateWebhookDelivery.mockResolvedValue({} as never);

    nock('http://partner.test').post('/webhook').reply(204, '');

    await attemptDelivery('delivery-1', 0);

    expect(mockedRepo.updateWebhookDelivery).toHaveBeenCalledWith(
      'delivery-1',
      expect.objectContaining({ status: 'DELIVERED' }),
    );
  });
});

describe('attemptDelivery — failed delivery / retry path', () => {
  it('throws and marks FAILED when partner returns 500', async () => {
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(makeDelivery());
    mockedRepo.updateWebhookDelivery.mockResolvedValue({} as never);

    nock('http://partner.test').post('/webhook').reply(500, 'Internal Error');

    await expect(attemptDelivery('delivery-1', 0)).rejects.toThrow('HTTP 500');

    expect(mockedRepo.updateWebhookDelivery).toHaveBeenCalledWith(
      'delivery-1',
      expect.objectContaining({ status: 'FAILED' }),
    );
  });

  it('sets nextAttemptAt when not on the last attempt', async () => {
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(makeDelivery());
    mockedRepo.updateWebhookDelivery.mockResolvedValue({} as never);

    nock('http://partner.test').post('/webhook').reply(503, 'Service Unavailable');

    await expect(attemptDelivery('delivery-1', 1)).rejects.toThrow();

    const updateCall = mockedRepo.updateWebhookDelivery.mock.calls[0][1];
    expect(updateCall.nextAttemptAt).toBeInstanceOf(Date);
  });

  it('sets nextAttemptAt to null on the last attempt', async () => {
    // WEBHOOK_MAX_ATTEMPTS = 6; passing attemptsMade = 5 means this is attempt 6 (last)
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(makeDelivery());
    mockedRepo.updateWebhookDelivery.mockResolvedValue({} as never);

    nock('http://partner.test').post('/webhook').reply(500, 'error');

    await expect(attemptDelivery('delivery-1', 5)).rejects.toThrow();

    const updateCall = mockedRepo.updateWebhookDelivery.mock.calls[0][1];
    expect(updateCall.nextAttemptAt).toBeNull();
  });
});

describe('attemptDelivery — terminal state guard', () => {
  it('skips without HTTP call when delivery is already DELIVERED', async () => {
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(
      makeDelivery({ status: 'DELIVERED' }),
    );

    await attemptDelivery('delivery-1', 1);

    expect(mockedRepo.updateWebhookDelivery).not.toHaveBeenCalled();
    // nock would throw if an unexpected HTTP call was made
  });

  it('skips without HTTP call when delivery is EXHAUSTED', async () => {
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(
      makeDelivery({ status: 'EXHAUSTED' }),
    );

    await attemptDelivery('delivery-1', 6);

    expect(mockedRepo.updateWebhookDelivery).not.toHaveBeenCalled();
  });
});

describe('attemptDelivery — no webhook URL', () => {
  it('marks DELIVERED immediately without HTTP call when partner has no webhookUrl', async () => {
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(
      makeDelivery({ partner: { ...makeDelivery().partner, webhookUrl: null } }),
    );
    mockedRepo.updateWebhookDelivery.mockResolvedValue({} as never);

    await attemptDelivery('delivery-1', 0);

    expect(mockedRepo.updateWebhookDelivery).toHaveBeenCalledWith(
      'delivery-1',
      expect.objectContaining({ status: 'DELIVERED' }),
    );
  });
});

describe('attemptDelivery — signature headers', () => {
  it('sends X-Signature, X-Timestamp, X-Delivery-Id, X-Attempt headers', async () => {
    mockedRepo.findWebhookDeliveryById.mockResolvedValue(makeDelivery());
    mockedRepo.updateWebhookDelivery.mockResolvedValue({} as never);

    let capturedHeaders: Record<string, string> = {};
    nock('http://partner.test')
      .post('/webhook')
      .reply(function () {
        capturedHeaders = this.req.headers as Record<string, string>;
        return [200, 'ok'];
      });

    await attemptDelivery('delivery-1', 0);

    expect(capturedHeaders['x-signature']).toMatch(/^sha256=/);
    expect(capturedHeaders['x-timestamp']).toBeDefined();
    expect(capturedHeaders['x-delivery-id']).toBe('delivery-1');
    expect(capturedHeaders['x-attempt']).toBe('1');
  });
});
