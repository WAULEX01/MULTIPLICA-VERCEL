import { useEffect, useState } from 'react';
import './WelcomeOverlay.css';

const durationMs = 8000;
const completionDisplayMs = 400;
const progressDurationMs = durationMs - completionDisplayMs;

export function WelcomeOverlay() {
  const [name, setName] = useState<string | null>(() => {
    try {
      const session = JSON.parse(localStorage.getItem('multiplica_plus_session') || 'null');
      return session?.sessionToken ? (session.name || 'Bem-vindo(a)') : null;
    } catch {
      return null;
    }
  });
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const onWelcome = (event: Event) => {
      const detail = (event as CustomEvent<{ name?: string }>).detail;
      setName(detail?.name || 'Bem-vindo(a)');
    };
    window.addEventListener('multiplica:boas-vindas', onWelcome);
    return () => window.removeEventListener('multiplica:boas-vindas', onWelcome);
  }, []);

  useEffect(() => {
    if (!name) return;
    const start = Date.now();
    let completionTimer: number | undefined;
    let finished = false;
    setProgress(0);
    const finish = () => {
      if (finished) return;
      finished = true;
      window.clearInterval(interval);
      setProgress(100);
      completionTimer = window.setTimeout(() => setName(null), completionDisplayMs);
    };
    const update = () => {
      const elapsed = Math.max(0, Date.now() - start);
      if (elapsed >= progressDurationMs) finish();
      else setProgress(Math.min(99, Math.floor(elapsed / progressDurationMs * 100)));
    };
    const timer = window.setTimeout(finish, progressDurationMs);
    const interval = window.setInterval(update, 100);
    const resume = () => {
      if (document.visibilityState === 'visible') update();
    };
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
      if (completionTimer !== undefined) window.clearTimeout(completionTimer);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [name]);

  if (!name) return null;
  const uppercase = name.trim().toLocaleUpperCase('pt-BR');
  const nameClass = uppercase.length > 22 ? 'name xlong' : uppercase.length > 9 ? 'name long' : 'name';
  return <div className="welcome-overlay" role="status" aria-live="polite">
    <div className="backdrop" aria-hidden="true" />
    <main className="welcome-main"><div className="stage">
      <header><div className="brand"><img src="/logo.png" alt="" /><span>Multiplica <em>Plus</em></span></div>
        <div className="church">IEAD-JOTA · CONGREGAÇÃO JK</div>
      </header>
      <div className="art" aria-hidden="true"><svg viewBox="0 0 160 160" fill="none">
        <defs><linearGradient id="welcome-heart" x1="35" y1="22" x2="117" y2="135" gradientUnits="userSpaceOnUse"><stop stopColor="#f0c3ff" /><stop offset=".48" stopColor="#bd7fe3" /><stop offset="1" stopColor="#f1bde1" /></linearGradient></defs>
        <path d="M80 127C75 122 33 94 33 66c0-14 10-24 23-24 10 0 18 5 24 13 6-8 14-13 24-13 13 0 23 10 23 24 0 28-42 56-47 61Z" stroke="url(#welcome-heart)" strokeWidth="5" strokeLinejoin="round" fill="#b878dc22" />
        <path d="M62 76h36M80 59v35" stroke="#ffe2ba" strokeWidth="4" strokeLinecap="round" />
        <path d="M19 103c9 10 19 17 30 20M141 103c-9 10-19 17-30 20" stroke="#fff0db" strokeOpacity=".38" strokeWidth="2" strokeLinecap="round" />
      </svg></div>
      <section className="content">
        <div className="hello">A paz do Senhor,</div>
        <div className={nameClass}>{uppercase}!</div>
        <p className="message">Hoje você pode fazer a diferença <span>na vida de alguém.</span></p>
        <div className="divider" aria-hidden="true">✦</div>
        <p className="note">Que alegria ter você conosco nesta missão.<br />Que Deus abençoe sua vida!</p>
        <div className="signature">Com carinho,<strong>Pastor Wagner e secretário-geral Geilson</strong></div>
        <div className="progress-wrap">
          <div className="progress-head"><span>Preparando seu acesso</span><strong>{progress}%</strong></div>
          <div className="track" role="progressbar" aria-label="Tempo da abertura" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><div className="bar" /></div>
        </div>
        <p className="welcome-wait">AGUARDE UM INSTANTE</p>
        <div className="motto">SERVIR · CUIDAR · MULTIPLICAR</div>
      </section>
    </div></main>
  </div>;
}
