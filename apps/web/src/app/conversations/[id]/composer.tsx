'use client';

import { useActionState, useEffect, useRef } from 'react';
import { sendReply, type FormState } from '../../actions';

export function Composer({ conversationId, takesOver }: { conversationId: string; takesOver: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(sendReply.bind(null, conversationId), {});
  const form = useRef<HTMLFormElement>(null);

  // Clear the box once a reply went through.
  useEffect(() => {
    if (!pending && !state.error) form.current?.reset();
  }, [pending, state]);

  return (
    <form ref={form} className="composer" action={action}>
      <label htmlFor="reply" className="visually-hidden">
        Tu respuesta
      </label>
      <div className="controls">
        <textarea
          id="reply"
          name="text"
          required
          maxLength={4096}
          placeholder="Escribe tu respuesta al paciente"
          aria-describedby="reply-hint"
        />
        <button type="submit" disabled={pending}>
          {pending ? 'Enviando…' : 'Enviar'}
        </button>
      </div>
      <p id="reply-hint" className="hint">
        {takesOver
          ? 'Al enviar, el asistente deja de responder en esta conversación hasta que se la devuelvas.'
          : 'El paciente recibe tu respuesta por WhatsApp.'}
      </p>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
