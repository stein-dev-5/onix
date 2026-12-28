import { PasswordRecovery } from './cabinet/workflows';
import { useEffect, useState } from 'react';
import Cabinet from './cabinet/Cabinet';
import Home from './Home';
import './palette.css';
export default function App() {
  if (window.location.pathname.startsWith('/app/reset-password')) return <PasswordRecovery confirmMode />;
  if (window.location.pathname.startsWith('/app/forgot-password')) return <PasswordRecovery />;
  if (window.location.pathname.startsWith('/app')) return <Cabinet />;
  return <Site />;
}
function Site() {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const sync = () => setHash(location.hash);
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    const id = hash.slice(1);
    if (!id || id === 'top' || id === 'specialists') {
      window.scrollTo(0, 0);
      return;
    }
    const frame = requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [hash]);
  const pro = hash === '#specialists' || hash.startsWith('#specialists-');
  return <Home key={pro ? 'pro' : 'home'} pro={pro} />;
}
