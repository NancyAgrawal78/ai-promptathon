import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BellRing,
  Building2,
  CalendarCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import heroTutoringImage from '../assets/images/weekend_education_tutoring_1796794166539.jpg';
import { volunteerApi } from '../services/volunteerApi';
import {
  AuthenticatedUser,
  OrganizerRegistrationPayload,
  RoleMode,
  StudentRegistrationPayload,
} from '../types/volunteer';

interface WelcomePageProps {
  onAuthenticated: (user: AuthenticatedUser, mode?: 'login' | 'register') => void;
}

type AuthPanelTab = 'login' | 'student-signup' | 'organizer-signup';

const INTEREST_OPTIONS = [
  'Education',
  'Environment',
  'Food Security',
  'Digital Inclusion',
  'Civic Arts',
  'Health & Wellness',
];

const ORGANIZATION_TYPES = [
  'University Outreach Partner',
  'Education Nonprofit',
  'Civic & Environmental Group',
  'Community Food Network',
  'Healthcare & Wellness Initiative',
  'Municipal / Library Program',
];

export const WelcomePage: React.FC<WelcomePageProps> = ({ onAuthenticated }) => {
  const [activeTab, setActiveTab] = useState<AuthPanelTab>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<RoleMode | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Student registration state
  const [stuFullName, setStuFullName] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuPassword, setStuPassword] = useState('');
  const [showStuPassword, setShowStuPassword] = useState(false);
  const [stuCollege, setStuCollege] = useState('');
  const [stuCourse, setStuCourse] = useState('');
  const [stuInterests, setStuInterests] = useState<string[]>(['Education']);

  // Organizer registration state
  const [orgFullName, setOrgFullName] = useState('');
  const [orgEmail, setOrgEmail] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [showOrgPassword, setShowOrgPassword] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState(ORGANIZATION_TYPES[0]);
  const [orgDetails, setOrgDetails] = useState('');

  const switchTab = (tab: AuthPanelTab) => {
    setActiveTab(tab);
    setAuthError(null);
  };

  const scrollToAuth = (tab: AuthPanelTab) => {
    switchTab(tab);
    const el = document.getElementById('auth-workspace');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toggleInterest = (interest: string) => {
    setStuInterests((prev) =>
      prev.includes(interest) ? prev.filter((item) => item !== interest) : [...prev, interest]
    );
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(loginEmail.trim())) {
      setAuthError('Enter a valid email address.');
      return;
    }
    if (!loginPassword) {
      setAuthError('Enter your account password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await volunteerApi.login(loginEmail.trim(), loginPassword);
      onAuthenticated(user, 'login');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (stuFullName.trim().length < 2) {
      setAuthError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stuEmail.trim())) {
      setAuthError('Enter a valid email address.');
      return;
    }
    if (stuPassword.length < 8) {
      setAuthError('Password must be at least 8 characters long.');
      return;
    }
    if (stuCollege.trim().length < 2) {
      setAuthError('Please enter your college or university.');
      return;
    }
    if (stuCourse.trim().length < 2) {
      setAuthError('Please enter your course or academic program.');
      return;
    }
    if (stuInterests.length === 0) {
      setAuthError('Select at least one volunteering interest.');
      return;
    }

    const payload: StudentRegistrationPayload = {
      fullName: stuFullName.trim(),
      email: stuEmail.trim(),
      password: stuPassword,
      college: stuCollege.trim(),
      course: stuCourse.trim(),
      interests: stuInterests,
    };

    setIsSubmitting(true);
    try {
      const user = await volunteerApi.registerStudent(payload);
      onAuthenticated(user, 'register');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to create student account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOrganizerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (orgFullName.trim().length < 2) {
      setAuthError('Please enter the organizer contact full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(orgEmail.trim())) {
      setAuthError('Enter a valid organization email address.');
      return;
    }
    if (orgPassword.length < 8) {
      setAuthError('Password must be at least 8 characters long.');
      return;
    }
    if (orgName.trim().length < 2) {
      setAuthError('Please enter your organization name.');
      return;
    }
    if (orgDetails.trim().length < 15) {
      setAuthError('Provide organization details (at least 15 characters).');
      return;
    }

    const payload: OrganizerRegistrationPayload = {
      fullName: orgFullName.trim(),
      email: orgEmail.trim(),
      password: orgPassword,
      organizationName: orgName.trim(),
      organizationType: orgType,
      organizationDetails: orgDetails.trim(),
    };

    setIsSubmitting(true);
    try {
      const user = await volunteerApi.registerOrganizer(payload);
      onAuthenticated(user, 'register');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to register organizer account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDemoAccess = async (role: RoleMode) => {
    setAuthError(null);
    setDemoLoadingRole(role);
    try {
      const user = await volunteerApi.loginDemo(role);
      onAuthenticated(user);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to open Demo Mode.');
    } finally {
      setDemoLoadingRole(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-purple-600 text-white">
              <UserCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Volunteer Connect
            </span>
          </div>

          <nav aria-label="Welcome navigation" className="hidden items-center gap-6 md:flex">
            <a
              href="#platform-overview"
              className="text-xs font-medium text-slate-600 transition-colors hover:text-blue-700 whitespace-nowrap"
            >
              Overview
            </a>
            <button
              type="button"
              onClick={() => scrollToAuth('student-signup')}
              className="text-xs font-medium text-slate-600 transition-colors hover:text-blue-700 whitespace-nowrap"
            >
              For Students
            </button>
            <button
              type="button"
              onClick={() => scrollToAuth('organizer-signup')}
              className="text-xs font-medium text-slate-600 transition-colors hover:text-purple-700 whitespace-nowrap"
            >
              For Organizers
            </button>
          </nav>

          <button
            type="button"
            onClick={() => scrollToAuth('login')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            <span>Sign In</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Split Hero + Authentication Workspace */}
      <main>
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-12 lg:px-8 lg:py-14">
            {/* Left Column: Platform Introduction & Separate Registration Paths */}
            <div className="space-y-8 lg:col-span-6">
              <div>
                <p className="font-mono text-xs font-semibold tracking-wider text-blue-700 uppercase">
                  Campus &amp; Community Civic Engagement
                </p>
                <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl text-balance">
                  Meaningful volunteering, verified attendance, smart reminders.
                </h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                  Volunteer Connect links college students with vetted community partners across
                  weekend education, food security, sustainability, and digital inclusion—with
                  timezone-accurate reminders and organizer-approved participation records.
                </p>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => scrollToAuth('student-signup')}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap"
                  >
                    <GraduationCap className="h-4 w-4" aria-hidden="true" />
                    <span>Student Sign Up</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToAuth('organizer-signup')}
                    className="inline-flex items-center gap-2 rounded-lg border border-purple-200 bg-purple-50 px-5 py-2.5 text-sm font-semibold text-purple-800 transition-colors hover:bg-purple-100 whitespace-nowrap"
                  >
                    <Building2 className="h-4 w-4" aria-hidden="true" />
                    <span>Organizer Sign Up</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToAuth('login')}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <span>Log In</span>
                  </button>
                </div>
              </div>

              {/* Hero Image Card */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                <div className="aspect-[16/9] w-full overflow-hidden">
                  <img
                    src={heroTutoringImage}
                    alt="University students tutoring elementary learners during a weekend community education session"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3 text-xs text-slate-600">
                  <span className="font-medium text-slate-900">
                    Weekend Education &amp; Community Programs
                  </span>
                  <span>24h, event-day &amp; 1h automated reminders</span>
                </div>
              </div>

              {/* Clearly Labelled Demo Mode Access */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-bold tracking-wide text-indigo-800 uppercase">
                      Demo Mode · Sample Preview Only
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Want to inspect the platform with sample activities before creating an account?
                      Demo data is kept strictly separate from real registered accounts.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={demoLoadingRole !== null}
                      onClick={() => handleDemoAccess('student')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-50 disabled:opacity-60 whitespace-nowrap"
                    >
                      {demoLoadingRole === 'student' && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Demo Student</span>
                    </button>
                    <button
                      type="button"
                      disabled={demoLoadingRole !== null}
                      onClick={() => handleDemoAccess('organizer')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-purple-700 transition-colors hover:bg-purple-50 disabled:opacity-60 whitespace-nowrap"
                    >
                      {demoLoadingRole === 'organizer' && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Demo Organizer</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Interactive Login & Registration Card */}
            <div
              id="auth-workspace"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 lg:col-span-6"
            >
              {/* Tabs */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'login'}
                  onClick={() => switchTab('login')}
                  className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'login'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Log In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'student-signup'}
                  onClick={() => switchTab('student-signup')}
                  className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'student-signup'
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Student Sign Up
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'organizer-signup'}
                  onClick={() => switchTab('organizer-signup')}
                  className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'organizer-signup'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Organizer Sign Up
                </button>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{authError}</span>
                </div>
              )}

              {/* Tab 1: Email / Password Login */}
              {activeTab === 'login' && (
                <form onSubmit={handleLoginSubmit} noValidate className="mt-5 space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Sign in to your account
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Access your personalized Student commitments or Organizer workspace.
                    </p>
                  </div>

                  <div>
                    <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700">
                      Email Address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@university.edu"
                      className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                      Password
                    </label>
                    <div className="relative mt-1">
                      <input
                        id="login-password"
                        type={showLoginPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-10 pl-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                  >
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{isSubmitting ? 'Signing in...' : 'Sign In'}</span>
                  </button>

                  <div className="border-t border-slate-100 pt-4 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
                    <span>New to Volunteer Connect?</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => switchTab('student-signup')}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        Register as Student
                      </button>
                      <button
                        type="button"
                        onClick={() => switchTab('organizer-signup')}
                        className="font-semibold text-purple-700 hover:underline"
                      >
                        Register as Organizer
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {/* Tab 2: Student Registration */}
              {activeTab === 'student-signup' && (
                <form onSubmit={handleStudentSubmit} noValidate className="mt-5 space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Create Student Account
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Discover weekend education and community activities, track hours, and receive automated reminders.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="stu-name" className="block text-xs font-semibold text-slate-700">
                        Full Name *
                      </label>
                      <input
                        id="stu-name"
                        type="text"
                        autoComplete="name"
                        value={stuFullName}
                        onChange={(e) => setStuFullName(e.target.value)}
                        placeholder="Alex Chen"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="stu-email" className="block text-xs font-semibold text-slate-700">
                        University / Personal Email *
                      </label>
                      <input
                        id="stu-email"
                        type="email"
                        autoComplete="email"
                        value={stuEmail}
                        onChange={(e) => setStuEmail(e.target.value)}
                        placeholder="alex.chen@university.edu"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="stu-college" className="block text-xs font-semibold text-slate-700">
                        College / University *
                      </label>
                      <input
                        id="stu-college"
                        type="text"
                        value={stuCollege}
                        onChange={(e) => setStuCollege(e.target.value)}
                        placeholder="Pacific State University"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="stu-course" className="block text-xs font-semibold text-slate-700">
                        Course / Major *
                      </label>
                      <input
                        id="stu-course"
                        type="text"
                        value={stuCourse}
                        onChange={(e) => setStuCourse(e.target.value)}
                        placeholder="B.S. Computer Science"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="stu-password" className="block text-xs font-semibold text-slate-700">
                      Password * <span className="font-normal text-slate-400">(minimum 8 characters)</span>
                    </label>
                    <div className="relative mt-1">
                      <input
                        id="stu-password"
                        type={showStuPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={stuPassword}
                        onChange={(e) => setStuPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-10 pl-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowStuPassword((prev) => !prev)}
                        aria-label={showStuPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showStuPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-slate-700">
                      Volunteering Interests *
                    </span>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      {INTEREST_OPTIONS.map((interest) => {
                        const checked = stuInterests.includes(interest);
                        return (
                          <button
                            key={interest}
                            type="button"
                            onClick={() => toggleInterest(interest)}
                            aria-pressed={checked}
                            className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                              checked
                                ? 'border-blue-600 bg-blue-50 text-blue-800'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            <span className="truncate">{interest}</span>
                            {checked && (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                  >
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>{isSubmitting ? 'Creating Student Account...' : 'Create Student Account'}</span>
                  </button>
                </form>
              )}

              {/* Tab 3: Organizer Registration */}
              {activeTab === 'organizer-signup' && (
                <form onSubmit={handleOrganizerSubmit} noValidate className="mt-5 space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Register Partner Organization
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Create volunteering opportunities, manage participant signups, and verify student attendance immediately.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="org-fullname" className="block text-xs font-semibold text-slate-700">
                        Coordinator Full Name *
                      </label>
                      <input
                        id="org-fullname"
                        type="text"
                        autoComplete="name"
                        value={orgFullName}
                        onChange={(e) => setOrgFullName(e.target.value)}
                        placeholder="Jordan Patel"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-purple-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="org-email" className="block text-xs font-semibold text-slate-700">
                        Organization Email *
                      </label>
                      <input
                        id="org-email"
                        type="email"
                        autoComplete="email"
                        value={orgEmail}
                        onChange={(e) => setOrgEmail(e.target.value)}
                        placeholder="coordinator@nonprofit.org"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-purple-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <label htmlFor="org-name" className="block text-xs font-semibold text-slate-700">
                        Organization Name *
                      </label>
                      <input
                        id="org-name"
                        type="text"
                        value={orgName}
                        onChange={(e) => setOrgName(e.target.value)}
                        placeholder="Bayview Literacy Partners"
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-purple-600 focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="org-type" className="block text-xs font-semibold text-slate-700">
                        Organization Type *
                      </label>
                      <select
                        id="org-type"
                        value={orgType}
                        onChange={(e) => setOrgType(e.target.value)}
                        className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 focus:border-purple-600 focus:outline-none"
                      >
                        {ORGANIZATION_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="org-details" className="block text-xs font-semibold text-slate-700">
                      Organization Details &amp; Mission *
                    </label>
                    <textarea
                      id="org-details"
                      rows={2}
                      value={orgDetails}
                      onChange={(e) => setOrgDetails(e.target.value)}
                      placeholder="Describe your mission, neighborhood programs, and student volunteer supervision plan..."
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-900 focus:border-purple-600 focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="org-password" className="block text-xs font-semibold text-slate-700">
                      Password * <span className="font-normal text-slate-400">(8+ chars)</span>
                    </label>
                    <div className="relative mt-1">
                      <input
                        id="org-password"
                        type={showOrgPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={orgPassword}
                        onChange={(e) => setOrgPassword(e.target.value)}
                        placeholder="Create password"
                        className="h-10 w-full rounded-lg border border-slate-200 bg-slate-50 pr-10 pl-3 text-sm text-slate-900 focus:border-purple-600 focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowOrgPassword((prev) => !prev)}
                        aria-label={showOrgPassword ? 'Hide password' : 'Show password'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                      >
                        {showOrgPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-purple-700 disabled:opacity-60"
                  >
                    {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                    <span>
                      {isSubmitting ? 'Creating Organizer Account...' : 'Register Organizer Account'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* Platform Capabilities Overview */}
        <section id="platform-overview" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <CalendarCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold text-slate-900">
                For Student Volunteers
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Filter opportunities by cause, date, location, and weekend education sessions.
                Track your personal commitments and verified hours in one isolated account.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold text-slate-900">
                Organizer Management Workspace
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Community partners can immediately publish opportunities, manage participant
                signups, and record student volunteer attendance hours.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                <BellRing className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-4 font-display text-base font-bold text-slate-900">
                Smart Reminders &amp; Security
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Automatic 24h, event-day, and 1h reminders adapt to event timezones, backed by
                salted password hashing and server-enforced role permissions.
              </p>
            </div>
          </div>

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-6 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Server-verified sessions &amp; isolated account history
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              Role-based access control for Students &amp; Organizers
            </span>
          </footer>
        </section>
      </main>
    </div>
  );
};
