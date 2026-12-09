import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server.ts';
import { ORGANIZER_PROFILE, STUDENT_PROFILE } from '../src/server/seedData.ts';
import { createPersistedSession } from '../src/server/auth.ts';
import { VolunteerService, type ActorIdentity } from '../src/server/volunteerService.ts';
import type {
  AuthenticatedUser,
  OpportunityFormValues,
  UserProfile,
} from '../src/types/volunteer.ts';
import { createIsolatedTestDb } from './testHelper.ts';

const organizerActor: ActorIdentity = {
  id: ORGANIZER_PROFILE.id,
  role: 'organizer',
  name: ORGANIZER_PROFILE.name,
  email: ORGANIZER_PROFILE.email,
  verificationStatus: 'verified',
  isDemo: true,
};

const otherOrganizerUser: AuthenticatedUser = {
  id: 'org-unauthorized',
  role: 'organizer',
  fullName: 'Other Organizer',
  email: 'other@example.org',
  initials: 'OO',
  subtitle: 'Other Nonprofit',
  interests: [],
  verificationStatus: 'verified',
  isDemo: false,
  createdAt: new Date().toISOString(),
};

const studentA: UserProfile = { ...STUDENT_PROFILE };
const studentB: UserProfile = {
  id: 'stu-test-b',
  name: 'Jordan Rivera',
  email: 'jordan.rivera@university.edu',
  subtitle: 'Sociology · Senior',
  initials: 'JR',
};
const studentC: UserProfile = {
  id: 'stu-test-c',
  name: 'Priya Nair',
  email: 'priya.nair@university.edu',
  subtitle: 'Biology · Sophomore',
  initials: 'PN',
};
const studentD: UserProfile = {
  id: 'stu-test-d',
  name: 'Devon Brooks',
  email: 'devon.brooks@university.edu',
  subtitle: 'History · Junior',
  initials: 'DB',
};

async function ensureStudentUsers(
  prisma: import('@prisma/client').PrismaClient,
  students: UserProfile[]
): Promise<void> {
  for (const s of students) {
    await prisma.user.upsert({
      where: { id: s.id },
      update: {},
      create: {
        id: s.id,
        email: s.email,
        passwordHash: '!test',
        fullName: s.name,
        role: 'student',
        college: 'State University',
        course: s.subtitle,
        interests: ['Education'],
        verificationStatus: 'verified',
        isDemo: false,
      },
    });
  }
}

function makeOpportunityPayload(
  overrides: Partial<OpportunityFormValues> = {}
): OpportunityFormValues {
  return {
    title: 'Weekend Community STEM Clinic',
    summary: 'Support local students with hands-on coding and math workshops.',
    description:
      'Volunteers guide small groups of middle school students through introductory science and coding challenges.',
    responsibilitiesText: 'Lead table exercises\nHelp with setup',
    requirementsText: 'Arrive 10 minutes early',
    organizerName: 'Civic Impact Collective',
    organizerType: 'Education Nonprofit',
    organizerEmail: 'e.vance@civicimpact.org',
    cause: 'Education',
    category: 'Tutoring & Mentoring',
    date: '2026-06-15',
    startTime: '09:00 AM',
    endTime: '12:00 PM',
    timezone: 'America/New_York',
    location: 'Downtown Library',
    address: '410 Oakridge Ave, Room 2B',
    isRemote: false,
    capacity: 2,
    hours: 3,
    ...overrides,
  };
}

test('Organizer event updates notify only active registered students with previous and updated details', async () => {
  const testDb = await createIsolatedTestDb('vc_notif_1');
  try {
    await ensureStudentUsers(testDb.prisma, [studentB, studentC, studentD]);
    const service = new VolunteerService(testDb.prisma);

    const opp = await service.createOpportunity(
      makeOpportunityPayload({ capacity: 2 }),
      organizerActor
    );

    await service.registerStudent({
      opportunityId: opp.id,
      student: studentA,
      note: 'Spot 1',
    });
    await service.registerStudent({
      opportunityId: opp.id,
      student: studentB,
      note: 'Spot 2',
    });

    // Capacity is now full -> third student blocked with 409
    await assert.rejects(
      () =>
        service.registerStudent({
          opportunityId: opp.id,
          student: studentD,
          note: 'Over capacity',
        }),
      /full capacity/i
    );

    // Cancel student B so B is no longer active; register student C into freed seat then cancel C
    const regs = await service.listRegistrations(organizerActor);
    const regB = regs.find((r) => r.opportunityId === opp.id && r.studentId === studentB.id)!;
    await service.cancelRegistration(regB.id, {
      id: studentB.id,
      role: 'student',
      name: studentB.name,
      email: studentB.email,
      verificationStatus: 'verified',
      isDemo: false,
    });

    const regC = await service.registerStudent({
      opportunityId: opp.id,
      student: studentC,
      note: 'Active seat 2',
    });

    const updateResult = await service.updateOpportunity(
      opp.id,
      makeOpportunityPayload({
        capacity: 2,
        date: '2026-06-16',
        startTime: '10:30 AM',
        location: 'North Campus Hub',
        address: '880 Innovation Way, Annex 104',
      }),
      organizerActor
    );

    assert.equal(updateResult.notifiedUserIds.length, 2);
    assert.ok(updateResult.notifiedUserIds.includes(studentA.id));
    assert.ok(updateResult.notifiedUserIds.includes(regC.registration.studentId));
    assert.ok(!updateResult.notifiedUserIds.includes(studentB.id));
    assert.ok(!updateResult.notifiedUserIds.includes(studentD.id));

    assert.ok(updateResult.opportunity.updatedAt);
    assert.equal(updateResult.opportunity.updatedBy, organizerActor.name);

    const notifsA = await service.listNotifications(studentA.id, 'updates');
    assert.equal(notifsA.length, 1);
    assert.equal(notifsA[0].type, 'event_update');
    assert.match(notifsA[0].message, /2026-06-15.*2026-06-16/);
    assert.match(notifsA[0].message, /09:00 AM.*10:30 AM/);
    assert.match(notifsA[0].message, /Downtown Library.*North Campus Hub/);
    assert.match(notifsA[0].message, /Elena Vance/);

    const notifsB = await service.listNotifications(studentB.id, 'updates');
    assert.equal(notifsB.length, 0);

    const notifsD = await service.listNotifications(studentD.id);
    assert.equal(notifsD.length, 0);
  } finally {
    await testDb.cleanup();
  }
});

test('Timezone-aware reminders schedule 24h, event_day, optional 1h, recalculate on reschedule, and prevent duplicates', async () => {
  const testDb = await createIsolatedTestDb('vc_notif_2');
  try {
    const service = new VolunteerService(testDb.prisma);

    // June 15, 2026 09:00 AM EDT (UTC-4) == 2026-06-15T13:00:00.000Z
    const opp = await service.createOpportunity(
      makeOpportunityPayload({
        date: '2026-06-15',
        startTime: '09:00 AM',
        timezone: 'America/New_York',
        capacity: 5,
      }),
      organizerActor
    );

    await service.registerStudent({
      opportunityId: opp.id,
      student: studentA,
      note: 'Timezone test',
      includeOneHourReminder: true,
    });

    let reminders = (await service.listScheduledRemindersForUser(studentA.id)).filter(
      (r) => r.opportunityId === opp.id
    );

    assert.equal(reminders.length, 3);
    const byType = new Map(reminders.map((r) => [r.reminderType, r]));
    assert.equal(byType.get('24h')?.scheduledForUtc, '2026-06-14T13:00:00.000Z');
    assert.equal(byType.get('event_day')?.scheduledForUtc, '2026-06-15T12:00:00.000Z');
    assert.equal(byType.get('1h')?.scheduledForUtc, '2026-06-15T12:00:00.000Z');

    // Toggle 1-hour reminder preference off and back on
    await service.updateUserPreferences(studentA.id, { includeOneHourReminder: false });
    reminders = (await service.listScheduledRemindersForUser(studentA.id)).filter(
      (r) => r.opportunityId === opp.id
    );
    assert.equal(reminders.find((r) => r.reminderType === '1h')?.status, 'cancelled');
    assert.equal(reminders.find((r) => r.reminderType === '24h')?.status, 'pending');

    await service.updateUserPreferences(studentA.id, { includeOneHourReminder: true });
    reminders = (await service.listScheduledRemindersForUser(studentA.id)).filter(
      (r) => r.opportunityId === opp.id
    );
    assert.equal(reminders.find((r) => r.reminderType === '1h')?.status, 'pending');

    // Reschedule & change timezone to America/Los_Angeles (June 16, 2026 09:00 AM PDT == 16:00Z)
    await service.updateOpportunity(
      opp.id,
      makeOpportunityPayload({
        date: '2026-06-16',
        startTime: '09:00 AM',
        timezone: 'America/Los_Angeles',
        capacity: 5,
      }),
      organizerActor
    );

    reminders = (await service.listScheduledRemindersForUser(studentA.id)).filter(
      (r) => r.opportunityId === opp.id
    );
    const updated24h = reminders.find((r) => r.reminderType === '24h');
    assert.equal(updated24h?.scheduledForUtc, '2026-06-15T16:00:00.000Z');
    assert.equal(updated24h?.timezone, 'America/Los_Angeles');

    // Process due 24h reminder at 2026-06-15T16:05:00.000Z and verify duplicate prevention
    const run1 = await service.processDueReminders('2026-06-15T16:05:00.000Z');
    assert.ok(run1.notificationsCreated >= 1);

    const run2 = await service.processDueReminders('2026-06-15T16:05:00.000Z');
    assert.equal(run2.processed, 0);
    assert.equal(run2.notificationsCreated, 0);

    const reminderNotifs = (await service.listNotifications(studentA.id)).filter(
      (n) => n.opportunityId === opp.id && n.type === 'reminder_24h'
    );
    assert.equal(reminderNotifs.length, 1);
  } finally {
    await testDb.cleanup();
  }
});

test('Cancelled registrations and cancelled events cancel pending reminders and emit cancellation notices', async () => {
  const testDb = await createIsolatedTestDb('vc_notif_3');
  try {
    await ensureStudentUsers(testDb.prisma, [studentB]);
    const service = new VolunteerService(testDb.prisma);

    const opp = await service.createOpportunity(
      makeOpportunityPayload({ capacity: 5, date: '2026-07-10', timezone: 'UTC' }),
      organizerActor
    );

    const regA = await service.registerStudent({
      opportunityId: opp.id,
      student: studentA,
      note: 'Will cancel',
    });
    await service.registerStudent({
      opportunityId: opp.id,
      student: studentB,
      note: 'Stays until event cancelled',
    });

    await service.cancelRegistration(regA.registration.id, {
      id: studentA.id,
      role: 'student',
      name: studentA.name,
      email: studentA.email,
      verificationStatus: 'verified',
      isDemo: true,
    });

    const remA = (await service.listScheduledRemindersForUser(studentA.id)).filter(
      (r) => r.registrationId === regA.registration.id
    );
    assert.ok(remA.every((r) => r.status === 'cancelled'));

    await service.cancelOpportunity(opp.id, organizerActor, 'Venue unavailable');

    const remB = (await service.listScheduledRemindersForUser(studentB.id)).filter(
      (r) => r.opportunityId === opp.id
    );
    assert.ok(remB.every((r) => r.status === 'cancelled'));

    const runAfterCancel = await service.processDueReminders('2026-07-10T10:00:00.000Z');
    const remindersForOppAfterCancel = [
      ...(await service.listNotifications(studentA.id)),
      ...(await service.listNotifications(studentB.id)),
    ].filter(
      (n) =>
        n.opportunityId === opp.id &&
        (n.type === 'reminder_24h' ||
          n.type === 'reminder_event_day' ||
          n.type === 'reminder_1h')
    );
    assert.equal(remindersForOppAfterCancel.length, 0);
    assert.equal(runAfterCancel.notificationsCreated, 0);

    const notifsA = await service.listNotifications(studentA.id);
    assert.ok(notifsA.some((n) => n.type === 'registration_cancelled'));
    assert.ok(!notifsA.some((n) => n.type === 'event_cancelled'));

    const notifsB = await service.listNotifications(studentB.id);
    assert.ok(notifsB.some((n) => n.type === 'event_cancelled'));
  } finally {
    await testDb.cleanup();
  }
});

test('Attendance approval & duplicate prevention + authorization and read/unread API boundaries', async () => {
  const testDb = await createIsolatedTestDb('vc_notif_4');
  const { app, service, stopScheduler } = createApp({
    prisma: testDb.prisma,
    disableBackgroundScheduler: true,
    skipAutoSeed: true,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Unauthenticated request blocked
    const unauthRes = await fetch(`${baseUrl}/api/notifications`);
    assert.equal(unauthRes.status, 401);

    // 2. Obtain student and organizer tokens via demo auth endpoint
    const stuSessionRes = await fetch(`${baseUrl}/api/auth/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'student' }),
    });
    const { token: studentToken } = (await stuSessionRes.json()) as { token: string };

    const orgSessionRes = await fetch(`${baseUrl}/api/auth/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'organizer' }),
    });
    const { token: orgToken } = (await orgSessionRes.json()) as { token: string };

    // 3. Student cannot mutate organizer opportunities (403)
    const forbiddenOppRes = await fetch(`${baseUrl}/api/opportunities`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify(makeOpportunityPayload()),
    });
    assert.equal(forbiddenOppRes.status, 403);

    // 4. Unauthorized organizer cannot edit org-civic-lab's opportunity (403)
    await testDb.prisma.user.create({
      data: {
        id: otherOrganizerUser.id,
        email: otherOrganizerUser.email,
        passwordHash: '!locked',
        fullName: otherOrganizerUser.fullName,
        role: 'organizer',
        verificationStatus: 'verified',
        isDemo: false,
      },
    });
    const { token: otherOrgToken } = await createPersistedSession(
      testDb.prisma,
      otherOrganizerUser
    );
    const forbiddenEditRes = await fetch(`${baseUrl}/api/opportunities/opp-weekend-math`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${otherOrgToken}`,
      },
      body: JSON.stringify(makeOpportunityPayload()),
    });
    assert.equal(forbiddenEditRes.status, 403);

    // 5. Attendance approval notifies student once (duplicate prevention)
    await service.updateAttendanceStatus('reg-maya-1', 'Approved', organizerActor);
    await service.updateAttendanceStatus('reg-maya-1', 'Approved', organizerActor);
    const mayaApprovedNotifs = (await service.listNotifications(STUDENT_PROFILE.id)).filter(
      (n) => n.opportunityId === 'opp-weekend-math' && n.type === 'attendance_approved'
    );
    assert.equal(mayaApprovedNotifs.length, 1);

    // 6. Read/unread & cross-user isolation
    const notifsRes = await fetch(`${baseUrl}/api/notifications?filter=unread`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(notifsRes.status, 200);
    const notifsJson = (await notifsRes.json()) as {
      notifications: Array<{ id: string; isRead: boolean }>;
      unreadCount: number;
    };
    assert.ok(notifsJson.unreadCount >= 2);
    const firstUnreadId = notifsJson.notifications[0].id;

    // Organizer cannot mark student's notification read (404)
    const crossUserRes = await fetch(`${baseUrl}/api/notifications/${firstUnreadId}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${orgToken}` },
    });
    assert.equal(crossUserRes.status, 404);

    // Student marks single notification read
    const markOneRes = await fetch(`${baseUrl}/api/notifications/${firstUnreadId}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(markOneRes.status, 200);
    const afterOne = (await markOneRes.json()) as { unreadCount: number };
    assert.equal(afterOne.unreadCount, notifsJson.unreadCount - 1);

    // Student marks all notifications read
    const markAllRes = await fetch(`${baseUrl}/api/notifications/mark-all-read`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(markAllRes.status, 200);
    const afterAll = (await markAllRes.json()) as { unreadCount: number };
    assert.equal(afterAll.unreadCount, 0);
  } finally {
    stopScheduler();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await testDb.cleanup();
  }
});
