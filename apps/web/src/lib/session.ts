import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createSessionValue, isValidSessionValue, SESSION_HOURS } from './session-token';

const COOKIE = 'panel_session';

/** Sessions are signed with the admin token, so rotating it signs everyone out. */
const secret = () => process.env.ADMIN_TOKEN || undefined;

export async function isSignedIn(): Promise<boolean> {
  return isValidSessionValue((await cookies()).get(COOKIE)?.value, secret());
}

/** Data access layer gate: every read and action of the panel calls this first. */
export async function requireSession(): Promise<void> {
  if (!(await isSignedIn())) redirect('/login');
}

export async function startSession(): Promise<void> {
  const key = secret();
  if (!key) throw new Error('ADMIN_TOKEN is not configured');
  (await cookies()).set(COOKIE, createSessionValue(key), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
