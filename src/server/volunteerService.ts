import crypto from 'node:crypto';
import type {
  AttendanceDecision as PrismaAttendanceDecision,
  Opportunity as PrismaOpportunity,
  OpportunityStatus as PrismaOpportunityStatus,
  Prisma,
  PrismaClient,
  ReminderType as PrismaReminderType,
  ScheduledReminder as PrismaScheduledReminder,
  Signup as PrismaSignup,
  SignupStatus as PrismaSignupStatus,
} from '@prisma/client';
import type {
  AppNotification,
  AttendanceStatus,
  AuthenticatedUser,
  NotificationPreferences,
  NotificationType,
  Opportunity,
  OpportunityFormValues,
  OpportunityStatus,
  RecommendationItem,
  RecommendationsResponse,
  Registration,
  ReminderType,
  ScheduledReminder,
  SignupStatus,
  UserProfile,
  VerificationStatus,
} from '../types/volunteer.ts';
import { resetDatabaseToSample } from './db.ts';
import { ServiceError } from './errors.ts';
import type { PushDispatcher } from './pushService.ts';
import { computeReminderSchedule, eventStartUtc, isValidTimeZone } from './timezone.ts';

export { ServiceError };

export interface ActorIdentity {
  id: string;
  role: 'student' | 'organizer' | 'admin';
  name: string;
  email: string;
  verificationStatus: VerificationStatus;
  isDemo?: boolean;
}

export function toActorIdentity(user: AuthenticatedUser): ActorIdentity {
  return {
    id: user.id,
    role: user.role,
    name: user.fullName,
    email: user.email,
    verificationStatus: user.verificationStatus,
    isDemo: user.isDemo,
  };
}

export interface OpportunityQueryFilters {
  search?: string;
  cause?: string;
  category?: string;
  location?: string;
  date?: string;
  weekendEducationOnly?: boolean;
  status?: string;
  organizerId?: string;
}

export function isDateOnWeekend(dateStr: string): boolean {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return false;
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 || day === 6;
}

function toPrismaReminderType(type: ReminderType): PrismaReminderType {
  if (type === '24h') return 'h24';
  if (type === '1h') return 'h1';
  return 'event_day';
}

function fromPrismaReminderType(type: PrismaReminderType): ReminderType {
  if (type === 'h24') return '24h';
  if (type === 'h1') return '1h';
  return 'event_day';
}

function toAttendanceStatus(decision?: PrismaAttendanceDecision | null): AttendanceStatus {
  if (decision === 'Approved') return 'Approved';
  if (decision === 'PendingApproval') return 'Pending Approval';
  if (decision === 'Rejected') return 'Absent';
  return 'Pending Session';
}

function toPrismaAttendanceDecision(status: string): PrismaAttendanceDecision {
  if (status === 'Approved') return 'Approved';
  if (status === 'Pending Approval') return 'PendingApproval';
  if (status === 'Absent' || status === 'Rejected') return 'Rejected';
  return 'PendingSession';
}

function mapOpportunity(row: PrismaOpportunity): Opportunity {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    description: row.description,
    responsibilities: row.responsibilities,
    requirements: row.requirements,
    organizerName: row.organizerName,
    organizerType: row.organizerType,
    organizerEmail: row.organizerEmail,
    cause: row.cause as Opportunity['cause'],
    category: row.category as Opportunity['category'],
    date: row.date,
    startTime: row.startTime,
    endTime: row.endTime,
    isWeekend: row.isWeekend,
    location: row.location,
    address: row.address,
    isRemote: row.isRemote,
    timezone: row.timezone,
    capacity: row.capacity,
    registeredCount: row.registeredCount,
    hours: row.hours,
    imageUrl: row.imageUrl ?? undefined,
    accentTone: (row.accentTone as Opportunity['accentTone']) || 'blue',
    status: row.status as OpportunityStatus,
    createdByOrganizerId: row.organizerId,
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : undefined,
    updatedBy: row.updatedBy ?? undefined,
  };
}

type SignupWithAttendance = PrismaSignup & {
  attendance: {
    status: PrismaAttendanceDecision;
    approvedBy: string | null;
    approvedByName: string | null;
    verifiedHours: number;
    reviewedAt: Date | null;
  } | null;
};

function mapRegistration(row: SignupWithAttendance): Registration {
  return {
    id: row.id,
    opportunityId: row.opportunityId,
    studentId: row.userId,
    studentName: row.studentName,
    studentEmail: row.studentEmail,
    academicProgram: row.academicProgram,
    registeredAt: row.registeredAt,
    note: row.note,
    signupStatus: row.status as SignupStatus,
    attendanceStatus: toAttendanceStatus(row.attendance?.status),
    creditedHours: row.attendance?.verifiedHours ?? 0,
    recordOrigin:
      row.recordOrigin === 'sample-preview' ? 'sample-preview' : 'api-verified',
    includeOneHourReminder: row.includeOneHourReminder,
    reviewedBy: row.attendance?.approvedByName ?? undefined,
    reviewedAt: row.attendance?.reviewedAt
      ? row.attendance.reviewedAt.toISOString().slice(0, 10)
      : undefined,
  };
}

function mapReminder(row: PrismaScheduledReminder): ScheduledReminder {
  return {
    id: row.id,
    userId: row.userId,
    opportunityId: row.opportunityId,
    registrationId: row.signupId,
    reminderType: fromPrismaReminderType(row.reminderType),
    scheduledForUtc: row.scheduledForUtc.toISOString(),
    timezone: row.timezone,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    sentAt: row.sentAt ? row.sentAt.toISOString() : undefined,
  };
}

export class VolunteerService {
  private prisma: PrismaClient;
  private pushDispatcher?: PushDispatcher;

  constructor(prisma: PrismaClient, pushDispatcher?: PushDispatcher) {
    this.prisma = prisma;
    this.pushDispatcher = pushDispatcher;
  }

  private async createNotificationRecord(params: {
    userId: string;
    opportunityId: string | null;
    referenceKey?: string;
    type: NotificationType;
    title: string;
    message: string;
    dedupKey: string;
    createdAt?: Date;
  }): Promise<{ inserted: boolean; notificationId: string }> {
    const existing = await this.prisma.notification.findUnique({
      where: { dedupKey: params.dedupKey },
      select: { id: true },
    });
    if (existing) {
      return { inserted: false, notificationId: existing.id };
    }

    const id = `notif-${crypto.randomUUID()}`;
    try {
      await this.prisma.notification.create({
        data: {
          id,
          userId: params.userId,
          opportunityId: params.opportunityId,
          referenceKey: params.referenceKey ?? null,
          type: params.type,
          title: params.title,
          message: params.message,
          isRead: false,
          dedupKey: params.dedupKey,
          createdAt: params.createdAt ?? new Date(),
        },
      });
      return { inserted: true, notificationId: id };
    } catch {
      return { inserted: false, notificationId: id };
    }
  }

  private async dispatchPushSafe(params: {
    userId: string;
    title: string;
    body: string;
    opportunityId: string;
    notificationId: string;
  }): Promise<void> {
    if (!this.pushDispatcher) return;
    try {
      await this.pushDispatcher(params.userId, {
        title: params.title,
        body: params.body,
        opportunityId: params.opportunityId,
        notificationId: params.notificationId,
        url: `/?opportunityId=${encodeURIComponent(params.opportunityId)}`,
      });
    } catch {
      // Push failures must never block in-app notifications or core mutations
    }
  }

  private async notifyAndMaybePush(params: {
    userId: string;
    opportunityId: string | null;
    referenceKey?: string;
    type: NotificationType;
    title: string;
    message: string;
    dedupKey: string;
    createdAt?: Date;
  }): Promise<boolean> {
    const result = await this.createNotificationRecord(params);
    if (result.inserted) {
      await this.dispatchPushSafe({
        userId: params.userId,
        title: params.title,
        body: params.message,
        opportunityId: params.opportunityId ?? params.referenceKey ?? '',
        notificationId: result.notificationId,
      });
    }
    return result.inserted;
  }

  private async scheduleRemindersForSignup(
    tx: Prisma.TransactionClient,
    params: {
      signupId: string;
      userId: string;
      opportunity: Opportunity;
      includeOneHour: boolean;
      resetExisting: boolean;
    }
  ): Promise<void> {
    if (
      params.opportunity.status === 'Completed' ||
      params.opportunity.status === 'Cancelled'
    ) {
      return;
    }

    const slots = computeReminderSchedule(
      params.opportunity.date,
      params.opportunity.startTime,
      params.opportunity.timezone,
      params.includeOneHour
    );

    if (params.resetExisting) {
      await tx.scheduledReminder.updateMany({
        where: { signupId: params.signupId, status: 'pending' },
        data: { status: 'cancelled' },
      });
    }

    for (const slot of slots) {
      const remType = toPrismaReminderType(slot.reminderType);
      const scheduledDate = new Date(slot.scheduledForUtc);
      const existing = await tx.scheduledReminder.findUnique({
        where: {
          signupId_reminderType: {
            signupId: params.signupId,
            reminderType: remType,
          },
        },
      });

      if (!existing) {
        await tx.scheduledReminder.create({
          data: {
            id: `rem-${params.signupId}-${slot.reminderType}`,
            userId: params.userId,
            opportunityId: params.opportunity.id,
            signupId: params.signupId,
            reminderType: remType,
            scheduledForUtc: scheduledDate,
            timezone: params.opportunity.timezone,
            status: 'pending',
            sentAt: null,
          },
        });
      } else {
        const keepSent =
          existing.status === 'sent' &&
          existing.scheduledForUtc.getTime() === scheduledDate.getTime();
        await tx.scheduledReminder.update({
          where: { id: existing.id },
          data: {
            scheduledForUtc: scheduledDate,
            timezone: params.opportunity.timezone,
            status: keepSent ? 'sent' : 'pending',
            sentAt: keepSent ? existing.sentAt : null,
          },
        });
      }
    }

    if (!params.includeOneHour) {
      await tx.scheduledReminder.updateMany({
        where: {
          signupId: params.signupId,
          reminderType: 'h1',
          status: 'pending',
        },
        data: { status: 'cancelled' },
      });
    }
  }

  private assertOrganizerOwnsOpportunity(
    opp: Opportunity,
    actor: ActorIdentity
  ): void {
    if (actor.role !== 'organizer') {
      throw new ServiceError(
        403,
        'Organizer authorization is required for this action.'
      );
    }
    if (opp.createdByOrganizerId !== actor.id) {
      throw new ServiceError(
        403,
        'You are not authorized to modify an opportunity managed by another organizer.'
      );
    }
  }

  async getOpportunityByIdOrThrow(id: string): Promise<Opportunity> {
    const row = await this.prisma.opportunity.findUnique({ where: { id } });
    if (!row) {
      throw new ServiceError(404, 'Opportunity not found.');
    }
    return mapOpportunity(row);
  }

  async listOpportunities(
    filters?: OpportunityQueryFilters
  ): Promise<Opportunity[]> {
    const where: Prisma.OpportunityWhereInput = {};

    if (filters?.organizerId) {
      where.organizerId = filters.organizerId;
    }
    if (filters?.cause && filters.cause !== 'All') {
      where.cause = filters.cause;
    }
    if (filters?.category && filters.category !== 'All') {
      where.category = filters.category;
    }
    if (filters?.location && filters.location !== 'All') {
      where.location = { contains: filters.location, mode: 'insensitive' };
    }
    if (filters?.date) {
      where.date = filters.date;
    }
    if (filters?.weekendEducationOnly) {
      where.isWeekend = true;
      where.cause = 'Education';
    }
    if (
      filters?.status &&
      ['Open', 'Full', 'Completed', 'Cancelled'].includes(filters.status)
    ) {
      where.status = filters.status as PrismaOpportunityStatus;
    }
    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
        { description: { contains: q, mode: 'insensitive' } },
        { organizerName: { contains: q, mode: 'insensitive' } },
        { location: { contains: q, mode: 'insensitive' } },
        { cause: { contains: q, mode: 'insensitive' } },
        { category: { contains: q, mode: 'insensitive' } },
      ];
    }

    const rows = await this.prisma.opportunity.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { startAt: 'asc' }],
    });
    return rows.map(mapOpportunity);
  }

  async listOrganizerOpportunities(organizerId: string): Promise<Opportunity[]> {
    const rows = await this.prisma.opportunity.findMany({
      where: { organizerId },
      orderBy: [{ createdAt: 'desc' }, { startAt: 'asc' }],
    });
    return rows.map(mapOpportunity);
  }

  async listRegistrations(actor?: ActorIdentity): Promise<Registration[]> {
    if (actor && actor.role === 'student') {
      const rows = await this.prisma.signup.findMany({
        where: { userId: actor.id },
        include: { attendance: true },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(mapRegistration);
    }
    if (actor && actor.role === 'organizer') {
      const rows = await this.prisma.signup.findMany({
        where: { opportunity: { organizerId: actor.id } },
        include: { attendance: true },
        orderBy: { createdAt: 'desc' },
      });
      return rows.map(mapRegistration);
    }
    if (actor && actor.role === 'admin') {
      return [];
    }
    const rows = await this.prisma.signup.findMany({
      include: { attendance: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(mapRegistration);
  }

  async listNotifications(
    userId: string,
    filter?: 'all' | 'unread' | 'updates'
  ): Promise<AppNotification[]> {
    const where: Prisma.NotificationWhereInput = { userId };
    if (filter === 'unread') {
      where.isRead = false;
    } else if (filter === 'updates') {
      where.type = { in: ['event_update', 'event_cancelled'] };
    }

    const rows = await this.prisma.notification.findMany({
      where,
      include: { opportunity: { select: { title: true } } },
      orderBy: [{ createdAt: 'desc' }],
    });

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      opportunityId: row.opportunityId ?? row.referenceKey ?? '',
      opportunityTitle: row.opportunity?.title ?? undefined,
      type: row.type as NotificationType,
      title: row.title,
      message: row.message,
      isRead: row.isRead,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async listScheduledRemindersForUser(
    userId: string
  ): Promise<ScheduledReminder[]> {
    const rows = await this.prisma.scheduledReminder.findMany({
      where: { userId },
      orderBy: { scheduledForUtc: 'asc' },
    });
    return rows.map(mapReminder);
  }

  async getUnreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { userId, isRead: false },
    });
  }

  async markNotificationRead(
    userId: string,
    notificationId: string
  ): Promise<AppNotification[]> {
    const updated = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });

    if (updated.count === 0) {
      const exists = await this.prisma.notification.findFirst({
        where: { id: notificationId, userId },
        select: { id: true },
      });
      if (!exists) {
        throw new ServiceError(404, 'Notification not found for this account.');
      }
    }

    return this.listNotifications(userId);
  }

  async markAllNotificationsRead(userId: string): Promise<AppNotification[]> {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return this.listNotifications(userId);
  }

  async getUserPreferences(userId: string): Promise<NotificationPreferences> {
    const row = await this.prisma.userPreference.findUnique({
      where: { userId },
    });
    return {
      includeOneHourReminder: row ? row.includeOneHourReminder : true,
    };
  }

  async updateUserPreferences(
    userId: string,
    prefs: NotificationPreferences
  ): Promise<NotificationPreferences> {
    await this.prisma.$transaction(async (tx) => {
      await tx.userPreference.upsert({
        where: { userId },
        update: { includeOneHourReminder: prefs.includeOneHourReminder },
        create: {
          userId,
          includeOneHourReminder: prefs.includeOneHourReminder,
        },
      });

      await tx.signup.updateMany({
        where: { userId, status: { not: 'Cancelled' } },
        data: { includeOneHourReminder: prefs.includeOneHourReminder },
      });

      const activeSignups = await tx.signup.findMany({
        where: {
          userId,
          status: 'Approved',
          opportunity: { status: { notIn: ['Completed', 'Cancelled'] } },
        },
        include: { opportunity: true },
      });

      for (const s of activeSignups) {
        await this.scheduleRemindersForSignup(tx, {
          signupId: s.id,
          userId,
          opportunity: mapOpportunity(s.opportunity),
          includeOneHour: prefs.includeOneHourReminder,
          resetExisting: false,
        });
      }
    });

    return { includeOneHourReminder: prefs.includeOneHourReminder };
  }

  async registerStudent(params: {
    opportunityId: string;
    student: UserProfile | AuthenticatedUser;
    note: string;
    includeOneHourReminder?: boolean;
  }): Promise<{ registration: Registration; opportunity: Opportunity }> {
    if ('role' in params.student && params.student.role !== 'student') {
      throw new ServiceError(
        403,
        'Only student accounts can register for opportunities.'
      );
    }

    const isDemoUser = 'isDemo' in params.student ? params.student.isDemo : true;
    const studentName =
      'fullName' in params.student ? params.student.fullName : params.student.name;
    const trimmedNote = params.note.trim() || 'Registered via Student Portal.';
    const recordOrigin = isDemoUser ? 'sample-preview' : 'api-verified';
    const userPref = await this.getUserPreferences(params.student.id);
    const includeOneHour =
      typeof params.includeOneHourReminder === 'boolean'
        ? params.includeOneHourReminder
        : userPref.includeOneHourReminder;

    const { signup, opportunity } = await this.prisma.$transaction(async (tx) => {
      const oppRow = await tx.opportunity.findUnique({
        where: { id: params.opportunityId },
      });
      if (!oppRow) {
        throw new ServiceError(404, 'Opportunity not found.');
      }
      if (oppRow.status === 'Completed') {
        throw new ServiceError(
          400,
          'Registration is closed because this session has already completed.'
        );
      }
      if (oppRow.status === 'Cancelled') {
        throw new ServiceError(
          400,
          'Registration is closed because this session was cancelled by the organizer.'
        );
      }

      const existing = await tx.signup.findUnique({
        where: {
          opportunityId_userId: {
            opportunityId: params.opportunityId,
            userId: params.student.id,
          },
        },
      });

      if (
        existing &&
        (existing.status === 'Approved' || existing.status === 'Pending')
      ) {
        throw new ServiceError(
          409,
          'You already have an active registration for this opportunity.'
        );
      }

      // Atomically claim a seat only when registeredCount < capacity
      const claimed = await tx.opportunity.updateMany({
        where: {
          id: oppRow.id,
          status: { notIn: ['Completed', 'Cancelled'] },
          registeredCount: { lt: oppRow.capacity },
        },
        data: {
          registeredCount: { increment: 1 },
        },
      });

      if (claimed.count === 0) {
        throw new ServiceError(
          409,
          'Registration closed: this opportunity is at full capacity.'
        );
      }

      const refreshedOpp = await tx.opportunity.findUniqueOrThrow({
        where: { id: oppRow.id },
      });
      const finalOppRow =
        refreshedOpp.registeredCount >= refreshedOpp.capacity &&
        refreshedOpp.status === 'Open'
          ? await tx.opportunity.update({
              where: { id: oppRow.id },
              data: { status: 'Full' },
            })
          : refreshedOpp;

      const registeredAt = new Date().toISOString().slice(0, 10);
      let savedSignup: SignupWithAttendance;

      if (existing) {
        savedSignup = await tx.signup.update({
          where: { id: existing.id },
          data: {
            status: 'Approved',
            studentName,
            studentEmail: params.student.email,
            academicProgram: params.student.subtitle,
            registeredAt,
            note: trimmedNote,
            recordOrigin,
            includeOneHourReminder: includeOneHour,
            attendance: {
              upsert: {
                create: {
                  id: `att-${existing.id}`,
                  status: 'PendingSession',
                  verifiedHours: 0,
                },
                update: {
                  status: 'PendingSession',
                  approvedBy: null,
                  approvedByName: null,
                  verifiedHours: 0,
                  reviewedAt: null,
                },
              },
            },
          },
          include: { attendance: true },
        });
      } else {
        const regId = `reg-${crypto.randomUUID()}`;
        savedSignup = await tx.signup.create({
          data: {
            id: regId,
            opportunityId: finalOppRow.id,
            userId: params.student.id,
            status: 'Approved',
            studentName,
            studentEmail: params.student.email,
            academicProgram: params.student.subtitle,
            registeredAt,
            note: trimmedNote,
            recordOrigin,
            includeOneHourReminder: includeOneHour,
            attendance: {
              create: {
                id: `att-${regId}`,
                status: 'PendingSession',
                verifiedHours: 0,
              },
            },
          },
          include: { attendance: true },
        });
      }

      const mappedOpp = mapOpportunity(finalOppRow);
      await this.scheduleRemindersForSignup(tx, {
        signupId: savedSignup.id,
        userId: params.student.id,
        opportunity: mappedOpp,
        includeOneHour,
        resetExisting: true,
      });

      return { signup: savedSignup, opportunity: mappedOpp };
    });

    await this.notifyAndMaybePush({
      userId: params.student.id,
      opportunityId: opportunity.id,
      type: 'registration_confirmed',
      title: `Registration Confirmed: ${opportunity.title}`,
      message: `You are confirmed for ${opportunity.date} (${opportunity.startTime} – ${opportunity.endTime}, ${opportunity.timezone}) at ${opportunity.location}. Scheduled reminders are active.`,
      dedupKey: `reg:${signup.id}:confirmed:${signup.registeredAt}`,
    });

    return {
      registration: mapRegistration(signup),
      opportunity,
    };
  }

  async cancelRegistration(
    registrationId: string,
    actor: ActorIdentity
  ): Promise<{ registration: Registration; opportunity: Opportunity }> {
    const { updatedReg, updatedOpp, regRow } = await this.prisma.$transaction(
      async (tx) => {
        const reg = await tx.signup.findUnique({
          where: { id: registrationId },
          include: { attendance: true, opportunity: true },
        });
        if (!reg) {
          throw new ServiceError(404, 'Registration record not found.');
        }

        if (actor.role === 'student' && reg.userId !== actor.id) {
          throw new ServiceError(
            403,
            'You can only cancel your own registrations.'
          );
        }
        if (
          actor.role === 'organizer' &&
          reg.opportunity.organizerId !== actor.id
        ) {
          throw new ServiceError(
            403,
            'You can only manage registrations for your own opportunities.'
          );
        }

        if (reg.status === 'Cancelled') {
          throw new ServiceError(400, 'This registration is already cancelled.');
        }
        if (reg.attendance?.status === 'Approved') {
          throw new ServiceError(
            400,
            'Attendance-approved sessions cannot be cancelled.'
          );
        }

        const heldSeat = reg.status === 'Approved' || reg.status === 'Pending';

        const saved = await tx.signup.update({
          where: { id: registrationId },
          data: {
            status: 'Cancelled',
            attendance: {
              upsert: {
                create: {
                  id: `att-${registrationId}`,
                  status: 'PendingSession',
                  verifiedHours: 0,
                },
                update: {
                  status: 'PendingSession',
                  verifiedHours: 0,
                },
              },
            },
          },
          include: { attendance: true },
        });

        let oppAfter = reg.opportunity;
        if (heldSeat) {
          const nextCount = Math.max(0, reg.opportunity.registeredCount - 1);
          const nextStatus: PrismaOpportunityStatus =
            reg.opportunity.status === 'Full' &&
            nextCount < reg.opportunity.capacity
              ? 'Open'
              : reg.opportunity.status;
          oppAfter = await tx.opportunity.update({
            where: { id: reg.opportunity.id },
            data: { registeredCount: nextCount, status: nextStatus },
          });
        }

        await tx.scheduledReminder.updateMany({
          where: { signupId: registrationId, status: 'pending' },
          data: { status: 'cancelled' },
        });

        return {
          updatedReg: saved,
          updatedOpp: mapOpportunity(oppAfter),
          regRow: reg,
        };
      }
    );

    const cancelledByOrganizer =
      actor.role === 'organizer' && regRow.userId !== actor.id;
    await this.notifyAndMaybePush({
      userId: regRow.userId,
      opportunityId: updatedOpp.id,
      type: 'registration_cancelled',
      title: `Registration Cancelled: ${updatedOpp.title}`,
      message: cancelledByOrganizer
        ? `Your registration for ${updatedOpp.date} was cancelled by organizer ${actor.name}. Any scheduled reminders were cancelled.`
        : `Your registration for ${updatedOpp.date} (${updatedOpp.startTime}) has been cancelled and any pending reminders were removed.`,
      dedupKey: `reg:${registrationId}:cancelled:${actor.id}:${Date.now()}`,
    });

    return {
      registration: mapRegistration(updatedReg),
      opportunity: updatedOpp,
    };
  }

  async createOpportunity(
    values: OpportunityFormValues,
    actor: ActorIdentity
  ): Promise<Opportunity> {
    if (actor.role !== 'organizer') {
      throw new ServiceError(403, 'Only organizers can create opportunities.');
    }

    const dateStr = (values.date ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new ServiceError(400, 'Please provide a valid date in YYYY-MM-DD format.');
    }

    const timezone = values.timezone?.trim() || 'America/Los_Angeles';
    if (!isValidTimeZone(timezone)) {
      throw new ServiceError(400, `Invalid timezone "${timezone}".`);
    }

    const capacity = Number(values.capacity);
    const hours = Number(values.hours);
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new ServiceError(400, 'Capacity must be a positive whole number.');
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      throw new ServiceError(400, 'Volunteering hours must be greater than zero.');
    }

    const title = (values.title ?? '').trim();
    const summary = (values.summary ?? '').trim();
    const description = (values.description ?? '').trim();
    const startTime = (values.startTime ?? '').trim();
    const endTime = (values.endTime ?? '').trim();
    const address = (values.address ?? '').trim();
    const isRemote = Boolean(values.isRemote);
    const location = isRemote ? 'Remote / Online' : (values.location ?? '').trim();

    if (!title || !summary || !description || !startTime || !endTime || !address || !location) {
      throw new ServiceError(400, 'All required opportunity details must be filled in.');
    }

    const id = `opp-${crypto.randomUUID()}`;
    const responsibilities = (values.responsibilitiesText ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const requirements = (values.requirementsText ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const accentTone = values.cause === 'Education' ? 'blue' : 'purple';
    const startAt = eventStartUtc(dateStr, startTime, timezone);

    const created = await this.prisma.opportunity.create({
      data: {
        id,
        organizerId: actor.id,
        title,
        summary,
        description,
        responsibilities,
        requirements,
        organizerName: (values.organizerName ?? '').trim() || actor.name,
        organizerType: (values.organizerType ?? '').trim() || 'Community Partner',
        organizerEmail: (values.organizerEmail ?? '').trim() || actor.email,
        cause: values.cause,
        category: values.category,
        date: dateStr,
        startTime,
        endTime,
        startAt,
        isWeekend: isDateOnWeekend(dateStr),
        location,
        address,
        isRemote,
        timezone,
        capacity,
        registeredCount: 0,
        hours,
        imageUrl: null,
        accentTone,
        status: 'Open',
      },
    });

    return mapOpportunity(created);
  }

  async updateOpportunity(
    id: string,
    values: OpportunityFormValues,
    actor: ActorIdentity
  ): Promise<{
    opportunity: Opportunity;
    changedFields: string[];
    notifiedUserIds: string[];
  }> {
    const existing = await this.getOpportunityByIdOrThrow(id);
    this.assertOrganizerOwnsOpportunity(existing, actor);

    if (existing.status === 'Cancelled') {
      throw new ServiceError(400, 'Cancelled opportunities cannot be edited.');
    }

    const nextCap = Number(values.capacity);
    if (nextCap < existing.registeredCount) {
      throw new ServiceError(
        400,
        `Capacity cannot be lower than current confirmed signups (${existing.registeredCount}).`
      );
    }

    const nextTimezone =
      values.timezone?.trim() || existing.timezone || 'America/Los_Angeles';
    if (!isValidTimeZone(nextTimezone)) {
      throw new ServiceError(400, `Invalid timezone "${nextTimezone}".`);
    }

    const nextTitle = values.title.trim();
    const nextSummary = values.summary.trim();
    const nextDescription = values.description.trim();
    const nextDate = values.date;
    const nextStartTime = values.startTime.trim();
    const nextEndTime = values.endTime.trim();
    const nextLocation = values.isRemote
      ? 'Remote / Online'
      : values.location.trim();
    const nextAddress = values.address.trim();
    const nextHours = Number(values.hours);

    const changeDescriptions: string[] = [];
    const changedFields: string[] = [];

    const recordDiff = (
      fieldKey: string,
      label: string,
      prevVal: string,
      nextVal: string
    ) => {
      if (prevVal !== nextVal) {
        changedFields.push(fieldKey);
        changeDescriptions.push(`${label}: "${prevVal}" → "${nextVal}"`);
      }
    };

    recordDiff('title', 'Title', existing.title, nextTitle);
    recordDiff('date', 'Date', existing.date, nextDate);
    recordDiff('startTime', 'Start time', existing.startTime, nextStartTime);
    recordDiff('endTime', 'End time', existing.endTime, nextEndTime);
    recordDiff('timezone', 'Timezone', existing.timezone, nextTimezone);
    recordDiff('location', 'Location', existing.location, nextLocation);
    recordDiff('address', 'Venue / Address', existing.address, nextAddress);
    if (existing.isRemote !== values.isRemote) {
      changedFields.push('isRemote');
      changeDescriptions.push(
        `Format: "${existing.isRemote ? 'Remote' : 'In-person'}" → "${values.isRemote ? 'Remote' : 'In-person'}"`
      );
    }
    if (existing.hours !== nextHours) {
      changedFields.push('hours');
      changeDescriptions.push(
        `Hours: "${existing.hours.toFixed(1)}h" → "${nextHours.toFixed(1)}h"`
      );
    }
    if (existing.summary !== nextSummary) {
      changedFields.push('summary');
      changeDescriptions.push('Summary updated');
    }
    if (existing.description !== nextDescription) {
      changedFields.push('description');
      changeDescriptions.push('Description details updated');
    }

    const responsibilities = (values.responsibilitiesText ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const requirements = (values.requirementsText ?? '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const nextStatus: OpportunityStatus =
      existing.status === 'Completed'
        ? 'Completed'
        : existing.registeredCount >= nextCap
          ? 'Full'
          : 'Open';

    const now = new Date();
    const nowIso = now.toISOString();
    const startAt = eventStartUtc(nextDate, nextStartTime, nextTimezone);
    const scheduleChanged =
      existing.date !== nextDate ||
      existing.startTime !== nextStartTime ||
      existing.timezone !== nextTimezone;

    const { updatedOpp, activeSignups } = await this.prisma.$transaction(
      async (tx) => {
        const updatedRow = await tx.opportunity.update({
          where: { id },
          data: {
            title: nextTitle,
            summary: nextSummary,
            description: nextDescription,
            responsibilities,
            requirements,
            organizerName: values.organizerName.trim(),
            organizerType:
              values.organizerType.trim() || existing.organizerType,
            organizerEmail: values.organizerEmail.trim(),
            cause: values.cause,
            category: values.category,
            date: nextDate,
            startTime: nextStartTime,
            endTime: nextEndTime,
            startAt,
            isWeekend: isDateOnWeekend(nextDate),
            location: nextLocation,
            address: nextAddress,
            isRemote: values.isRemote,
            timezone: nextTimezone,
            capacity: nextCap,
            hours: nextHours,
            status: nextStatus as PrismaOpportunityStatus,
            updatedAt: now,
            updatedBy: actor.name,
          },
        });

        const mappedOpp = mapOpportunity(updatedRow);

        const active = await tx.signup.findMany({
          where: {
            opportunityId: id,
            status: { in: ['Approved', 'Pending'] },
          },
        });

        if (scheduleChanged) {
          for (const reg of active) {
            if (reg.status === 'Approved') {
              await this.scheduleRemindersForSignup(tx, {
                signupId: reg.id,
                userId: reg.userId,
                opportunity: mappedOpp,
                includeOneHour: reg.includeOneHourReminder,
                resetExisting: true,
              });
            }
          }
        }

        return { updatedOpp: mappedOpp, activeSignups: active };
      }
    );

    const notifiedUserIds: string[] = [];
    if (changeDescriptions.length > 0 && activeSignups.length > 0) {
      const seenUsers = new Set<string>();
      const diffSignature = crypto
        .createHash('sha1')
        .update(`${id}|${changeDescriptions.join('|')}|${nowIso}`)
        .digest('hex')
        .slice(0, 12);

      const formattedTime = now.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: nextTimezone,
        timeZoneName: 'short',
      });

      const bodyMessage = `${changeDescriptions.join('; ')}. Updated by ${actor.name} on ${formattedTime}.`;

      for (const reg of activeSignups) {
        if (seenUsers.has(reg.userId)) continue;
        seenUsers.add(reg.userId);

        const inserted = await this.notifyAndMaybePush({
          userId: reg.userId,
          opportunityId: id,
          type: 'event_update',
          title: `Event Updated: ${updatedOpp.title}`,
          message: bodyMessage,
          dedupKey: `event-update:${id}:${reg.userId}:${diffSignature}`,
          createdAt: now,
        });

        if (inserted) {
          notifiedUserIds.push(reg.userId);
        }
      }
    }

    return {
      opportunity: updatedOpp,
      changedFields,
      notifiedUserIds,
    };
  }

  async cancelOpportunity(
    id: string,
    actor: ActorIdentity,
    reason?: string
  ): Promise<{ opportunity: Opportunity; notifiedUserIds: string[] }> {
    const existing = await this.getOpportunityByIdOrThrow(id);
    this.assertOrganizerOwnsOpportunity(existing, actor);

    if (existing.status === 'Cancelled') {
      throw new ServiceError(400, 'This opportunity is already cancelled.');
    }
    if (existing.status === 'Completed') {
      throw new ServiceError(400, 'Completed sessions cannot be cancelled.');
    }

    const now = new Date();

    const { updatedOpp, activeSignups } = await this.prisma.$transaction(
      async (tx) => {
        const oppRow = await tx.opportunity.update({
          where: { id },
          data: {
            status: 'Cancelled',
            updatedAt: now,
            updatedBy: actor.name,
          },
        });

        await tx.scheduledReminder.updateMany({
          where: { opportunityId: id, status: 'pending' },
          data: { status: 'cancelled' },
        });

        const active = await tx.signup.findMany({
          where: {
            opportunityId: id,
            status: { in: ['Approved', 'Pending'] },
          },
          select: { userId: true },
          distinct: ['userId'],
        });

        return { updatedOpp: mapOpportunity(oppRow), activeSignups: active };
      }
    );

    const notifiedUserIds: string[] = [];
    const noteText = reason?.trim() ? ` Reason: ${reason.trim()}.` : '';
    const message = `Organizer ${actor.name} cancelled the ${existing.date} (${existing.startTime}) session.${noteText} All scheduled reminders have been cancelled.`;

    for (const row of activeSignups) {
      const inserted = await this.notifyAndMaybePush({
        userId: row.userId,
        opportunityId: id,
        type: 'event_cancelled',
        title: `Event Cancelled: ${existing.title}`,
        message,
        dedupKey: `event-cancelled:${id}:${row.userId}`,
        createdAt: now,
      });
      if (inserted) {
        notifiedUserIds.push(row.userId);
      }
    }

    return {
      opportunity: updatedOpp,
      notifiedUserIds,
    };
  }

  async deleteOpportunity(id: string, actor: ActorIdentity): Promise<void> {
    const existing = await this.getOpportunityByIdOrThrow(id);
    this.assertOrganizerOwnsOpportunity(existing, actor);

    const activeSignups = await this.prisma.signup.findMany({
      where: {
        opportunityId: id,
        status: { in: ['Approved', 'Pending'] },
      },
      select: { userId: true },
      distinct: ['userId'],
    });

    await this.prisma.scheduledReminder.updateMany({
      where: { opportunityId: id, status: 'pending' },
      data: { status: 'cancelled' },
    });

    if (existing.status !== 'Completed' && existing.status !== 'Cancelled') {
      const now = new Date();
      for (const row of activeSignups) {
        await this.notifyAndMaybePush({
          userId: row.userId,
          opportunityId: null,
          referenceKey: id,
          type: 'event_cancelled',
          title: `Opportunity Removed: ${existing.title}`,
          message: `Organizer ${actor.name} removed this ${existing.date} opportunity. Scheduled reminders have been cancelled.`,
          dedupKey: `event-deleted:${id}:${row.userId}`,
          createdAt: now,
        });
      }
    }

    await this.prisma.opportunity.delete({ where: { id } });
  }

  async updateAttendanceStatus(
    registrationId: string,
    attendanceStatus: AttendanceStatus | 'Rejected',
    actor: ActorIdentity
  ): Promise<Registration> {
    const reg = await this.prisma.signup.findUnique({
      where: { id: registrationId },
      include: { opportunity: true, attendance: true },
    });
    if (!reg) {
      throw new ServiceError(404, 'Participant registration not found.');
    }

    const opp = mapOpportunity(reg.opportunity);
    this.assertOrganizerOwnsOpportunity(opp, actor);

    const decision = toPrismaAttendanceDecision(attendanceStatus);
    const verifiedHours = decision === 'Approved' ? opp.hours : 0;
    const isFinalDecision = decision === 'Approved' || decision === 'Rejected';
    const reviewedAt = isFinalDecision ? new Date() : null;
    const todayStr = reviewedAt ? reviewedAt.toISOString().slice(0, 10) : 'now';

    const updatedSignup = await this.prisma.signup.update({
      where: { id: registrationId },
      data: {
        attendance: {
          upsert: {
            create: {
              id: `att-${registrationId}`,
              status: decision,
              approvedBy: isFinalDecision ? actor.id : null,
              approvedByName: isFinalDecision ? actor.name : null,
              verifiedHours,
              reviewedAt,
            },
            update: {
              status: decision,
              approvedBy: isFinalDecision ? actor.id : null,
              approvedByName: isFinalDecision ? actor.name : null,
              verifiedHours,
              reviewedAt,
            },
          },
        },
      },
      include: { attendance: true },
    });

    if (decision === 'Approved') {
      await this.notifyAndMaybePush({
        userId: reg.userId,
        opportunityId: opp.id,
        type: 'attendance_approved',
        title: `Attendance Approved: ${opp.title}`,
        message: `${actor.name} approved your attendance and recorded ${opp.hours.toFixed(1)} volunteering hours for ${opp.date}.`,
        dedupKey: `attendance:${registrationId}:Approved:${todayStr}`,
      });
    } else if (decision === 'Rejected') {
      await this.notifyAndMaybePush({
        userId: reg.userId,
        opportunityId: opp.id,
        type: 'attendance_absent',
        title: `Attendance Marked Absent: ${opp.title}`,
        message: `${actor.name} marked your attendance as Absent for the ${opp.date} session. Contact ${opp.organizerEmail} if this is an error.`,
        dedupKey: `attendance:${registrationId}:Absent:${todayStr}`,
      });
    }

    return mapRegistration(updatedSignup);
  }

  async bulkApprovePendingAttendance(
    opportunityId: string,
    actor: ActorIdentity
  ): Promise<number> {
    const opp = await this.getOpportunityByIdOrThrow(opportunityId);
    this.assertOrganizerOwnsOpportunity(opp, actor);

    const pendingSignups = await this.prisma.signup.findMany({
      where: {
        opportunityId,
        status: 'Approved',
        OR: [
          { attendance: null },
          {
            attendance: {
              status: { in: ['PendingApproval', 'PendingSession'] },
            },
          },
        ],
      },
      include: { attendance: true },
    });

    if (pendingSignups.length === 0) return 0;

    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    await this.prisma.$transaction(async (tx) => {
      for (const reg of pendingSignups) {
        await tx.attendance.upsert({
          where: { signupId: reg.id },
          create: {
            id: `att-${reg.id}`,
            signupId: reg.id,
            status: 'Approved',
            approvedBy: actor.id,
            approvedByName: actor.name,
            verifiedHours: opp.hours,
            reviewedAt: now,
          },
          update: {
            status: 'Approved',
            approvedBy: actor.id,
            approvedByName: actor.name,
            verifiedHours: opp.hours,
            reviewedAt: now,
          },
        });
      }
    });

    for (const reg of pendingSignups) {
      await this.notifyAndMaybePush({
        userId: reg.userId,
        opportunityId: opp.id,
        type: 'attendance_approved',
        title: `Attendance Approved: ${opp.title}`,
        message: `${actor.name} approved your attendance and recorded ${opp.hours.toFixed(1)} volunteering hours for ${opp.date}.`,
        dedupKey: `attendance:${reg.id}:Approved:${todayStr}`,
      });
    }

    return pendingSignups.length;
  }

  async updateSignupStatus(
    registrationId: string,
    signupStatus: SignupStatus,
    actor: ActorIdentity
  ): Promise<{ registration: Registration; opportunity: Opportunity }> {
    const { savedSignup, updatedOpp, prevStatus } =
      await this.prisma.$transaction(async (tx) => {
        const reg = await tx.signup.findUnique({
          where: { id: registrationId },
          include: { opportunity: true, attendance: true },
        });
        if (!reg) {
          throw new ServiceError(404, 'Registration not found.');
        }

        const opp = mapOpportunity(reg.opportunity);
        this.assertOrganizerOwnsOpportunity(opp, actor);

        if (
          (signupStatus === 'Approved' || signupStatus === 'Pending') &&
          (opp.status === 'Completed' || opp.status === 'Cancelled')
        ) {
          throw new ServiceError(
            400,
            `Cannot confirm a spot for a ${opp.status.toLowerCase()} activity.`
          );
        }

        const wasSeatHolder =
          reg.status === 'Approved' || reg.status === 'Pending';
        const willHoldSeat =
          signupStatus === 'Approved' || signupStatus === 'Pending';
        const delta =
          !wasSeatHolder && willHoldSeat
            ? 1
            : wasSeatHolder && !willHoldSeat
              ? -1
              : 0;

        if (delta === 1) {
          const claimed = await tx.opportunity.updateMany({
            where: {
              id: opp.id,
              registeredCount: { lt: opp.capacity },
            },
            data: { registeredCount: { increment: 1 } },
          });
          if (claimed.count === 0) {
            throw new ServiceError(
              409,
              'Cannot approve signup: opportunity capacity is already full.'
            );
          }
        } else if (delta === -1) {
          const nextCount = Math.max(0, opp.registeredCount - 1);
          await tx.opportunity.update({
            where: { id: opp.id },
            data: { registeredCount: nextCount },
          });
        }

        const refreshedOpp = await tx.opportunity.findUniqueOrThrow({
          where: { id: opp.id },
        });
        const nextOppStatus: PrismaOpportunityStatus =
          refreshedOpp.status === 'Completed' ||
          refreshedOpp.status === 'Cancelled'
            ? refreshedOpp.status
            : refreshedOpp.registeredCount >= refreshedOpp.capacity
              ? 'Full'
              : 'Open';

        const finalOpp =
          nextOppStatus !== refreshedOpp.status
            ? await tx.opportunity.update({
                where: { id: opp.id },
                data: { status: nextOppStatus },
              })
            : refreshedOpp;

        const clearAttendance =
          signupStatus === 'Cancelled' || signupStatus === 'Rejected';

        const saved = await tx.signup.update({
          where: { id: registrationId },
          data: {
            status: signupStatus as PrismaSignupStatus,
            ...(clearAttendance
              ? {
                  attendance: {
                    upsert: {
                      create: {
                        id: `att-${registrationId}`,
                        status: 'PendingSession',
                        verifiedHours: 0,
                      },
                      update: {
                        status: 'PendingSession',
                        verifiedHours: 0,
                      },
                    },
                  },
                }
              : {}),
          },
          include: { attendance: true },
        });

        const mappedOpp = mapOpportunity(finalOpp);
        if (clearAttendance) {
          await tx.scheduledReminder.updateMany({
            where: { signupId: registrationId, status: 'pending' },
            data: { status: 'cancelled' },
          });
        } else if (signupStatus === 'Approved' && reg.status !== 'Approved') {
          await this.scheduleRemindersForSignup(tx, {
            signupId: registrationId,
            userId: reg.userId,
            opportunity: mappedOpp,
            includeOneHour: reg.includeOneHourReminder,
            resetExisting: false,
          });
        }

        return {
          savedSignup: saved,
          updatedOpp: mappedOpp,
          prevStatus: reg.status as SignupStatus,
        };
      });

    if (prevStatus !== 'Approved' && signupStatus === 'Approved') {
      await this.notifyAndMaybePush({
        userId: savedSignup.userId,
        opportunityId: updatedOpp.id,
        type: 'registration_confirmed',
        title: `Spot Approved: ${updatedOpp.title}`,
        message: `Organizer ${actor.name} approved your registration for ${updatedOpp.date} (${updatedOpp.startTime} – ${updatedOpp.endTime}). Reminders are scheduled.`,
        dedupKey: `reg:${registrationId}:approved:${Date.now()}`,
      });
    } else if (
      (signupStatus === 'Cancelled' || signupStatus === 'Rejected') &&
      prevStatus !== signupStatus
    ) {
      await this.notifyAndMaybePush({
        userId: savedSignup.userId,
        opportunityId: updatedOpp.id,
        type: 'registration_cancelled',
        title:
          signupStatus === 'Rejected'
            ? `Registration Declined: ${updatedOpp.title}`
            : `Registration Cancelled: ${updatedOpp.title}`,
        message: `Organizer ${actor.name} updated your signup status to ${signupStatus} for ${updatedOpp.date}. Scheduled reminders were cancelled.`,
        dedupKey: `reg:${registrationId}:${signupStatus}:${actor.id}:${Date.now()}`,
      });
    }

    return {
      registration: mapRegistration(savedSignup),
      opportunity: updatedOpp,
    };
  }

  async processDueReminders(
    nowIso: string = new Date().toISOString()
  ): Promise<{ processed: number; notificationsCreated: number }> {
    const nowDate = new Date(nowIso);

    const dueRows = await this.prisma.scheduledReminder.findMany({
      where: {
        status: 'pending',
        scheduledForUtc: { lte: nowDate },
        signup: { status: 'Approved' },
        opportunity: { status: { notIn: ['Cancelled', 'Completed'] } },
      },
      include: {
        opportunity: true,
      },
      orderBy: { scheduledForUtc: 'asc' },
    });

    let processed = 0;
    let notificationsCreated = 0;

    for (const row of dueRows) {
      // Atomic claim prevents duplicate reminder notifications across concurrent ticks
      const claimed = await this.prisma.scheduledReminder.updateMany({
        where: { id: row.id, status: 'pending' },
        data: { status: 'sent', sentAt: nowDate },
      });
      if (claimed.count === 0) continue;

      processed += 1;
      const rType = fromPrismaReminderType(row.reminderType);
      const opp = row.opportunity;

      let notifType: NotificationType = 'reminder_24h';
      let title = `24-Hour Reminder: ${opp.title}`;
      let message = `Starts tomorrow (${opp.date}) at ${opp.startTime} (${row.timezone}) · ${opp.location}.`;

      if (rType === 'event_day') {
        notifType = 'reminder_event_day';
        title = `Event Day Reminder: ${opp.title}`;
        message = `Today at ${opp.startTime} – ${opp.endTime} (${row.timezone}) · ${opp.location}.`;
      } else if (rType === '1h') {
        notifType = 'reminder_1h';
        title = `Starting in 1 Hour: ${opp.title}`;
        message = `Session begins at ${opp.startTime} (${row.timezone}) at ${opp.location}.`;
      }

      const inserted = await this.notifyAndMaybePush({
        userId: row.userId,
        opportunityId: row.opportunityId,
        type: notifType,
        title,
        message,
        dedupKey: `reminder:${row.id}:${row.scheduledForUtc.toISOString()}`,
        createdAt: nowDate,
      });

      if (inserted) {
        notificationsCreated += 1;
      }
    }

    return { processed, notificationsCreated };
  }

  /**
   * Deterministic, rule-based opportunity recommendation engine.
   * Matches student profile interests, optional preferred causes, past participation causes,
   * and open seat availability without any AI API calls.
   */
  async getRuleBasedRecommendations(
    studentId: string,
    preferredCauses: string[] = []
  ): Promise<RecommendationsResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: studentId },
      select: { interests: true },
    });

    const interestSet = new Set(
      [...(user?.interests ?? []), ...preferredCauses]
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );

    const existingSignups = await this.prisma.signup.findMany({
      where: { userId: studentId },
      include: { opportunity: { select: { cause: true, category: true } } },
    });

    const activeOppIds = new Set(
      existingSignups
        .filter((s) => s.status === 'Approved' || s.status === 'Pending')
        .map((s) => s.opportunityId)
    );

    const pastCauses = new Set(
      existingSignups
        .filter((s) => s.status === 'Approved')
        .map((s) => s.opportunity.cause.toLowerCase())
    );

    const openOpps = await this.prisma.opportunity.findMany({
      where: {
        status: 'Open',
      },
      orderBy: { startAt: 'asc' },
    });

    const scored: RecommendationItem[] = [];

    for (const row of openOpps) {
      if (row.registeredCount >= row.capacity) continue;
      if (activeOppIds.has(row.id)) continue;

      const opp = mapOpportunity(row);
      let score = 0;
      const matchedInterests: string[] = [];
      const reasons: string[] = [];

      if (interestSet.has(opp.cause.toLowerCase())) {
        score += 50;
        matchedInterests.push(opp.cause);
        reasons.push(`Matches your interest in ${opp.cause}`);
      }
      if (interestSet.has(opp.category.toLowerCase())) {
        score += 25;
        matchedInterests.push(opp.category);
        reasons.push(`Matches category preference: ${opp.category}`);
      }
      if (pastCauses.has(opp.cause.toLowerCase())) {
        score += 20;
        reasons.push(`Aligns with your previous ${opp.cause} participation`);
      }
      if (
        opp.isWeekend &&
        opp.cause === 'Education' &&
        interestSet.has('education')
      ) {
        score += 15;
        reasons.push('Weekend education activity matching your interests');
      }

      const spotsLeft = opp.capacity - opp.registeredCount;
      if (spotsLeft >= 3) {
        score += 10;
        reasons.push(`${spotsLeft} open seats available`);
      } else {
        score += 5;
        reasons.push(`${spotsLeft} spot${spotsLeft === 1 ? '' : 's'} remaining`);
      }

      scored.push({
        opportunity: opp,
        score,
        matchedInterests,
        reasons,
      });
    }

    scored.sort(
      (a, b) =>
        b.score - a.score ||
        a.opportunity.date.localeCompare(b.opportunity.date)
    );

    return {
      mode: 'rule-based',
      label:
        'Rule-based recommendations matched to your profile interests, preferred causes, and open seats.',
      recommendations: scored.slice(0, 4),
    };
  }

  async savePushSubscription(
    userId: string,
    sub: { endpoint: string; keys: { p256dh: string; auth: string } }
  ): Promise<void> {
    await this.prisma.pushSubscription.upsert({
      where: {
        userId_endpoint: {
          userId,
          endpoint: sub.endpoint,
        },
      },
      update: {
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
      create: {
        id: `push-${crypto.randomUUID()}`,
        userId,
        endpoint: sub.endpoint,
        p256dh: sub.keys.p256dh,
        auth: sub.keys.auth,
      },
    });
  }

  async removePushSubscription(userId: string, endpoint: string): Promise<void> {
    await this.prisma.pushSubscription.deleteMany({
      where: { userId, endpoint },
    });
  }

  async resetSampleData(actor: ActorIdentity): Promise<void> {
    if (!actor.isDemo) {
      throw new ServiceError(
        403,
        'Sample data reset is only available in Demo Mode.'
      );
    }
    await resetDatabaseToSample(this.prisma);
  }
}
