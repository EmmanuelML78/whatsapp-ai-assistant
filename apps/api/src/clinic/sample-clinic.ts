import type { ClinicProfile } from './clinic-profile.js';

const formatSlot = (date: Date) =>
  new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);

/** Ends a sentence with one period: es-CO times already end in "a. m." or "p. m.". */
const endSentence = (text: string) => (text.endsWith('.') ? text : `${text}.`);

/** Fictional demo clinic. Customer-facing copy is Spanish because the sample business serves Colombian patients. */
export const sampleClinic: ClinicProfile = {
  name: 'Clínica Dental Sonrisa',
  address: 'Calle 10 # 43-20, Medellín',
  timeZone: 'America/Bogota',
  locale: 'es-CO',
  services: ['Limpieza dental', 'Valoración general', 'Blanqueamiento', 'Ortodoncia'],
  faq: [
    {
      question: '¿Cuál es el horario?',
      answer: 'Atendemos de lunes a viernes de 8:00 a. m. a 6:00 p. m. en jornada continua, y los sábados de 8:00 a. m. a 12:00 m.',
      keywords: ['horario', 'hora', 'abren', 'cierran', 'atienden'],
    },
    {
      question: '¿Dónde están ubicados?',
      answer: 'Estamos en la Calle 10 # 43-20, Medellín.',
      keywords: ['dirección', 'direccion', 'ubicados', 'ubicación', 'ubicacion', 'dónde', 'donde'],
    },
    {
      question: '¿Cuánto cuesta la valoración?',
      answer: 'La valoración general cuesta $80.000 COP e incluye diagnóstico y plan de tratamiento.',
      keywords: ['precio', 'cuesta', 'valor', 'costo', 'valoración', 'valoracion'],
    },
  ],
  schedule: {
    utcOffsetMinutes: -300,
    slotMinutes: 30,
    weeklyHours: {
      1: { open: '08:00', close: '18:00' },
      2: { open: '08:00', close: '18:00' },
      3: { open: '08:00', close: '18:00' },
      4: { open: '08:00', close: '18:00' },
      5: { open: '08:00', close: '18:00' },
      6: { open: '08:00', close: '12:00' },
    },
  },
  messages: {
    greeting: '¡Hola! Soy el asistente de Clínica Dental Sonrisa. Puedo responder tus preguntas o agendar una cita.',
    handoff: 'Te comunico con una persona de nuestro equipo. Te responderá en breve.',
    appointmentConfirmed: (name, start) => endSentence(`Listo, ${name}. Tu cita quedó agendada para el ${formatSlot(start)}`),
    appointmentUnavailable: (alternatives) =>
      alternatives.length
        ? `${endSentence(`Ese horario no está disponible. Te puedo ofrecer: ${alternatives.map(formatSlot).join('; ')}`)} ¿Cuál prefieres?`
        : 'Ese horario no está disponible y no encontré cupos cercanos. Te comunico con nuestro equipo.',
    missingCustomerName: 'Para agendar tu cita necesito tu nombre completo.',
  },
};
