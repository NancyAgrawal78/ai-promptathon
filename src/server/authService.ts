import crypto from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type {
  AuthenticatedUser,
  OrganizerRegistrationPayload,
  ProfileUpdatePayload,
  RoleMode,
  StudentRegistrationPayload,
} from '../types/volunteer.ts';
import {
  createPersistedSession,
  hashPassword,
  mapUserRecord,
  verifyPassword,
} from './auth.ts';
import { ServiceError } from './errors.ts';

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export class AuthService {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  async getUserById(userId: string): Promise<AuthenticatedUser | null> {
    const row = await this.prisma.user.findUnique({ where: { id: userId } });
    return row ? mapUserRecord(row) : null;
  }

  async registerStudent(payload: StudentRegistrationPayload): Promise<{
    user: AuthenticatedUser;
    token: string;
  }> {
    const fullName = payload.fullName?.trim() || '';
    const email = normalizeEmail(payload.email || '');
    const password = payload.password || '';
    const college = payload.college?.trim() || '';
    const course = payload.course?.trim() || '';
    const interests = Array.isArray(payload.interests)
      ? Array.from(new Set(payload.interests.map((i) => String(i).trim()).filter(Boolean)))
      : [];

    if (fullName.length < 2) {
      throw new ServiceError(400, 'Please enter your full name (at least 2 characters).');
    }
    if (!isValidEmail(email)) {
      throw new ServiceError(400, 'Please enter a valid email address.');
    }
    if (password.length < 8) {
      throw new ServiceError(400, 'Password must be at least 8 characters long.');
    }
    if (college.length < 2) {
      throw new ServiceError(400, 'Please enter your college or university.');
    }
    if (course.length < 2) {
      throw new ServiceError(400, 'Please enter your course or academic program.');
    }
    if (interests.length === 0) {
      throw new ServiceError(400, 'Select at least one volunteering interest.');
    }

    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      throw new ServiceError(409, 'An account with this email address already exists.');
    }

    const userId = `stu-${crypto.randomUUID()}`;
    const passwordHash = await hashPassword(password);
    const now = new Date();

    const created = await this.prisma.user.create({
      data: {
        id: userId,
        email,
        passwordHash,
        fullName,
        role: 'student',
        college,
        course,
        interests,
        verificationStatus: 'verified',
        verifiedAt: now,
        verifiedBy: 'self-signup',
        isDemo: false,
      },
    });

    const user = mapUserRecord(created);
    const { token } = await createPersistedSession(this.prisma, user);
    return { user, token };
  }

  async registerOrganizer(payload: OrganizerRegistrationPayload): Promise<{
    user: AuthenticatedUser;
    token: string;
  }> {
    const fullName = payload.fullName?.trim() || '';
    const email = normalizeEmail(payload.email || '');
    const password = payload.password || '';
    const organizationName = payload.organizationName?.trim() || '';
    const organizationType = payload.organizationType?.trim() || 'Community Organization';
    const organizationDetails = payload.organizationDetails?.trim() || '';

    if (fullName.length < 2) {
      throw new ServiceError(400, 'Please enter your full name (at least 2 characters).');
    }
    if (!isValidEmail(email)) {
      throw new ServiceError(400, 'Please enter a valid organization email address.');
    }
    if (password.length < 8) {
      throw new ServiceError(400, 'Password must be at least 8 characters long.');
    }
    if (organizationName.length < 2) {
      throw new ServiceError(400, 'Organization name is required.');
    }
    if (organizationDetails.length < 15) {
      throw new ServiceError(
        400,
        'Please provide organization details (at least 15 characters).'
      );
    }

    const existing = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existing) {
      throw new ServiceError(409, 'An account with this email address already exists.');
    }

    const userId = `org-${crypto.randomUUID()}`;
    const passwordHash = await hashPassword(password);
    const now = new Date();

    const created = await this.prisma.user.create({
      data: {
        id: userId,
        email,
        passwordHash,
        fullName,
        role: 'organizer',
        interests: [],
        organizationName,
        organizationType,
        organizationDetails,
        verificationStatus: 'verified',
        verificationNotes: 'Organizer account active immediately upon registration.',
        verifiedAt: now,
        verifiedBy: 'self-signup',
        isDemo: false,
      },
    });

    const user = mapUserRecord(created);
    const { token } = await createPersistedSession(this.prisma, user);
    return { user, token };
  }

  async loginWithEmailPassword(
    emailInput: string,
    password: string
  ): Promise<{ user: AuthenticatedUser; token: string }> {
    const email = normalizeEmail(emailInput || '');
    if (!isValidEmail(email) || !password) {
      throw new ServiceError(400, 'Enter a valid email address and password.');
    }

    const row = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
    });

    if (!row || row.isDemo) {
      throw new ServiceError(401, 'Invalid email address or password.');
    }

    const valid = await verifyPassword(password, row.passwordHash);
    if (!valid) {
      throw new ServiceError(401, 'Invalid email address or password.');
    }

    const user = mapUserRecord(row);
    const { token } = await createPersistedSession(this.prisma, user);
    return { user, token };
  }

  async loginDemo(role: RoleMode): Promise<{ user: AuthenticatedUser; token: string }> {
    const targetId = role === 'organizer' ? 'org-civic-lab' : 'stu-maya-lin';
    const row = await this.prisma.user.findFirst({
      where: { id: targetId, isDemo: true },
    });

    if (!row) {
      throw new ServiceError(404, 'Demo profile is not initialized. Run database seed first.');
    }

    const user = mapUserRecord(row);
    const { token } = await createPersistedSession(this.prisma, user);
    return { user, token };
  }

  async updateProfile(
    userId: string,
    payload: ProfileUpdatePayload
  ): Promise<AuthenticatedUser> {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new ServiceError(404, 'Account not found.');
    }
    if (existing.isDemo) {
      throw new ServiceError(403, 'Demo preview profiles cannot be modified.');
    }

    const fullName = payload.fullName?.trim();
    if (!fullName || fullName.length < 2) {
      throw new ServiceError(400, 'Full name must be at least 2 characters.');
    }

    if (existing.role === 'student') {
      const college = payload.college?.trim() ?? existing.college ?? '';
      const course = payload.course?.trim() ?? existing.course ?? '';
      const interests = Array.isArray(payload.interests)
        ? Array.from(new Set(payload.interests.map((i) => String(i).trim()).filter(Boolean)))
        : existing.interests;

      if (college.length < 2) {
        throw new ServiceError(400, 'College or university is required.');
      }
      if (course.length < 2) {
        throw new ServiceError(400, 'Course or academic program is required.');
      }
      if (interests.length === 0) {
        throw new ServiceError(400, 'Select at least one volunteering interest.');
      }

      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: { fullName, college, course, interests },
      });
      return mapUserRecord(updated);
    }

    if (existing.role === 'organizer') {
      const organizationName =
        payload.organizationName?.trim() ?? existing.organizationName ?? '';
      const organizationType =
        payload.organizationType?.trim() ?? existing.organizationType ?? '';
      const organizationDetails =
        payload.organizationDetails?.trim() ?? existing.organizationDetails ?? '';

      if (organizationName.length < 2) {
        throw new ServiceError(400, 'Organization name is required.');
      }
      if (organizationDetails.length < 15) {
        throw new ServiceError(400, 'Organization details must be at least 15 characters.');
      }

      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          fullName,
          organizationName,
          organizationType,
          organizationDetails,
        },
      });
      return mapUserRecord(updated);
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { fullName },
    });
    return mapUserRecord(updated);
  }
}
