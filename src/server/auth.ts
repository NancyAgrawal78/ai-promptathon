import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import type { PrismaClient, User as PrismaUser } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import type { AuthenticatedUser, UserRole } from '../types/volunteer.ts';

export const SESSION_COOKIE_NAME = 'vc_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const BCRYPT_SALT_ROUNDS = 12;

const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');

export function getJwtSecret(): string {
  return (
    process.env.JWT_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    EPHEMERAL_JWT_SECRET
  );
}

function buildInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'VC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function mapUserRecord(row: PrismaUser): AuthenticatedUser {
  let subtitle = row.email;
  if (row.role === 'student') {
    const parts = [row.course, row.college].filter(Boolean);
    subtitle = parts.length > 0 ? parts.join(' · ') : 'Student Volunteer';
  } else if (row.role === 'organizer') {
    const parts = [row.organizationName, row.organizationType].filter(Boolean);
    subtitle = parts.length > 0 ? parts.join(' · ') : 'Community Organizer';
  } else {
    subtitle = 'Platform Verification Reviewer';
  }

  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
    initials: buildInitials(row.fullName),
    subtitle,
    college: row.college ?? undefined,
    course: row.course ?? undefined,
    interests: Array.isArray(row.interests) ? row.interests : [],
    organizationName: row.organizationName ?? undefined,
    organizationType: row.organizationType ?? undefined,
    organizationDetails: row.organizationDetails ?? undefined,
    verificationStatus: row.verificationStatus,
    verificationNotes: row.verificationNotes ?? undefined,
    isDemo: row.isDemo,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  if (!storedHash || storedHash.startsWith('!')) return false;
  try {
    return await bcrypt.compare(password, storedHash);
  } catch {
    return false;
  }
}

export interface JwtTokenPayload {
  jti: string;
  sub: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export function signJwtToken(payload: Omit<JwtTokenPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: SESSION_TTL_SECONDS,
  });
}

export function verifyTokenPayload(token: string): JwtTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
    });
    if (!decoded || typeof decoded !== 'object') return null;
    const candidate = decoded as Record<string, unknown>;
    if (
      typeof candidate.sub !== 'string' ||
      typeof candidate.jti !== 'string' ||
      typeof candidate.role !== 'string' ||
      !['student', 'organizer', 'admin'].includes(candidate.role)
    ) {
      return null;
    }
    return {
      jti: candidate.jti,
      sub: candidate.sub,
      role: candidate.role as UserRole,
      iat: typeof candidate.iat === 'number' ? candidate.iat : undefined,
      exp: typeof candidate.exp === 'number' ? candidate.exp : undefined,
    };
  } catch {
    return null;
  }
}

export async function createPersistedSession(
  prisma: PrismaClient,
  user: AuthenticatedUser
): Promise<{ token: string; sessionId: string; expiresAt: string }> {
  const sessionId = `sess-${crypto.randomUUID()}`;
  const expiresAtDate = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  await prisma.authSession.create({
    data: {
      id: sessionId,
      userId: user.id,
      expiresAt: expiresAtDate,
    },
  });

  const token = signJwtToken({
    jti: sessionId,
    sub: user.id,
    role: user.role,
  });

  return {
    token,
    sessionId,
    expiresAt: expiresAtDate.toISOString(),
  };
}

export async function revokeSessionById(
  prisma: PrismaClient,
  sessionId: string
): Promise<void> {
  await prisma.authSession.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function extractAuthFromRequest(req: Request): {
  token: string | null;
  viaCookieOnly: boolean;
} {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token) return { token, viaCookieOnly: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookieOnly: true };
  }
  return { token: null, viaCookieOnly: false };
}

function isSameOriginOrCustomHeader(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'VolunteerConnect') {
    return true;
  }
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '') as string;
  if (typeof origin === 'string' && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host.split(',')[0].trim()) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

function isHttpsRequest(req?: Request): boolean {
  if (!req) return process.env.NODE_ENV === 'production';
  if (req.secure) return true;
  const forwarded = req.headers['x-forwarded-proto'];
  if (typeof forwarded === 'string' && forwarded.split(',')[0].trim() === 'https') {
    return true;
  }
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.startsWith('https://')) {
    return true;
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.startsWith('https://')) {
    return true;
  }
  return false;
}

export function setSessionCookie(res: Response, token: string, req?: Request): void {
  const secureAttrs = isHttpsRequest(req)
    ? '; Secure; SameSite=None; Partitioned'
    : '; SameSite=Lax';
  const cookieValue = `${SESSION_COOKIE_NAME}=${encodeURIComponent(
    token
  )}; HttpOnly${secureAttrs}; Path=/; Max-Age=${SESSION_TTL_SECONDS}`;
  res.append('Set-Cookie', cookieValue);
}

export function clearSessionCookie(res: Response, req?: Request): void {
  const secureAttrs = isHttpsRequest(req)
    ? '; Secure; SameSite=None; Partitioned'
    : '; SameSite=Lax';
  const cookieValue = `${SESSION_COOKIE_NAME}=; HttpOnly${secureAttrs}; Path=/; Max-Age=0`;
  res.append('Set-Cookie', cookieValue);
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
  authSessionId?: string;
}

export function createRequireAuth(prisma: PrismaClient) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const { token, viaCookieOnly } = extractAuthFromRequest(req);
      if (!token) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      if (
        viaCookieOnly &&
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase()) &&
        !isSameOriginOrCustomHeader(req)
      ) {
        res.status(403).json({ error: 'Missing required request verification header.' });
        return;
      }

      const payload = verifyTokenPayload(token);
      if (!payload) {
        res.status(401).json({ error: 'Invalid or expired authentication token.' });
        return;
      }

      const sessionRow = await prisma.authSession.findUnique({
        where: { id: payload.jti },
      });

      if (!sessionRow || sessionRow.revokedAt || sessionRow.userId !== payload.sub) {
        res.status(401).json({ error: 'Session has been revoked or ended.' });
        return;
      }

      if (sessionRow.expiresAt.getTime() <= Date.now()) {
        res.status(401).json({ error: 'Session expired. Please log in again.' });
        return;
      }

      const userRow = await prisma.user.findUnique({
        where: { id: payload.sub },
      });
      if (!userRow) {
        res.status(401).json({ error: 'Account no longer exists.' });
        return;
      }

      req.authUser = mapUserRecord(userRow);
      req.authSessionId = sessionRow.id;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}
