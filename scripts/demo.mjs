#!/usr/bin/env node
// Walks through the product against a running API: three patients write on "WhatsApp"
// (through the simulator), one books, one is handed to a person, and staff answers.
// Usage: API_URL=http://localhost:3000 ADMIN_TOKEN=<token> node scripts/demo.mjs

const api = process.env.API_URL ?? 'http://localhost:3000';
const token = process.env.ADMIN_TOKEN;
if (!token) {
  console.error('Set ADMIN_TOKEN to the same value the API runs with.');
  process.exit(1);
}

async function call(method, path, body, admin = false) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(admin ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`${method} ${path} answered ${response.status}: ${await response.text()}`);
  return response.json();
}

/** Next weekday at 10:00 in Bogotá (UTC-5), as the "YYYY-MM-DD HH:MM" the offline assistant understands. */
function nextWeekdayAt10() {
  const day = new Date(Date.now() - 5 * 3_600_000);
  do day.setUTCDate(day.getUTCDate() + 1);
  while ([0, 6].includes(day.getUTCDay()));
  return `${day.toISOString().slice(0, 10)} 10:00`;
}

async function patient(phone, text) {
  const result = await call('POST', '/simulator/messages', { from: phone, text });
  console.log(`\n  Paciente ${phone}: ${text}`);
  console.log(`  ${result.reply ? `Asistente: ${result.reply}` : '(sin respuesta: la atiende una persona)'}`);
  return result;
}

console.log('1. Preguntas frecuentes');
await patient('573001112233', 'Hola, ¿dónde están ubicados?');
await patient('573001112233', '¿Cuánto cuesta la valoración?');

console.log('\n2. Agendar una cita');
await patient('573159876543', `Quiero una cita el ${nextWeekdayAt10()}, mi nombre es Ana Gómez`);
console.log('\n   Otro paciente pide el mismo horario:');
await patient('573224445566', `Necesito cita el ${nextWeekdayAt10()}, me llamo Luis Pérez`);

console.log('\n3. Pasar a una persona');
const handoff = await patient('573107778899', 'Necesito hablar con una persona por favor');
await patient('573107778899', '¿Me pueden ayudar con una factura?');

console.log('\n4. El equipo responde desde el panel y devuelve la conversación al asistente');
await call('POST', `/conversations/${handoff.conversationId}/agent-messages`, { text: 'Hola, soy Laura. Ya reviso tu factura.' }, true);
console.log('  Equipo: Hola, soy Laura. Ya reviso tu factura.');
await call('POST', `/conversations/${handoff.conversationId}/return-to-bot`, undefined, true);
await patient('573107778899', 'Gracias, ¿a qué hora abren el sábado?');

const metrics = await call('GET', '/metrics', undefined, true);
console.log('\n5. Métricas');
console.log(`  Conversaciones: ${metrics.conversations.total}, esperando a una persona: ${metrics.conversations.waitingForHuman}`);
console.log(`  Respuestas del asistente: ${Math.round((metrics.automationRate ?? 0) * 100)}%`);
console.log(`  Citas agendadas: ${metrics.appointments.total}`);
console.log(`\nAbre el panel (pnpm dev:web) para ver estas conversaciones.`);
