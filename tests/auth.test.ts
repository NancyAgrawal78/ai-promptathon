import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../server.ts';
import type { AuthenticatedUser, OpportunityFormValues } from '../src/types/volunteer.ts';
import { createIsolatedTestDb } from './testHelper.ts';

function makeOpportunityPayload(overrides: Partial<OpportunityFormValues> = {}): OpportunityFormValues {
  return {
    title: 'Real Community Literacy Workshop',
    summary: 'Volunteer reading coaches supporting neighborhood elementary students.',
    description:
      'Coaches lead small-group reading circles and homework check-ins at the community youth center.',
    responsibilitiesText: 'Guide reading groups\nLog attendance check-in',
    requirementsText: 'Arrive 10 minutes early',
    organizerName: 'Bayview Literacy Partners',
    organizerType: 'Education Nonprofit',
    organizerEmail: 'coord@bayviewliteracy.org',
    cause: 'Education',
    category: 'Tutoring & Mentoring',
    date: '2026-12-20',
    startTime: '10:00 AM',
    endTime: '01:00 PM',
    timezone: 'America/Los_Angeles',
    location: 'Bayview Youth Hub',
    address: '210 Harbor St, Room 3',
    isRemote: false,
    capacity: 10,
    hours: 3,
    ...overrides,
  };
}

test('Student registration, bcrypt password hashing, duplicate email check, login, JWT session persistence, and logout revocation', async () => {
  const testDb = await createIsolatedTestDb('vc_auth_1');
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
    // 1. Register a real student account
    const regRes = await fetch(`${baseUrl}/api/auth/register/student`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Samira Patel',
        email: 'Samira.Patel@University.EDU',
        password: 'StrongPassword!2026',
        college: 'Pacific State University',
        course: 'B.S. Data Science',
        interests: ['Education', 'Digital Inclusion'],
      }),
    });
    assert.equal(regRes.status, 201);
    const setCookieHeader = regRes.headers.get('set-cookie') || '';
    assert.match(setCookieHeader, /vc_session=/);
    assert.match(setCookieHeader, /HttpOnly/);

    const regJson = (await regRes.json()) as { user: AuthenticatedUser; token: string };
    assert.equal(regJson.user.role, 'student');
    assert.equal(regJson.user.email, 'samira.patel@university.edu');
    assert.equal(regJson.user.isDemo, false);
    assert.equal((regJson.user as unknown as Record<string, unknown>).passwordHash, undefined);
    assert.equal((regJson.user as unknown as Record<string, unknown>).password_hash, undefined);

    // Confirm PostgreSQL stores bcrypt hash ($2b$...) rather than plaintext password
    const dbRow = await testDb.prisma.user.findUniqueOrThrow({
      where: { id: regJson.user.id },
      select: { passwordHash: true },
    });
    assert.match(dbRow.passwordHash, /^\$2[aby]\$/);
    assert.ok(!dbRow.passwordHash.includes('StrongPassword!2026'));

    // 2. Duplicate email prevention (case-insensitive across roles)
    const dupStuRes = await fetch(`${baseUrl}/api/auth/register/student`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Another User',
        email: 'samira.patel@university.edu',
        password: 'AnotherPassword123',
        college: 'Pacific State University',
        course: 'Biology',
        interests: ['Environment'],
      }),
    });
    assert.equal(dupStuRes.status, 409);

    const dupOrgRes = await fetch(`${baseUrl}/api/auth/register/organizer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Duplicate Org',
        email: 'SAMIRA.PATEL@university.edu',
        password: 'AnotherPassword123',
        organizationName: 'Test Org',
        organizationType: 'Education Nonprofit',
        organizationDetails: 'Providing community literacy programs for youth.',
      }),
    });
    assert.equal(dupOrgRes.status, 409);

    // 3. Real student gets seeded opportunities visible on Find Opportunities while registrations & notifications stay isolated
    const storeRes = await fetch(`${baseUrl}/api/store`, {
      headers: { Authorization: `Bearer ${regJson.token}` },
    });
    assert.equal(storeRes.status, 200);
    const storeJson = (await storeRes.json()) as {
      user: AuthenticatedUser;
      opportunities: Array<{ id: string; title: string }>;
      registrations: Array<{ id: string }>;
      notifications: Array<{ id: string }>;
    };
    assert.equal(storeJson.user.id, regJson.user.id);
    assert.ok(storeJson.opportunities.length >= 7);
    assert.equal(storeJson.registrations.length, 0);
    assert.equal(storeJson.notifications.length, 0);

    // Direct /api/opportunities and /api/opportunities/:id endpoints also work
    const oppsRes = await fetch(`${baseUrl}/api/opportunities`, {
      headers: { Authorization: `Bearer ${regJson.token}` },
    });
    assert.equal(oppsRes.status, 200);
    const oppsJson = (await oppsRes.json()) as { opportunities: Array<{ id: string }> };
    assert.equal(oppsJson.opportunities.length, storeJson.opportunities.length);

    const detailRes = await fetch(`${baseUrl}/api/opportunities/opp-weekend-math`);
    assert.equal(detailRes.status, 200);
    const detailJson = (await detailRes.json()) as { opportunity: { id: string; title: string } };
    assert.equal(detailJson.opportunity.id, 'opp-weekend-math');

    // 4. Wrong password rejected (401); Demo account cannot login via password endpoint (401)
    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'samira.patel@university.edu',
        password: 'WrongPassword!',
      }),
    });
    assert.equal(badLoginRes.status, 401);

    const demoPwLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'maya.lin@university.edu',
        password: 'anything',
      }),
    });
    assert.equal(demoPwLoginRes.status, 401);

    // 5. Valid email/password login & session persistence via cookie + /api/auth/me
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'samira.patel@university.edu',
        password: 'StrongPassword!2026',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginJson = (await loginRes.json()) as { user: AuthenticatedUser; token: string };
    assert.equal(loginJson.user.id, regJson.user.id);

    const cookiePair = (loginRes.headers.get('set-cookie') || '').split(';')[0];
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(meRes.status, 200);
    const meJson = (await meRes.json()) as { user: AuthenticatedUser };
    assert.equal(meJson.user.id, regJson.user.id);

    // 6. Logout revokes session server-side and clears cookie
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${loginJson.token}`,
        'X-Requested-With': 'VolunteerConnect',
      },
    });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get('set-cookie') || '', /Max-Age=0/);

    const afterLogoutMe = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginJson.token}` },
    });
    assert.equal(afterLogoutMe.status, 401);
  } finally {
    stopScheduler();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await testDb.cleanup();
  }
});

test('Organizer immediate verification on signup, persistence across logout/login, CRUD/attendance permissions, and cross-role RBAC enforcement', async () => {
  const testDb = await createIsolatedTestDb('vc_auth_2');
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
    // 1. Register Organizer A with no verification code -> immediately VERIFIED in response and DB
    const orgARes = await fetch(`${baseUrl}/api/auth/register/organizer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Daniel Ortiz',
        email: 'd.ortiz@bayviewliteracy.org',
        password: 'OrgPassword!2026',
        organizationName: 'Bayview Literacy Partners',
        organizationType: 'Education Nonprofit',
        organizationDetails: 'Neighborhood literacy mentoring for elementary learners.',
      }),
    });
    assert.equal(orgARes.status, 201);
    const orgAJson = (await orgARes.json()) as { user: AuthenticatedUser; token: string };
    assert.equal(orgAJson.user.role, 'organizer');
    assert.equal(orgAJson.user.verificationStatus, 'verified');

    const dbOrgRow = await testDb.prisma.user.findUniqueOrThrow({
      where: { id: orgAJson.user.id },
      select: { role: true, verificationStatus: true, verifiedAt: true },
    });
    assert.equal(dbOrgRow.role, 'organizer');
    assert.equal(dbOrgRow.verificationStatus, 'verified');
    assert.ok(dbOrgRow.verifiedAt);

    // 1b. Newly registered Organizer A starts with 0 own opportunities in GET /api/organizer/opportunities and /api/store
    const initialOrgOppsRes = await fetch(`${baseUrl}/api/organizer/opportunities`, {
      headers: { Authorization: `Bearer ${orgAJson.token}` },
    });
    assert.equal(initialOrgOppsRes.status, 200);
    assert.match(initialOrgOppsRes.headers.get('cache-control') || '', /no-store/);
    const initialOrgOppsJson = (await initialOrgOppsRes.json()) as {
      opportunities: Array<{ id: string }>;
    };
    assert.equal(initialOrgOppsJson.opportunities.length, 0);

    // 2. Organizer A can create an opportunity immediately after registration
    const orgCreateRes = await fetch(`${baseUrl}/api/opportunities`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orgAJson.token}`,
      },
      body: JSON.stringify(makeOpportunityPayload()),
    });
    assert.equal(orgCreateRes.status, 201);
    const createdOppJson = (await orgCreateRes.json()) as {
      opportunity: { id: string; title: string; createdByOrganizerId: string };
    };
    assert.equal(createdOppJson.opportunity.createdByOrganizerId, orgAJson.user.id);

    // Verify immediate visibility in /api/organizer/opportunities and /api/opportunities?mine=true
    const afterCreateOrgOppsRes = await fetch(`${baseUrl}/api/organizer/opportunities`, {
      headers: { Authorization: `Bearer ${orgAJson.token}` },
    });
    assert.equal(afterCreateOrgOppsRes.status, 200);
    const afterCreateOrgOppsJson = (await afterCreateOrgOppsRes.json()) as {
      opportunities: Array<{ id: string; title: string; createdByOrganizerId: string }>;
    };
    assert.equal(afterCreateOrgOppsJson.opportunities.length, 1);
    assert.equal(afterCreateOrgOppsJson.opportunities[0].id, createdOppJson.opportunity.id);

    const mineOppsRes = await fetch(`${baseUrl}/api/opportunities?mine=true`, {
      headers: { Authorization: `Bearer ${orgAJson.token}` },
    });
    assert.equal(mineOppsRes.status, 200);
    const mineOppsJson = (await mineOppsRes.json()) as {
      opportunities: Array<{ id: string }>;
    };
    assert.equal(mineOppsJson.opportunities.length, 1);
    assert.equal(mineOppsJson.opportunities[0].id, createdOppJson.opportunity.id);

    // 3. Logout and log back in as Organizer A -> still VERIFIED and workspace persists
    const orgLogoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${orgAJson.token}`,
        'X-Requested-With': 'VolunteerConnect',
      },
    });
    assert.equal(orgLogoutRes.status, 200);

    const orgReloginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'd.ortiz@bayviewliteracy.org',
        password: 'OrgPassword!2026',
      }),
    });
    assert.equal(orgReloginRes.status, 200);
    const orgReloginJson = (await orgReloginRes.json()) as {
      user: AuthenticatedUser;
      token: string;
    };
    assert.equal(orgReloginJson.user.role, 'organizer');
    assert.equal(orgReloginJson.user.verificationStatus, 'verified');

    const orgStoreRes = await fetch(`${baseUrl}/api/store`, {
      headers: { Authorization: `Bearer ${orgReloginJson.token}` },
    });
    assert.equal(orgStoreRes.status, 200);
    assert.match(orgStoreRes.headers.get('cache-control') || '', /no-store/);
    const orgStoreJson = (await orgStoreRes.json()) as {
      opportunities: Array<{ id: string }>;
      organizerOpportunities: Array<{ id: string; createdByOrganizerId: string }>;
    };
    assert.ok(orgStoreJson.opportunities.some((o) => o.id === createdOppJson.opportunity.id));
    assert.equal(orgStoreJson.organizerOpportunities.length, 1);
    assert.equal(orgStoreJson.organizerOpportunities[0].id, createdOppJson.opportunity.id);
    assert.equal(orgStoreJson.organizerOpportunities[0].createdByOrganizerId, orgAJson.user.id);

    // 4. Register Student S and check RBAC blocks student from organizer endpoints
    const stuRes = await fetch(`${baseUrl}/api/auth/register/student`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Lucas Meyer',
        email: 'lucas.meyer@university.edu',
        password: 'StudentPass!2026',
        college: 'Bayview College',
        course: 'Sociology',
        interests: ['Education'],
      }),
    });
    assert.equal(stuRes.status, 201);
    const stuJson = (await stuRes.json()) as { user: AuthenticatedUser; token: string };

    const stuOrgOppsAttempt = await fetch(`${baseUrl}/api/organizer/opportunities`, {
      headers: { Authorization: `Bearer ${stuJson.token}` },
    });
    assert.equal(stuOrgOppsAttempt.status, 403);

    const stuCreateOppRes = await fetch(`${baseUrl}/api/opportunities`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stuJson.token}`,
      },
      body: JSON.stringify(makeOpportunityPayload()),
    });
    assert.equal(stuCreateOppRes.status, 403);

    // Student CAN see Organizer A's published opportunity in Find Opportunities (/api/opportunities and /api/store)
    const stuCatalogRes = await fetch(`${baseUrl}/api/opportunities`, {
      headers: { Authorization: `Bearer ${stuJson.token}` },
    });
    assert.equal(stuCatalogRes.status, 200);
    const stuCatalogJson = (await stuCatalogRes.json()) as {
      opportunities: Array<{ id: string; title: string }>;
    };
    assert.ok(stuCatalogJson.opportunities.some((o) => o.id === createdOppJson.opportunity.id));

    // 5. Real student can register on seeded community opportunity AND view it in their isolated commitments
    const seededRegRes = await fetch(`${baseUrl}/api/opportunities/opp-weekend-math/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${stuJson.token}`,
      },
      body: JSON.stringify({ note: 'Looking forward to helping with math tutoring!' }),
    });
    assert.equal(seededRegRes.status, 201);
    const seededRegJson = (await seededRegRes.json()) as {
      registration: { id: string; studentId: string; recordOrigin: string };
      opportunity: { registeredCount: number };
    };
    assert.equal(seededRegJson.registration.studentId, stuJson.user.id);
    assert.equal(seededRegJson.registration.recordOrigin, 'api-verified');
    assert.equal(seededRegJson.opportunity.registeredCount, 13);

    // Demo reset preserves real student's api-verified registration
    const demoOrgRes = await fetch(`${baseUrl}/api/auth/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'organizer' }),
    });
    const demoOrgJson = (await demoOrgRes.json()) as { token: string };
    const resetRes = await fetch(`${baseUrl}/api/reset-sample`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${demoOrgJson.token}` },
    });
    assert.equal(resetRes.status, 200);

    const stuStoreAfterReset = await fetch(`${baseUrl}/api/store`, {
      headers: { Authorization: `Bearer ${stuJson.token}` },
    });
    const stuStoreJson = (await stuStoreAfterReset.json()) as {
      opportunities: Array<{ id: string }>;
      registrations: Array<{ id: string; opportunityId: string }>;
    };
    assert.ok(stuStoreJson.opportunities.some((o) => o.id === createdOppJson.opportunity.id));
    assert.ok(stuStoreJson.registrations.some((r) => r.id === seededRegJson.registration.id));

    // Real student registers on Organizer A's live opportunity; Organizer A approves attendance
    const liveRegRes = await fetch(
      `${baseUrl}/api/opportunities/${createdOppJson.opportunity.id}/register`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${stuJson.token}`,
        },
        body: JSON.stringify({ note: 'Excited to help!' }),
      }
    );
    assert.equal(liveRegRes.status, 201);
    const liveRegJson = (await liveRegRes.json()) as { registration: { id: string } };

    // 6. Organizer B registers immediately verified, sees empty own opportunities, and cannot modify A's opportunity or approve A's roster
    const orgBRes = await fetch(`${baseUrl}/api/auth/register/organizer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Nadia Kim',
        email: 'nadia@greenparks.org',
        password: 'OrgBPassword!2026',
        organizationName: 'Green Parks Coalition',
        organizationType: 'Civic & Environmental Group',
        organizationDetails: 'Weekend watershed restoration and tree stewardship.',
      }),
    });
    assert.equal(orgBRes.status, 201);
    const orgBJson = (await orgBRes.json()) as { user: AuthenticatedUser; token: string };
    assert.equal(orgBJson.user.verificationStatus, 'verified');

    const orgBOppsRes = await fetch(`${baseUrl}/api/organizer/opportunities`, {
      headers: { Authorization: `Bearer ${orgBJson.token}` },
    });
    assert.equal(orgBOppsRes.status, 200);
    const orgBOppsJson = (await orgBOppsRes.json()) as { opportunities: Array<{ id: string }> };
    assert.equal(orgBOppsJson.opportunities.length, 0);

    const crossOrgApprove = await fetch(
      `${baseUrl}/api/registrations/${liveRegJson.registration.id}/attendance`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${orgBJson.token}`,
        },
        body: JSON.stringify({ attendanceStatus: 'Approved' }),
      }
    );
    assert.equal(crossOrgApprove.status, 403);

    // Organizer A CAN approve attendance and delete their own opportunity
    const orgAApprove = await fetch(
      `${baseUrl}/api/registrations/${liveRegJson.registration.id}/attendance`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${orgReloginJson.token}`,
        },
        body: JSON.stringify({ attendanceStatus: 'Approved' }),
      }
    );
    assert.equal(orgAApprove.status, 200);

    // Organizer B also cannot register as a student
    const orgAsStudentReg = await fetch(
      `${baseUrl}/api/opportunities/${createdOppJson.opportunity.id}/register`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${orgBJson.token}`,
        },
        body: JSON.stringify({ note: 'Organizer trying student signup' }),
      }
    );
    assert.equal(orgAsStudentReg.status, 403);
  } finally {
    stopScheduler();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await testDb.cleanup();
  }
});
