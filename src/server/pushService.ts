import type { PrismaClient } from '@prisma/client';
import { sendNotification, setVapidDetails } from 'web-push';
import type { PushConfigStatus } from '../types/volunteer.ts';

export interface PushPayload {
  title: string;
  body: string;
  opportunityId?: string;
  notificationId?: string;
  url?: string;
}

export interface PushDispatchResult {
  sent: number;
  skipped: number;
  reason?: string;
}

export type PushDispatcher = (
  userId: string,
  payload: PushPayload
) => Promise<PushDispatchResult>;

export function getPushConfig(): PushConfigStatus {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';

  if (!publicKey || !privateKey) {
    return {
      pushConfigured: false,
      vapidPublicKey: null,
      reason:
        'Web Push requires VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY environment variables. In-app notifications remain active independently.',
    };
  }

  return {
    pushConfigured: true,
    vapidPublicKey: publicKey,
  };
}

let vapidInitializedForKey: string | null = null;

function ensureVapidConfigured(): PushConfigStatus {
  const config = getPushConfig();
  if (!config.pushConfigured || !config.vapidPublicKey) {
    return config;
  }

  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';
  const subject =
    process.env.VAPID_SUBJECT?.trim() || 'mailto:notifications@volunteerconnect.local';
  const cacheKey = `${config.vapidPublicKey}:${privateKey}:${subject}`;

  if (vapidInitializedForKey !== cacheKey) {
    setVapidDetails(subject, config.vapidPublicKey, privateKey);
    vapidInitializedForKey = cacheKey;
  }

  return config;
}

export function createDbPushDispatcher(prisma: PrismaClient): PushDispatcher {
  return async (userId: string, payload: PushPayload): Promise<PushDispatchResult> => {
    const config = ensureVapidConfigured();
    if (!config.pushConfigured) {
      return {
        sent: 0,
        skipped: 1,
        reason: config.reason,
      };
    }

    const rows = await prisma.pushSubscription.findMany({
      where: { userId },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });

    if (rows.length === 0) {
      return { sent: 0, skipped: 0 };
    }

    let sent = 0;
    let skipped = 0;
    const serialized = JSON.stringify(payload);

    for (const sub of rows) {
      try {
        await sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          serialized
        );
        sent += 1;
      } catch (err) {
        skipped += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
        }
      }
    }

    return { sent, skipped };
  };
}
