import 'server-only';
import { requireSession } from './session';
import type { Conversation, Metrics } from './types';

/** Raised for a conversation the API does not know, so pages can show their not-found state. */
export class NotFoundError extends Error {}

const baseUrl = () => process.env.API_URL ?? 'http://localhost:3000';

/** Every call checks the panel session first; the admin token never leaves the server. */
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  await requireSession();
  const response = await fetch(`${baseUrl()}${path}`, {
    ...init,
    cache: 'no-store',
    headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json', ...init.headers },
  });
  if (response.status === 404) throw new NotFoundError(path);
  if (!response.ok) throw new Error(`API ${init.method ?? 'GET'} ${path} failed with status ${response.status}`);
  return response.json() as Promise<T>;
}

export const getConversations = () => call<Conversation[]>('/conversations');
export const getConversation = (id: string) => call<Conversation>(`/conversations/${encodeURIComponent(id)}`);
export const getMetrics = () => call<Metrics>('/metrics');

export const sendAgentMessage = (id: string, text: string) =>
  call<Conversation>(`/conversations/${encodeURIComponent(id)}/agent-messages`, { method: 'POST', body: JSON.stringify({ text }) });

export const returnToBot = (id: string) =>
  call<Conversation>(`/conversations/${encodeURIComponent(id)}/return-to-bot`, { method: 'POST' });
