#!/usr/bin/env node
// Records the product demo video: patient chat, admin panel, metrics.
// Starts its own API and panel with throwaway credentials, drives Chrome with Playwright,
// and writes scripts/demo-video/out/demo.mp4 (1920x1080).
// Usage: pnpm --filter api build && pnpm --filter web build && node scripts/demo-video/record.mjs

import { spawn, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = join(import.meta.dirname, '..', '..');
const out = join(import.meta.dirname, 'out');
const API = 'http://localhost:3150';
const WEB = 'http://localhost:3151';
const adminToken = randomBytes(24).toString('base64url');
const panelPassword = randomBytes(9).toString('base64url');
const phoneUrl = pathToFileURL(join(import.meta.dirname, 'phone.html')).href;
const cardUrl = (title, subtitle) =>
  `${pathToFileURL(join(import.meta.dirname, 'card.html')).href}?${new URLSearchParams({ title, subtitle })}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- servers ----------

const children = [];
function start(command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'ignore', shell: process.platform === 'win32' });
  children.push(child);
}
async function waitFor(url) {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await sleep(500);
  }
  throw new Error(`${url} did not start`);
}
function stopAll() {
  for (const child of children) {
    if (process.platform === 'win32') {
      try {
        execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {}
    } else child.kill('SIGTERM');
  }
}

async function patientSays(phone, text) {
  const r = await fetch(`${API}/simulator/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ from: phone, text }),
  });
  if (!r.ok) throw new Error(`simulator answered ${r.status}`);
  return r.json();
}

function nextWeekdayAt10() {
  const day = new Date(Date.now() - 5 * 3_600_000);
  do day.setUTCDate(day.getUTCDate() + 1);
  while ([0, 6].includes(day.getUTCDay()));
  return `${day.toISOString().slice(0, 10)} 10:00`;
}

// ---------- on-screen helpers ----------

/** Caption bar and a visible cursor, injected into every page (headless recordings have no cursor). */
const overlay = () => {
  const install = () => {
    if (document.getElementById('demo-caption')) return;
    const style = document.createElement('style');
    style.textContent = `
      #demo-caption { position: fixed; left: 50%; bottom: 28px; translate: -50% 0; z-index: 99999;
        max-width: 80vw; padding: 12px 22px; border-radius: 999px; background: rgb(23 49 46 / 0.92);
        color: #f7f9f8; font: 600 20px/1.3 'Segoe UI', system-ui, sans-serif; text-align: center;
        transition: opacity 250ms; pointer-events: none; }
      #demo-caption:empty { opacity: 0; }
      /* Keep the caption off the reply box on the conversation page; cards speak for themselves. */
      html[data-demo-page='thread'] #demo-caption { bottom: 130px; }
      html[data-demo-page='card'] #demo-caption { display: none; }
      #demo-cursor { position: fixed; left: 0; top: 0; z-index: 100000; width: 22px; height: 22px; pointer-events: none;
        transition: translate 650ms cubic-bezier(.3,.7,.2,1); translate: 640px 420px; }`;
    document.head.append(style);
    if (location.pathname.endsWith('card.html')) document.documentElement.dataset.demoPage = 'card';
    if (location.pathname.startsWith('/conversations/')) document.documentElement.dataset.demoPage = 'thread';
    const caption = document.createElement('div');
    caption.id = 'demo-caption';
    // Panel pages keep the caption across reloads; phone and card scenes set their own.
    caption.textContent = location.protocol === 'file:' ? '' : (sessionStorage.getItem('demo-caption') ?? '');
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    cursor.innerHTML =
      '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 2l7 19 2.5-7.5L20 11z" fill="#17312e" stroke="#fff" stroke-width="1.5"/></svg>';
    const last = sessionStorage.getItem('demo-cursor');
    if (last) cursor.style.translate = last;
    document.body.append(caption, cursor);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
};

async function caption(page, text) {
  await page.evaluate((t) => {
    sessionStorage.setItem('demo-caption', t);
    // Client-side navigations do not rerun the init script, so tag the page here too.
    if (location.pathname.startsWith('/conversations/')) document.documentElement.dataset.demoPage = 'thread';
    else if (!location.pathname.endsWith('card.html')) delete document.documentElement.dataset.demoPage;
    const el = document.getElementById('demo-caption');
    if (el) el.textContent = t;
  }, text);
}

async function pointAndClick(page, locator) {
  const box = await locator.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.evaluate(
    ([x, y]) => {
      const value = `${x}px ${y}px`;
      sessionStorage.setItem('demo-cursor', value);
      document.getElementById('demo-cursor').style.translate = value;
    },
    [x, y],
  );
  await sleep(750);
  await locator.click();
}

async function phoneScene(page, patient) {
  await page.goto(phoneUrl);
  await page.evaluate((p) => window.demo.reset(p), patient);
}

async function exchange(page, phone, text, { replyLabel = 'Asistente' } = {}) {
  await page.evaluate((t) => window.demo.type(t), text);
  await page.evaluate((t) => window.demo.bubble(t, 'me'), text);
  await sleep(350);
  await page.evaluate(() => window.demo.typing());
  const [result] = await Promise.all([patientSays(phone, text), sleep(900)]);
  if (result.reply) await page.evaluate(([t, l]) => window.demo.bubble(t, 'clinic', l), [result.reply, replyLabel]);
  else await page.evaluate(() => document.querySelector('.typing')?.remove());
  await sleep(1600);
  return result;
}

// ---------- the film ----------

// Empty the folder rather than removing it, so a shell or viewer open in it does not block the run.
mkdirSync(out, { recursive: true });
for (const file of readdirSync(out)) rmSync(join(out, file), { recursive: true, force: true });

start('node', ['dist/main.js'], join(root, 'apps/api'), { PORT: '3150', ADMIN_TOKEN: adminToken });
start('pnpm', ['exec', 'next', 'start', '-p', '3151'], join(root, 'apps/web'), {
  API_URL: API,
  ADMIN_TOKEN: adminToken,
  PANEL_PASSWORD: panelPassword,
});

try {
  await Promise.all([waitFor(`${API}/metrics`), waitFor(`${WEB}/login`)]);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    colorScheme: 'light',
    locale: 'es-CO',
    recordVideo: { dir: out, size: { width: 1280, height: 720 } },
  });
  await context.addInitScript(overlay);
  const page = await context.newPage();
  const slot = nextWeekdayAt10();

  // 1. Opening card
  await page.goto(
    cardUrl(
      'Un asistente de WhatsApp con IA para una <em>clínica dental</em>',
      'Responde, agenda citas y avisa cuando hace falta una persona.\nNestJS, Claude API, WhatsApp Cloud API, PostgreSQL y Next.js',
    ),
  );
  await sleep(4200);

  // 2. FAQ and booking
  await phoneScene(page, 'Ana');
  await caption(page, 'Responde las preguntas frecuentes');
  await exchange(page, '573001112233', 'Hola, ¿dónde están ubicados?');
  await caption(page, 'Y agenda citas en turnos de 30 minutos');
  await exchange(page, '573001112233', `Quiero una cita el ${slot}, mi nombre es Ana Gómez`);

  // 3. Same slot, another patient
  await phoneScene(page, 'Luis');
  await caption(page, 'Nunca agenda dos citas a la misma hora: ofrece alternativas');
  await exchange(page, '573159876543', `Necesito una cita el ${slot}, me llamo Luis Pérez`);
  await sleep(800);

  // 4. Handoff
  await phoneScene(page, 'Carlos');
  await caption(page, 'Si no sabe responder, pasa la conversación a una persona');
  const handoff = await exchange(page, '573107778899', '¿Me pueden ayudar con una factura?');
  await sleep(600);

  // 5. Panel: sign in and see who waits
  await page.goto(`${WEB}/login`);
  await caption(page, 'El equipo de la clínica entra a su panel');
  await sleep(700);
  await pointAndClick(page, page.locator('#current-password'));
  await page.locator('#current-password').pressSequentially(panelPassword, { delay: 45 });
  await pointAndClick(page, page.getByRole('button', { name: 'Entrar' }));
  await page.waitForURL(`${WEB}/`);
  await page.locator('.queue-headline').waitFor();
  await caption(page, 'Primero ve quién espera respuesta de una persona');
  await sleep(2600);

  // 6. Reply as staff
  await pointAndClick(page, page.getByRole('link', { name: /310 777 8899/ }));
  await page.locator('#reply').waitFor();
  await caption(page, 'Responde desde el panel y el bot deja de contestar');
  await sleep(1200);
  await pointAndClick(page, page.locator('#reply'));
  const staffReply = 'Hola Carlos, soy Laura. Ya revisé tu factura y te la reenvío al correo.';
  await page.locator('#reply').pressSequentially(staffReply, { delay: 30 });
  await pointAndClick(page, page.getByRole('button', { name: 'Enviar' }));
  await page.locator('.bubble', { hasText: staffReply }).waitFor();
  await sleep(1500);

  // 7. Give it back to the assistant
  await caption(page, 'Cuando termina, se la devuelve al asistente');
  await pointAndClick(page, page.getByRole('button', { name: 'Devolver al asistente' }));
  await page.getByText('La atiende el asistente', { exact: true }).waitFor();
  await sleep(1800);

  // 8. Patient side again
  await phoneScene(page, 'Carlos');
  await caption(page, 'Carlos recibe la respuesta del equipo y el asistente sigue atendiendo');
  await page.evaluate(
    ([reply, staff]) => {
      window.demo.bubble('¿Me pueden ayudar con una factura?', 'me');
      window.demo.bubble(reply, 'clinic', 'Asistente');
      const b = window.demo.bubble(staff, 'clinic staff', 'Laura, de la clínica');
      return b;
    },
    [handoff.reply, staffReply],
  );
  await sleep(1200);
  await exchange(page, '573107778899', 'Gracias. ¿A qué hora abren el sábado?');

  // 9. Metrics
  await page.goto(`${WEB}/`);
  await page.getByText('Resumen', { exact: true }).waitFor();
  await caption(page, 'Y el resumen del día: conversaciones, respuestas del asistente y citas');
  await pointAndClick(page, page.getByText('Respuestas del asistente', { exact: true }));
  await sleep(2800);

  // 10. Closing card (card pages never show the caption bar)
  await page.goto(
    cardUrl(
      'La IA decide, <em>las reglas del negocio</em> mandan',
      'Arquitectura hexagonal, citas atómicas en PostgreSQL y tests sin depender del LLM.\ngithub.com/EmmanuelML78/whatsapp-ai-assistant',
    ),
  );
  await sleep(5000);

  const raw = await page.video().path();
  await context.close();
  await browser.close();

  const silent = join(out, 'demo-silent.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', raw, '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-an', silent]);
  renameSync(raw, join(out, 'raw.webm'));

  // Original synthesized music bed, normalized for web and social video (-16 LUFS, -1.5 dBTP).
  const duration = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', silent]).toString().trim();
  const music = join(out, 'music.wav');
  execFileSync('python', ['-I', join(import.meta.dirname, 'music.py'), duration, music], { stdio: 'inherit' });
  const mp4 = join(out, 'demo.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', music, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', mp4]);
  console.log(`Video: ${mp4}`);
} finally {
  stopAll();
}
