import {
  OpportunityStatus as PrismaOpportunityStatus,
  ReminderType as PrismaReminderType,
  SignupStatus as PrismaSignupStatus,
  AttendanceDecision as PrismaAttendanceDecision,
  type PrismaClient,
} from '@prisma/client';
import {
  INITIAL_OPPORTUNITIES,
  INITIAL_REGISTRATIONS,
  ORGANIZER_PROFILE,
  STUDENT_PROFILE,
} from './seedData.ts';
import { computeReminderSchedule, eventStartUtc } from './timezone.ts';

function toPrismaReminderType(type: '24h' | 'event_day' | '1h'): PrismaReminderType {
  if (type === '24h') return 'h24';
  if (type === '1h') return 'h1';
  return 'event_day';
}

function toPrismaSignupStatus(status: string): PrismaSignupStatus {
  if (status === 'Pending' || status === 'Waitlisted') return 'Pending';
  if (status === 'Rejected') return 'Rejected';
  if (status === 'Cancelled') return 'Cancelled';
  return 'Approved';
}

function toPrismaAttendanceDecision(status: string): PrismaAttendanceDecision {
  if (status === 'Approved') return 'Approved';
  if (status === 'Pending Approval') return 'PendingApproval';
  if (status === 'Absent' || status === 'Rejected') return 'Rejected';
  return 'PendingSession';
}

const SAMPLE_STUDENT_ACCOUNTS = [
  {
    id: 'stu-liam-patel',
    email: 'liam.patel@university.edu',
    fullName: 'Liam Patel',
    college: 'State University',
    course: 'Applied Mathematics · Sophomore',
    interests: ['Education', 'Digital Inclusion'],
  },
  {
    id: 'stu-sofia-reyes',
    email: 'sofia.reyes@university.edu',
    fullName: 'Sofia Reyes',
    college: 'State University',
    course: 'Electrical Engineering · Senior',
    interests: ['Education', 'Digital Inclusion'],
  },
  {
    id: 'stu-noah-kim',
    email: 'noah.kim@university.edu',
    fullName: 'Noah Kim',
    college: 'State University',
    course: 'Data Science · Junior',
    interests: ['Education', 'Tech Workshops'],
  },
  {
    id: 'stu-amara-osei',
    email: 'amara.osei@university.edu',
    fullName: 'Amara Osei',
    college: 'State University',
    course: 'Education Policy · Senior',
    interests: ['Civic Arts', 'Education'],
  },
  {
    id: 'stu-ethan-brooks',
    email: 'ethan.brooks@university.edu',
    fullName: 'Ethan Brooks',
    college: 'State University',
    course: 'Environmental Science · Sophomore',
    interests: ['Environment'],
  },
];

export async function ensureDemoUsers(prisma: PrismaClient): Promise<void> {
  const now = new Date();

  await prisma.user.upsert({
    where: { id: STUDENT_PROFILE.id },
    update: {},
    create: {
      id: STUDENT_PROFILE.id,
      email: STUDENT_PROFILE.email,
      passwordHash: '!demo-account-password-login-disabled',
      fullName: STUDENT_PROFILE.name,
      role: 'student',
      college: 'State University',
      course: 'B.S. Computer Science · Class of 2027',
      interests: ['Education', 'Digital Inclusion', 'Food Security'],
      verificationStatus: 'verified',
      verifiedAt: now,
      verifiedBy: 'demo-seed',
      isDemo: true,
    },
  });

  await prisma.user.upsert({
    where: { id: ORGANIZER_PROFILE.id },
    update: {},
    create: {
      id: ORGANIZER_PROFILE.id,
      email: ORGANIZER_PROFILE.email,
      passwordHash: '!demo-account-password-login-disabled',
      fullName: ORGANIZER_PROFILE.name,
      role: 'organizer',
      interests: [],
      organizationName: 'Civic Impact Collective',
      organizationType: 'University Outreach Partner',
      organizationDetails:
        'Demo community partner coordinating weekend education and literacy programs.',
      verificationStatus: 'verified',
      verifiedAt: now,
      verifiedBy: 'demo-seed',
      isDemo: true,
    },
  });

  for (const stu of SAMPLE_STUDENT_ACCOUNTS) {
    await prisma.user.upsert({
      where: { id: stu.id },
      update: {},
      create: {
        id: stu.id,
        email: stu.email,
        passwordHash: '!demo-account-password-login-disabled',
        fullName: stu.fullName,
        role: 'student',
        college: stu.college,
        course: stu.course,
        interests: stu.interests,
        verificationStatus: 'verified',
        verifiedAt: now,
        verifiedBy: 'demo-seed',
        isDemo: true,
      },
    });
  }
}

export async function seedIfEmpty(prisma: PrismaClient): Promise<void> {
  await ensureDemoUsers(prisma);
  const count = await prisma.opportunity.count();
  if (count > 0) return;
  await seedSampleData(prisma);
}

export async function seedSampleData(prisma: PrismaClient): Promise<void> {
  await ensureDemoUsers(prisma);

  for (const o of INITIAL_OPPORTUNITIES) {
    const tz = o.timezone || 'America/Los_Angeles';
    const startAt = eventStartUtc(o.date, o.startTime, tz);

    await prisma.opportunity.upsert({
      where: { id: o.id },
      update: {},
      create: {
        id: o.id,
        organizerId: o.createdByOrganizerId,
        title: o.title,
        summary: o.summary,
        description: o.description,
        responsibilities: o.responsibilities,
        requirements: o.requirements,
        organizerName: o.organizerName,
        organizerType: o.organizerType,
        organizerEmail: o.organizerEmail,
        cause: o.cause,
        category: o.category,
        date: o.date,
        startTime: o.startTime,
        endTime: o.endTime,
        startAt,
        isWeekend: o.isWeekend,
        location: o.location,
        address: o.address,
        isRemote: o.isRemote,
        timezone: tz,
        capacity: o.capacity,
        registeredCount: o.registeredCount,
        hours: o.hours,
        imageUrl: o.imageUrl ?? null,
        accentTone: o.accentTone,
        status: o.status as PrismaOpportunityStatus,
      },
    });
  }

  for (const r of INITIAL_REGISTRATIONS) {
    const signupStatus = toPrismaSignupStatus(r.signupStatus);
    const attendanceDecision = toPrismaAttendanceDecision(r.attendanceStatus);
    const reviewedAt = r.reviewedAt ? new Date(`${r.reviewedAt}T12:00:00.000Z`) : null;

    await prisma.signup.upsert({
      where: { id: r.id },
      update: {},
      create: {
        id: r.id,
        opportunityId: r.opportunityId,
        userId: r.studentId,
        status: signupStatus,
        studentName: r.studentName,
        studentEmail: r.studentEmail,
        academicProgram: r.academicProgram,
        registeredAt: r.registeredAt,
        note: r.note,
        recordOrigin: r.recordOrigin,
        includeOneHourReminder: true,
        attendance: {
          create: {
            id: `att-${r.id}`,
            status: attendanceDecision,
            approvedBy: attendanceDecision === 'Approved' ? ORGANIZER_PROFILE.id : null,
            approvedByName: r.reviewedBy ?? null,
            verifiedHours: r.creditedHours,
            reviewedAt,
          },
        },
      },
    });

    const opp = INITIAL_OPPORTUNITIES.find((o) => o.id === r.opportunityId);
    if (opp && signupStatus === 'Approved' && opp.status !== 'Completed') {
      const tz = opp.timezone || 'America/Los_Angeles';
      const slots = computeReminderSchedule(opp.date, opp.startTime, tz, true);
      for (const slot of slots) {
        const remId = `rem-${r.id}-${slot.reminderType}`;
        await prisma.scheduledReminder.upsert({
          where: { id: remId },
          update: {},
          create: {
            id: remId,
            userId: r.studentId,
            opportunityId: opp.id,
            signupId: r.id,
            reminderType: toPrismaReminderType(slot.reminderType),
            scheduledForUtc: new Date(slot.scheduledForUtc),
            timezone: tz,
            status: 'pending',
          },
        });
      }
    }
  }

  const seedNotifs = [
    {
      id: 'notif-seed-maya-reg-1',
      userId: 'stu-maya-lin',
      opportunityId: 'opp-weekend-math',
      type: 'registration_confirmed',
      title: 'Registration Confirmed: Saturday Elementary Math & Reading Studio',
      message:
        'Your spot for Saturday, Dec 12 (09:00 AM – 12:30 PM, America/Los_Angeles) is confirmed. Automatic reminders are scheduled.',
      isRead: false,
      createdAt: new Date('2026-12-04T17:15:00.000Z'),
      dedupKey: 'seed:reg-maya-1:confirmed',
    },
    {
      id: 'notif-seed-maya-wait-1',
      userId: 'stu-maya-lin',
      opportunityId: 'opp-food-pantry',
      type: 'registration_waitlisted',
      title: 'Pending Review: Community Harvest Produce & Pantry Sorting',
      message:
        'Your sample registration for Friday, Dec 11 at 02:00 PM is pending organizer review.',
      isRead: false,
      createdAt: new Date('2026-12-06T19:40:00.000Z'),
      dedupKey: 'seed:reg-maya-3:pending',
    },
    {
      id: 'notif-seed-maya-att-1',
      userId: 'stu-maya-lin',
      opportunityId: 'opp-civic-mural-archive',
      type: 'attendance_approved',
      title: 'Attendance Approved: Neighborhood Bilingual Storybook Packaging Day',
      message:
        'Elena Vance recorded sample attendance approval (4.0 hrs) for the Dec 5 session.',
      isRead: true,
      createdAt: new Date('2026-12-06T22:10:00.000Z'),
      dedupKey: 'seed:reg-maya-2:approved',
    },
  ];

  for (const n of seedNotifs) {
    await prisma.notification.upsert({
      where: { dedupKey: n.dedupKey },
      update: {},
      create: n,
    });
  }
}

export async function resetDatabaseToSample(prisma: PrismaClient): Promise<void> {
  await ensureDemoUsers(prisma);
  const sampleOppIds = INITIAL_OPPORTUNITIES.map((o) => o.id);

  await prisma.$transaction(async (tx) => {
    await tx.scheduledReminder.deleteMany({
      where: {
        userId: STUDENT_PROFILE.id,
        signup: { recordOrigin: 'sample-preview' },
      },
    });

    await tx.notification.deleteMany({
      where: { userId: STUDENT_PROFILE.id },
    });

    await tx.signup.deleteMany({
      where: {
        opportunityId: { in: sampleOppIds },
        recordOrigin: 'sample-preview',
      },
    });

    for (const o of INITIAL_OPPORTUNITIES) {
      const realApprovedCount = await tx.signup.count({
        where: {
          opportunityId: o.id,
          status: 'Approved',
          recordOrigin: 'api-verified',
        },
      });
      const totalRegistered = o.registeredCount + realApprovedCount;
      const effectiveStatus: PrismaOpportunityStatus =
        o.status === 'Completed' || o.status === 'Cancelled'
          ? (o.status as PrismaOpportunityStatus)
          : totalRegistered >= o.capacity
            ? 'Full'
            : 'Open';
      const tz = o.timezone || 'America/Los_Angeles';
      const startAt = eventStartUtc(o.date, o.startTime, tz);

      await tx.opportunity.upsert({
        where: { id: o.id },
        update: {
          title: o.title,
          summary: o.summary,
          description: o.description,
          responsibilities: o.responsibilities,
          requirements: o.requirements,
          organizerName: o.organizerName,
          organizerType: o.organizerType,
          organizerEmail: o.organizerEmail,
          cause: o.cause,
          category: o.category,
          date: o.date,
          startTime: o.startTime,
          endTime: o.endTime,
          startAt,
          isWeekend: o.isWeekend,
          location: o.location,
          address: o.address,
          isRemote: o.isRemote,
          timezone: tz,
          capacity: o.capacity,
          registeredCount: totalRegistered,
          hours: o.hours,
          imageUrl: o.imageUrl ?? null,
          accentTone: o.accentTone,
          status: effectiveStatus,
          organizerId: o.createdByOrganizerId,
          updatedAt: null,
          updatedBy: null,
        },
        create: {
          id: o.id,
          organizerId: o.createdByOrganizerId,
          title: o.title,
          summary: o.summary,
          description: o.description,
          responsibilities: o.responsibilities,
          requirements: o.requirements,
          organizerName: o.organizerName,
          organizerType: o.organizerType,
          organizerEmail: o.organizerEmail,
          cause: o.cause,
          category: o.category,
          date: o.date,
          startTime: o.startTime,
          endTime: o.endTime,
          startAt,
          isWeekend: o.isWeekend,
          location: o.location,
          address: o.address,
          isRemote: o.isRemote,
          timezone: tz,
          capacity: o.capacity,
          registeredCount: totalRegistered,
          hours: o.hours,
          imageUrl: o.imageUrl ?? null,
          accentTone: o.accentTone,
          status: effectiveStatus,
        },
      });
    }
  });

  await seedSampleData(prisma);
}
