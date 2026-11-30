import type { Metadata } from 'next';
import { Atkinson_Hyperlegible_Next } from 'next/font/google';
import './globals.css';

// Chosen for legibility at a busy front desk: distinct letterforms, generous counters.
const atkinson = Atkinson_Hyperlegible_Next({ subsets: ['latin'], variable: '--font-atkinson' });

export const metadata: Metadata = {
  title: 'Recepción | Clínica Dental Sonrisa',
  description: 'Conversaciones de WhatsApp de la clínica y lo que necesita respuesta de una persona.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es-CO" className={atkinson.variable}>
      <body>{children}</body>
    </html>
  );
}
