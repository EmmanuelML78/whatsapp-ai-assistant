'use client';

import { useActionState } from 'react';
import { signIn, type FormState } from '../actions';

export function SignInForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});

  return (
    <form action={action}>
      <h1>Recepción de la clínica</h1>
      <p>Entra para ver las conversaciones de WhatsApp y responder a quien espera a una persona.</p>
      {/* Lets password managers store the shared panel login under a stable name. */}
      <input type="text" name="username" autoComplete="username" defaultValue="recepcion" hidden readOnly />
      <label htmlFor="current-password">Contraseña del panel</label>
      <input
        id="current-password"
        name="password"
        type="password"
        autoComplete="current-password"
        enterKeyHint="go"
        required
        aria-describedby={state.error ? 'sign-in-error' : undefined}
      />
      {state.error && (
        <p id="sign-in-error" className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending}>
        {pending ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}
