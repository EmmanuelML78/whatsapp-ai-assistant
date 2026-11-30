'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import * as api from '@/lib/api';
import { endSession, startSession } from '@/lib/session';
import { passwordMatches } from '@/lib/session-token';

export interface FormState {
  error?: string;
}

export async function signIn(_state: FormState, formData: FormData): Promise<FormState> {
  if (!process.env.PANEL_PASSWORD || !process.env.ADMIN_TOKEN) {
    return { error: 'El panel no está configurado: faltan PANEL_PASSWORD o ADMIN_TOKEN en el servidor.' };
  }
  if (!passwordMatches(String(formData.get('password') ?? ''), process.env.PANEL_PASSWORD)) {
    return { error: 'La contraseña no es correcta. Revísala e inténtalo de nuevo.' };
  }
  await startSession();
  redirect('/');
}

export async function signOut(): Promise<void> {
  await endSession();
  redirect('/login');
}

export async function sendReply(conversationId: string, _state: FormState, formData: FormData): Promise<FormState> {
  const text = String(formData.get('text') ?? '').trim();
  if (!text) return { error: 'Escribe una respuesta antes de enviarla.' };
  try {
    await api.sendAgentMessage(conversationId, text);
  } catch (error) {
    if (error instanceof api.NotFoundError) return { error: 'Esta conversación ya no existe.' };
    throw error;
  }
  refresh();
  return {};
}

export async function giveBackToAssistant(conversationId: string): Promise<void> {
  await api.returnToBot(conversationId);
  refresh();
}
