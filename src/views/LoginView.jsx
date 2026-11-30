import { useState } from 'react';
import { BarChart2, Loader2 } from 'lucide-react';
import { api } from '../lib/api';

const LoginView = ({ onAuth }) => {
  const [password, setPassword] = useState('');
  const [error,    setError]    = useState('');
  const [show,     setShow]     = useState(false);
  const [busy,     setBusy]     = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    try {
      const { role } = await api.login(password);
      onAuth(role);
    } catch (err) {
      setError(err.status === 401 ? 'Contraseña incorrecta. Intenta de nuevo.' : err.message);
      setPassword('');
      setTimeout(() => setError(''), 2500);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'linear-gradient(135deg, #0a0e33 0%, #0d1347 60%, #0a1a40 100%)',
      fontFamily: "'Outfit', sans-serif",
    }}>
      <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', top: '-10%', right: '-5%', width: 500, height: 500, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,188,255,0.08) 0%, transparent 70%)' }} />
        <div style={{ position: 'absolute', bottom: '-10%', left: '-5%', width: 400, height: 400, borderRadius: '50%', background: 'radial-gradient(circle, rgba(0,188,255,0.05) 0%, transparent 70%)' }} />
      </div>

      <div style={{
        background: 'rgba(255,255,255,0.03)', backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.08)', borderRadius: 20, padding: '48px 40px',
        width: '100%', maxWidth: 400, boxShadow: '0 32px 80px rgba(0,0,0,0.4)', position: 'relative',
      }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16, background: 'linear-gradient(135deg, #00bcff 0%, #0085cc 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
            boxShadow: '0 8px 24px rgba(0,188,255,0.35)',
          }}>
            <BarChart2 size={28} color="#fff" />
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.15em', color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase', marginBottom: 8 }}>Sovos</div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#fff', margin: 0, letterSpacing: '-0.02em' }}>Professional Services</h1>
          <p style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', margin: '6px 0 0' }}>PS Analytics Dashboard</p>
        </div>

        <form onSubmit={submit}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.5)', marginBottom: 8, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Contraseña</label>
            <div style={{ position: 'relative' }}>
              <input
                type={show ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Ingresa tu contraseña"
                autoFocus
                style={{
                  width: '100%', boxSizing: 'border-box', padding: '12px 44px 12px 16px',
                  background: error ? 'rgba(248,113,113,0.08)' : 'rgba(255,255,255,0.06)',
                  border: `1px solid ${error ? 'rgba(248,113,113,0.5)' : 'rgba(255,255,255,0.1)'}`,
                  borderRadius: 10, fontSize: 15, color: '#fff', outline: 'none', transition: 'all 0.2s',
                  fontFamily: "'Outfit', sans-serif",
                }} />
              <button type="button" onClick={() => setShow(!show)} style={{
                position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.3)', padding: 0, lineHeight: 1,
              }}>{show ? '🙈' : '👁️'}</button>
            </div>
            {error && <p style={{ fontSize: 12, color: '#F87171', marginTop: 8, marginBottom: 0 }}>{error}</p>}
          </div>
          <button type="submit" disabled={busy}
            style={{
              width: '100%', padding: '13px 0', background: 'linear-gradient(135deg, #00bcff 0%, #0085cc 100%)',
              border: 'none', borderRadius: 10, fontSize: 15, fontWeight: 700, color: '#fff',
              cursor: busy ? 'wait' : 'pointer', letterSpacing: '0.02em', boxShadow: '0 4px 16px rgba(0,188,255,0.35)',
              transition: 'opacity 0.15s, transform 0.15s', fontFamily: "'Outfit', sans-serif",
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            }}
            onMouseEnter={e => { e.currentTarget.style.opacity = '0.9'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
            onMouseLeave={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.transform = 'translateY(0)'; }}>
            {busy && <Loader2 size={16} className="animate-spin" />}
            Ingresar
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 11, color: 'rgba(255,255,255,0.2)', marginTop: 28, marginBottom: 0 }}>Uso interno — Professional Services LATAM</p>
      </div>
    </div>
  );
};

export default LoginView;
