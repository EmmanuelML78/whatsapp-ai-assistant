import Link from 'next/link';
import { signOut } from './actions';

export function Masthead() {
  return (
    <header className="masthead">
      <p className="clinic">
        <Link href="/">Clínica Dental Sonrisa</Link>
      </p>
      <form action={signOut}>
        <button type="submit" className="quiet">
          Cerrar sesión
        </button>
      </form>
    </header>
  );
}
