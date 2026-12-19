import { useEffect, useState } from 'react';
import './WelcomeOverlay.css';

const durationMs = 8000;

export function WelcomeOverlay() {
  const [name, setName] = useState<string | null>(() => {
    try {
      const session = JSON.parse(localStorage.getItem('multiplica_plus_session') || 'null');
      return session?.sessionToken ? (session.name || 'Bem-vindo(a)') : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const onWelcome = (event: Event) => {
      const detail = (event as CustomEvent<{name?: string}>).detail;
      setName(detail?.name || 'Bem-vindo(a)');
    };
    window.addEventListener('multiplica:boas-vindas', onWelcome);
    return () => window.removeEventListener('multiplica:boas-vindas', onWelcome);
  }, []);

  useEffect(() => {
    if (!name) return;
    const timer = window.setTimeout(() => setName(null), durationMs);
    return () => window.clearTimeout(timer);
  }, [name]);

  if (!name) return null;
  const uppercase = name.trim().toLocaleUpperCase('pt-BR');
  const nameClass = uppercase.length > 22 ? 'name xlong' : uppercase.length > 9 ? 'name long' : 'name';
  return <div className="welcome-overlay" role="status" aria-live="polite">
    <div id="sky" aria-hidden="true" />
    <main className="welcome-main"><div className="stage">
      <header><div className="brand"><img src="/logo.png" alt="" /><span>Multiplica <em>Plus</em></span></div>
        <div className="church">IEAD-JOTA · Congregação JK</div>
      </header>
      <div className="art playing" aria-hidden="true">
        <video autoPlay loop muted playsInline preload="auto" onPlaying={(event) => { event.currentTarget.classList.add("running"); }} poster="/abertura953/capa-v3.webp" onError={(event) => { event.currentTarget.classList.remove("running"); }}>
          <source src="/abertura953/coracao-v3.mp4" type="video/mp4" />
        </video>
        <img src="/abertura953/capa-v3.webp" alt="" />
      </div>
      <section className="text">
        <div className="hello">A paz do Senhor,</div>
        <div className={nameClass}>{uppercase}!</div>
        <p className="message">Hoje você pode fazer a diferença <span>na vida de alguém.</span></p>
        <div className="sep" aria-hidden="true">✦</div>
        <p className="note">Que alegria ter você conosco nesta missão.<br />Que Deus abençoe sua vida!</p>
        <div className="sign">Com carinho,<b>Pastor Wagner e secretário-geral Geilson</b></div>
        <div className="track" aria-hidden="true" /><div className="motto">Servir · Cuidar · Multiplicar</div>
      </section>
    </div></main>
  </div>;
}
