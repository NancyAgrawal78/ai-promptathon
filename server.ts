import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import {
  clearSessionCookie,
  createRequireAuth,
  extractAuthFromRequest,
  requireRole,
  revokeSessionById,
  setSessionCookie,
  signJwtToken,
  verifyTokenPayload,
  type AuthenticatedRequest,
} from './src/server/auth.ts';
import { AuthService } from './src/server/authService.ts';
import { seedIfEmpty } from './src/server/db.ts';
import { getPrismaClient } from './src/server/prisma.ts';
import { createDbPushDispatcher, getPushConfig } from './src/server/pushService.ts';
import {
  ServiceError,
  toActorIdentity,
  VolunteerService,
  type OpportunityQueryFilters,
} from './src/server/volunteerService.ts';
import type {
  AttendanceStatus,
  OpportunityFormValues,
  OrganizerRegistrationPayload,
  ProfileUpdatePayload,
  RoleMode,
  SignupStatus,
  StudentRegistrationPayload,
} from './src/types/volunteer.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function buildAllowedOrigins(): Set<string> {
  const origins = new Set<string>([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
  ]);
  const envCors = process.env.CORS_ORIGIN?.trim();
  if (envCors) {
    for (const entry of envCors.split(',')) {
      const trimmed = entry.trim();
      if (trimmed) origins.add(trimmed);
    }
  }
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl && !appUrl.includes('MY_APP_URL')) {
    try {
      origins.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }
  return origins;
}

export function createApp(options?: {
  prisma?: PrismaClient;
  disableBackgroundScheduler?: boolean;
  skipAutoSeed?: boolean;
}) {
  const prisma = options?.prisma ?? getPrismaClient();
  const pushDispatcher = createDbPushDispatcher(prisma);
  const service = new VolunteerService(prisma, pushDispatcher);
  const authService = new AuthService(prisma);
  const requireAuth = createRequireAuth(prisma);

  const seedReadyPromise: Promise<void> = options?.skipAutoSeed
    ? Promise.resolve()
    : seedIfEmpty(prisma).catch((err) => {
        console.error('Automatic PostgreSQL seed check failed:', err);
      });

  const app = express();
  app.set('trust proxy', 1);

  const allowedOrigins = buildAllowedOrigins();
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (allowedOrigins.has(origin)) {
          callback(null, true);
          return;
        }
        try {
          const parsed = new URL(origin);
          if (
            parsed.hostname === 'localhost' ||
            parsed.hostname === '127.0.0.1' ||
            parsed.hostname.endsWith('.run.app')
          ) {
            callback(null, true);
            return;
          }
        } catch {
          // Fall through to reject
        }
        callback(new ServiceError(403, 'Origin not permitted by CORS policy.'));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Cron-Secret'],
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use('/api', async (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    try {
      await seedReadyPromise;
      next();
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/health', async (_req: Request, res: Response, next: NextFunction) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        status: 'ok',
        database: 'postgresql',
        pushConfigured: getPushConfig().pushConfigured,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- Authentication & Registration Routes ---

  app.post('/api/auth/register/student', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = req.body as StudentRegistrationPayload;
      const result = await authService.registerStudent(payload);
      setSessionCookie(res, result.token, req);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/register/organizer', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payload = req.body as OrganizerRegistrationPayload;
      const result = await authService.registerOrganizer(payload);
      setSessionCookie(res, result.token, req);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/login', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const result = await authService.loginWithEmailPassword(email, password);
      setSessionCookie(res, result.token, req);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/auth/demo', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const requestedRole = req.body?.role;
      if (requestedRole !== 'student' && requestedRole !== 'organizer') {
        throw new ServiceError(400, 'Demo role must be "student" or "organizer".');
      }
      const result = await authService.loginDemo(requestedRole as RoleMode);
      setSessionCookie(res, result.token, req);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const sessionId = req.authSessionId!;
    const token = signJwtToken({
      jti: sessionId,
      sub: user.id,
      role: user.role,
    });
    res.json({ user, token });
  });

  app.post('/api/auth/logout', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token } = extractAuthFromRequest(req);
      if (token) {
        const payload = verifyTokenPayload(token);
        if (payload?.jti) {
          await revokeSessionById(prisma, payload.jti);
        }
      }
      clearSessionCookie(res, req);
      res.json({ loggedOut: true });
    } catch (err) {
      next(err);
    }
  });

  // --- Profile Management Routes ---

  app.get('/api/profile', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser! });
  });

  app.put('/api/profile', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const payload = (req.body ?? {}) as ProfileUpdatePayload;
      const user = await authService.updateProfile(req.authUser!.id, payload);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  });

  // --- Workspace Store & Domain Routes ---

  app.get('/api/store', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const authUser = req.authUser!;
      const actor = toActorIdentity(authUser);
      const [
        opportunities,
        organizerOpportunities,
        registrations,
        notifications,
        unreadCount,
        preferences,
      ] = await Promise.all([
        service.listOpportunities(),
        authUser.role === 'organizer'
          ? service.listOrganizerOpportunities(authUser.id)
          : Promise.resolve([]),
        service.listRegistrations(actor),
        service.listNotifications(authUser.id),
        service.getUnreadCount(authUser.id),
        service.getUserPreferences(authUser.id),
      ]);

      res.json({
        user: authUser,
        opportunities,
        organizerOpportunities,
        registrations,
        notifications,
        unreadCount,
        preferences,
        pushConfig: getPushConfig(),
      });
    } catch (err) {
      next(err);
    }
  });

  app.get(
    '/api/organizer/opportunities',
    requireAuth,
    requireRole('organizer'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const opportunities = await service.listOrganizerOpportunities(req.authUser!.id);
        res.json({ opportunities });
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/opportunities', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (req.query.mine === 'true') {
        await new Promise<void>((resolve, reject) => {
          void requireAuth(req, res, (err?: unknown) => {
            if (err) reject(err);
            else resolve();
          });
        });
        if (res.headersSent) return;
        if (!req.authUser || req.authUser.role !== 'organizer') {
          res.status(403).json({ error: 'Organizer authorization is required.' });
          return;
        }
      }

      const filters: OpportunityQueryFilters = {
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        cause: typeof req.query.cause === 'string' ? req.query.cause : undefined,
        category: typeof req.query.category === 'string' ? req.query.category : undefined,
        location: typeof req.query.location === 'string' ? req.query.location : undefined,
        date: typeof req.query.date === 'string' ? req.query.date : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        weekendEducationOnly: req.query.weekendEducationOnly === 'true',
        organizerId:
          req.query.mine === 'true'
            ? req.authUser!.id
            : typeof req.query.organizerId === 'string' && req.query.organizerId.trim()
              ? req.query.organizerId.trim()
              : undefined,
      };
      const opportunities = await service.listOpportunities(filters);
      res.json({ opportunities });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/opportunities/:id', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const opportunity = await service.getOpportunityByIdOrThrow(req.params.id);
      res.json({ opportunity });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/opportunities',
    requireAuth,
    requireRole('organizer'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = toActorIdentity(req.authUser!);
        const values = req.body as OpportunityFormValues;
        if (!values || typeof values.title !== 'string' || typeof values.date !== 'string') {
          throw new ServiceError(400, 'Invalid opportunity payload.');
        }
        const created = await service.createOpportunity(values, actor);
        res.status(201).json({ opportunity: created });
      } catch (err) {
        next(err);
      }
    }
  );

  app.put(
    '/api/opportunities/:id',
    requireAuth,
    requireRole('organizer'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = toActorIdentity(req.authUser!);
        const values = req.body as OpportunityFormValues;
        const result = await service.updateOpportunity(req.params.id, values, actor);
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/opportunities/:id/cancel',
    requireAuth,
    requireRole('organizer'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = toActorIdentity(req.authUser!);
        const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
        const result = await service.cancelOpportunity(req.params.id, actor, reason);
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.delete(
    '/api/opportunities/:id',
    requireAuth,
    requireRole('organizer'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = toActorIdentity(req.authUser!);
        await service.deleteOpportunity(req.params.id, actor);
        res.json({ deleted: true });
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/opportunities/:id/register',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const authUser = req.authUser!;
        const note = typeof req.body?.note === 'string' ? req.body.note : '';
        const includeOneHourReminder =
          typeof req.body?.includeOneHourReminder === 'boolean'
            ? req.body.includeOneHourReminder
            : undefined;

        const result = await service.registerStudent({
          opportunityId: req.params.id,
          student: authUser,
          note,
          includeOneHourReminder,
        });
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.get('/api/registrations', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const registrations = await service.listRegistrations(toActorIdentity(req.authUser!));
      res.json({ registrations });
    } catch (err) {
      next(err);
    }
  });

  app.post(
    '/api/registrations/:id/cancel',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = toActorIdentity(req.authUser!);
        const result = await service.cancelRegistration(req.params.id, actor);
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/registrations/:id/attendance',
    requireAuth,
    requireRole('organizer'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = toActorIdentity(req.authUser!);
        const status = req.body?.attendanceStatus as AttendanceStatus | 'Rejected';
        if (
          !['Pending Session', 'Pending Approval', 'Approved', 'Absent', 'Rejected'].includes(
            status
          )
        ) {
          throw new ServiceError(400, 'Invalid attendance status.');
        }
        const registration = await service.updateAttendanceStatus(req.params.id, status, actor);
        res.json({ registration });
      } catch (err) {
        next(err);
      }
    }
  );

  app.patch(
    '/api/registrations/:id/signup',
    requireAuth,
    requireRole('organizer'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = toActorIdentity(req.authUser!);
        const signupStatus = req.body?.signupStatus as SignupStatus;
        if (!['Pending', 'Approved', 'Rejected', 'Cancelled'].includes(signupStatus)) {
          throw new ServiceError(400, 'Invalid signup status.');
        }
        const result = await service.updateSignupStatus(req.params.id, signupStatus, actor);
        res.json(result);
      } catch (err) {
        next(err);
      }
    }
  );

  app.post(
    '/api/opportunities/:id/approve-all-pending',
    requireAuth,
    requireRole('organizer'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const actor = toActorIdentity(req.authUser!);
        const approvedCount = await service.bulkApprovePendingAttendance(req.params.id, actor);
        res.json({ approvedCount, reviewer: req.authUser!.fullName });
      } catch (err) {
        next(err);
      }
    }
  );

  // --- Rule-Based Recommendations Route (No AI Calls) ---

  app.get(
    '/api/recommendations',
    requireAuth,
    requireRole('student'),
    async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      try {
        const causesParam = typeof req.query.causes === 'string' ? req.query.causes : '';
        const preferredCauses = causesParam
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean);
        const recommendations = await service.getRuleBasedRecommendations(
          req.authUser!.id,
          preferredCauses
        );
        res.json(recommendations);
      } catch (err) {
        next(err);
      }
    }
  );

  // --- Notifications, Preferences, Push & Scheduler ---

  app.get('/api/notifications', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const actor = req.authUser!;
      const filterParam = req.query.filter;
      const filter =
        filterParam === 'unread' || filterParam === 'updates' ? filterParam : 'all';
      const [notifications, unreadCount, reminders] = await Promise.all([
        service.listNotifications(actor.id, filter),
        service.getUnreadCount(actor.id),
        service.listScheduledRemindersForUser(actor.id),
      ]);
      res.json({ notifications, unreadCount, reminders });
    } catch (err) {
      next(err);
    }
  });

  app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const actor = req.authUser!;
      const notifications = await service.markNotificationRead(actor.id, req.params.id);
      const unreadCount = await service.getUnreadCount(actor.id);
      res.json({ notifications, unreadCount });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/notifications/mark-all-read', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const actor = req.authUser!;
      const notifications = await service.markAllNotificationsRead(actor.id);
      res.json({ notifications, unreadCount: 0 });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/preferences', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const actor = req.authUser!;
      res.json({ preferences: await service.getUserPreferences(actor.id) });
    } catch (err) {
      next(err);
    }
  });

  app.put('/api/preferences', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const actor = req.authUser!;
      if (typeof req.body?.includeOneHourReminder !== 'boolean') {
        throw new ServiceError(400, 'includeOneHourReminder must be a boolean.');
      }
      const preferences = await service.updateUserPreferences(actor.id, {
        includeOneHourReminder: req.body.includeOneHourReminder,
      });
      res.json({ preferences });
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/push/config', (_req: Request, res: Response) => {
    res.json(getPushConfig());
  });

  app.post('/api/push/subscribe', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const actor = req.authUser!;
      const sub = req.body?.subscription;
      if (
        !sub ||
        typeof sub.endpoint !== 'string' ||
        !sub.keys ||
        typeof sub.keys.p256dh !== 'string' ||
        typeof sub.keys.auth !== 'string'
      ) {
        throw new ServiceError(400, 'Invalid Web Push subscription object.');
      }
      await service.savePushSubscription(actor.id, sub);
      res.status(201).json({ subscribed: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/push/unsubscribe', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const actor = req.authUser!;
      const endpoint = req.body?.endpoint;
      if (typeof endpoint !== 'string' || !endpoint) {
        throw new ServiceError(400, 'Subscription endpoint is required.');
      }
      await service.removePushSubscription(actor.id, endpoint);
      res.json({ unsubscribed: true });
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/jobs/process-reminders', async (req: Request, res: Response, next: NextFunction) => {
    try {
      const configuredSecret = process.env.CRON_SECRET?.trim();
      const providedSecret = req.headers['x-cron-secret'];
      const { token } = extractAuthFromRequest(req);
      const payload = token ? verifyTokenPayload(token) : null;

      if (configuredSecret) {
        const secretValid = typeof providedSecret === 'string' && providedSecret === configuredSecret;
        if (!secretValid && !payload) {
          res.status(401).json({ error: 'Unauthorized reminder job trigger.' });
          return;
        }
      } else if (!payload) {
        res.status(401).json({ error: 'Authentication required to run reminder job.' });
        return;
      }

      const nowIso =
        typeof req.body?.nowIso === 'string' && req.body.nowIso.trim()
          ? req.body.nowIso.trim()
          : undefined;
      const result = await service.processDueReminders(nowIso);
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/reset-sample', requireAuth, async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await service.resetSampleData(toActorIdentity(req.authUser!));
      res.json({ reset: true });
    } catch (err) {
      next(err);
    }
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ServiceError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    const prismaCode =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (prismaCode === 'P2002') {
      res.status(409).json({ error: 'A conflicting record already exists.' });
      return;
    }
    if (prismaCode === 'P2025') {
      res.status(404).json({ error: 'Requested record was not found.' });
      return;
    }
    const isProd = process.env.NODE_ENV === 'production';
    const message =
      !isProd && err instanceof Error ? err.message : 'Internal server error.';
    res.status(500).json({ error: message });
  });

  let schedulerTimer: ReturnType<typeof setInterval> | null = null;
  if (!options?.disableBackgroundScheduler) {
    const pollMs = Math.max(5_000, Number(process.env.REMINDER_POLL_INTERVAL_MS) || 30_000);
    void seedReadyPromise
      .then(() => service.processDueReminders())
      .catch(() => {});
    schedulerTimer = setInterval(() => {
      void service.processDueReminders().catch(() => {});
    }, pollMs);
    schedulerTimer.unref?.();
  }

  return {
    app,
    prisma,
    service,
    authService,
    seedReadyPromise,
    stopScheduler: () => {
      if (schedulerTimer) {
        clearInterval(schedulerTimer);
        schedulerTimer = null;
      }
    },
  };
}

async function startServer() {
  const { app, seedReadyPromise } = createApp();
  await seedReadyPromise;
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      if (req.originalUrl.startsWith('/api')) {
        next();
        return;
      }
      try {
        const htmlPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(htmlPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        next(e);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Volunteer Connect server running on http://0.0.0.0:${port}`);
  });
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectEntry) {
  void startServer();
}
