import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server.ts';
import type {
  AuthenticatedUser,
  Opportunity,
  OpportunityFormValues,
  RecommendationsResponse,
  Registration,
} from '../src/types/volunteer.ts';
import { createIsolatedTestDb } from './testHelper.ts';

function makePayload(overrides: Partial<OpportunityFormValues> = {}): OpportunityFormValues {
  return {
    title: 'Saturday Youth Coding & Robotics Lab',
    summary: 'Mentor middle schoolers in weekend hands-on coding exercises.',
    description:
      'Volunteers facilitate small-group debugging, Scratch/Python exercises, and robotics demos.',
    responsibilitiesText: 'Guide coding stations\nAssist with equipment setup',
    requirementsText: 'Basic programming comfort',
    organizerName: 'Bay Area STEM Collective',
    organizerType: 'Education Nonprofit',
    organizerEmail: 'stem@bayareacollective.org',
    cause: 'Education',
    category: 'Tutoring & Mentoring',
    date: '2026-12-19', // Saturday
    startTime: '10:00 AM',
    endTime: '02:00 PM',
    timezone: 'America/Los_Angeles',
    location: 'Downtown Tech Center',
    address: '500 Mission Blvd, Lab 202',
    isRemote: false,
    capacity: 1,
    hours: 4,
    ...overrides,
  };
}

test('End-to-end backend suite: profile, RBAC, opportunity filters, duplicate/capacity limits, verified attendance, notifications, and rule-based recommendations', async () => {
  const testDb = await createIsolatedTestDb('vc_backend_e2e');
  const { app, stopScheduler } = createApp({
    prisma: testDb.prisma,
    disableBackgroundScheduler: true,
    skipAutoSeed: true,
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 1. Register & authenticate Student 1, Student 2, and Verified Organizer
    const stu1Res = await fetch(`${baseUrl}/api/auth/register/student`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Aarav Mehta',
        email: 'aarav.mehta@university.edu',
        password: 'StudentPassword!1',
        college: 'Metro State University',
        course: 'Computer Science',
        interests: ['Education', 'Digital Inclusion'],
      }),
    });
    assert.equal(stu1Res.status, 201);
    const stu1 = (await stu1Res.json()) as { user: AuthenticatedUser; token: string };

    const stu2Res = await fetch(`${baseUrl}/api/auth/register/student`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Claire Novak',
        email: 'claire.novak@university.edu',
        password: 'StudentPassword!2',
        college: 'Metro State University',
        course: 'Environmental Studies',
        interests: ['Environment'],
      }),
    });
    assert.equal(stu2Res.status, 201);
    const stu2 = (await stu2Res.json()) as { user: AuthenticatedUser; token: string };

    const orgRes = await fetch(`${baseUrl}/api/auth/register/organizer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Elena Chen',
        email: 'elena.chen@bayareacollective.org',
        password: 'OrgPassword!1',
        organizationName: 'Bay Area STEM Collective',
        organizationType: 'Education Nonprofit',
        organizationDetails: 'Weekend STEM and robotics mentorship across public schools.',
      }),
    });
    assert.equal(orgRes.status, 201);
    const org = (await orgRes.json()) as { user: AuthenticatedUser; token: string };
    assert.equal(org.user.verificationStatus, 'verified');

    // 2. Profile GET & PUT
    const profileGet = await fetch(`${baseUrl}/api/profile`, {
      headers: { Authorization: `Bearer ${stu1.token}` },
    });
    assert.equal(profileGet.status, 200);

    const profilePut = await fetch(`${baseUrl}/api/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stu1.token}`,
      },
      body: JSON.stringify({
        fullName: 'Aarav K. Mehta',
        college: 'Metro State University',
        course: 'B.S. Computer Science',
        interests: ['Education', 'Environment'],
      }),
    });
    assert.equal(profilePut.status, 200);
    const profilePutJson = (await profilePut.json()) as { user: AuthenticatedUser };
    assert.equal(profilePutJson.user.fullName, 'Aarav K. Mehta');
    assert.deepEqual(profilePutJson.user.interests, ['Education', 'Environment']);

    // 3. Organizer creates capacity-1 weekend education opportunity + a second open environment opportunity
    const create1Res = await fetch(`${baseUrl}/api/opportunities`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${org.token}`,
      },
      body: JSON.stringify(makePayload({ capacity: 1 })),
    });
    assert.equal(create1Res.status, 201);
    const { opportunity: opp1 } = (await create1Res.json()) as { opportunity: Opportunity };
    assert.equal(opp1.createdByOrganizerId, org.user.id);
    assert.equal(opp1.isWeekend, true);

    const create2Res = await fetch(`${baseUrl}/api/opportunities`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${org.token}`,
      },
      body: JSON.stringify(
        makePayload({
          title: 'Sunday Creek Restoration Drive',
          cause: 'Environment',
          category: 'Fieldwork & Outdoors',
          date: '2026-12-20',
          location: 'Silver Creek Reserve',
          capacity: 8,
          hours: 3,
        })
      ),
    });
    assert.equal(create2Res.status, 201);
    const { opportunity: opp2 } = (await create2Res.json()) as { opportunity: Opportunity };

    // 4. Search & query filters on GET /api/opportunities
    const weekendEduRes = await fetch(
      `${baseUrl}/api/opportunities?weekendEducationOnly=true&search=Robotics`,
      { headers: { Authorization: `Bearer ${stu1.token}` } }
    );
    assert.equal(weekendEduRes.status, 200);
    const weekendEduJson = (await weekendEduRes.json()) as { opportunities: Opportunity[] };
    assert.ok(weekendEduJson.opportunities.some((o) => o.id === opp1.id));
    assert.ok(weekendEduJson.opportunities.every((o) => o.isWeekend && o.cause === 'Education'));

    const locDateRes = await fetch(
      `${baseUrl}/api/opportunities?cause=Environment&location=Silver%20Creek&date=2026-12-20`,
      { headers: { Authorization: `Bearer ${stu1.token}` } }
    );
    assert.equal(locDateRes.status, 200);
    const locDateJson = (await locDateRes.json()) as { opportunities: Opportunity[] };
    assert.equal(locDateJson.opportunities.length, 1);
    assert.equal(locDateJson.opportunities[0].id, opp2.id);

    // 5. Rule-based recommendations (before Student 1 registers for opp1)
    const recRes = await fetch(`${baseUrl}/api/recommendations`, {
      headers: { Authorization: `Bearer ${stu1.token}` },
    });
    assert.equal(recRes.status, 200);
    const recJson = (await recRes.json()) as RecommendationsResponse;
    assert.equal(recJson.mode, 'rule-based');
    assert.ok(recJson.recommendations.length > 0);
    assert.ok(
      recJson.recommendations.every(
        (item) => item.opportunity.status === 'Open' && item.opportunity.registeredCount < item.opportunity.capacity
      )
    );

    // Organizers cannot access student-only recommendations (403)
    const orgRecRes = await fetch(`${baseUrl}/api/recommendations`, {
      headers: { Authorization: `Bearer ${org.token}` },
    });
    assert.equal(orgRecRes.status, 403);

    // 6. Registration, duplicate prevention (409), and capacity limit enforcement (409)
    const reg1Res = await fetch(`${baseUrl}/api/opportunities/${opp1.id}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stu1.token}`,
      },
      body: JSON.stringify({ note: 'Can help with Python stations' }),
    });
    assert.equal(reg1Res.status, 201);
    const reg1Json = (await reg1Res.json()) as {
      registration: Registration;
      opportunity: Opportunity;
    };
    assert.equal(reg1Json.registration.signupStatus, 'Approved');
    assert.equal(reg1Json.opportunity.registeredCount, 1);
    assert.equal(reg1Json.opportunity.status, 'Full');

    // Duplicate registration by same student -> 409
    const dupRegRes = await fetch(`${baseUrl}/api/opportunities/${opp1.id}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stu1.token}`,
      },
      body: JSON.stringify({ note: 'Second attempt' }),
    });
    assert.equal(dupRegRes.status, 409);

    // Second student blocked when capacity is full -> 409
    const fullRegRes = await fetch(`${baseUrl}/api/opportunities/${opp1.id}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stu2.token}`,
      },
      body: JSON.stringify({ note: 'Trying full activity' }),
    });
    assert.equal(fullRegRes.status, 409);

    // Cancelling registration releases capacity atomically and re-opens opp1
    const cancelRes = await fetch(
      `${baseUrl}/api/registrations/${reg1Json.registration.id}/cancel`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${stu1.token}` },
      }
    );
    assert.equal(cancelRes.status, 200);
    const cancelJson = (await cancelRes.json()) as {
      registration: Registration;
      opportunity: Opportunity;
    };
    assert.equal(cancelJson.registration.signupStatus, 'Cancelled');
    assert.equal(cancelJson.opportunity.registeredCount, 0);
    assert.equal(cancelJson.opportunity.status, 'Open');

    // Now Student 2 can register into the reopened seat!
    const stu2RegRes = await fetch(`${baseUrl}/api/opportunities/${opp1.id}/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stu2.token}`,
      },
      body: JSON.stringify({ note: 'Taking opened seat' }),
    });
    assert.equal(stu2RegRes.status, 201);
    const stu2RegJson = (await stu2RegRes.json()) as { registration: Registration };

    // 7. RBAC: Student cannot approve/edit verified hours (403)
    const stuApproveAttempt = await fetch(
      `${baseUrl}/api/registrations/${stu2RegJson.registration.id}/attendance`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${stu2.token}`,
        },
        body: JSON.stringify({ attendanceStatus: 'Approved' }),
      }
    );
    assert.equal(stuApproveAttempt.status, 403);

    // 8. Organizer approves attendance -> attendance table records approved_by & verified_hours
    const orgApproveRes = await fetch(
      `${baseUrl}/api/registrations/${stu2RegJson.registration.id}/attendance`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${org.token}`,
        },
        body: JSON.stringify({ attendanceStatus: 'Approved' }),
      }
    );
    assert.equal(orgApproveRes.status, 200);
    const orgApproveJson = (await orgApproveRes.json()) as { registration: Registration };
    assert.equal(orgApproveJson.registration.attendanceStatus, 'Approved');
    assert.equal(orgApproveJson.registration.creditedHours, 4);

    const attendanceDbRow = await testDb.prisma.attendance.findUniqueOrThrow({
      where: { signupId: stu2RegJson.registration.id },
    });
    assert.equal(attendanceDbRow.status, 'Approved');
    assert.equal(attendanceDbRow.approvedBy, org.user.id);
    assert.equal(attendanceDbRow.verifiedHours, 4);

    // 9. Organizer updates opportunity -> registered Student 2 receives event_update notification
    const editRes = await fetch(`${baseUrl}/api/opportunities/${opp1.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${org.token}`,
      },
      body: JSON.stringify(
        makePayload({
          capacity: 2,
          location: 'West Annex Lab',
          address: '700 Pine St',
        })
      ),
    });
    assert.equal(editRes.status, 200);
    const editJson = (await editRes.json()) as { notifiedUserIds: string[] };
    assert.deepEqual(editJson.notifiedUserIds, [stu2.user.id]);

    // 10. Reminder job endpoint & organizer delete cascade
    const jobRes = await fetch(`${baseUrl}/api/jobs/process-reminders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${org.token}`,
      },
      body: JSON.stringify({ nowIso: '2026-12-19T18:00:00.000Z' }),
    });
    assert.equal(jobRes.status, 200);
    const jobJson = (await jobRes.json()) as { processed: number; notificationsCreated: number };
    assert.ok(jobJson.notificationsCreated >= 1);

    const delRes = await fetch(`${baseUrl}/api/opportunities/${opp2.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${org.token}` },
    });
    assert.equal(delRes.status, 200);
  } finally {
    stopScheduler();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await testDb.cleanup();
  }
});
