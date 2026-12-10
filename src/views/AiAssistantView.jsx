import { useState, useEffect, useRef } from 'react';
import { Sparkles, RefreshCw, User, Send } from 'lucide-react';
import { api } from '../lib/api';

const SUGGESTIONS = [
  { context: 'utilization', q: '¿Quiénes están bajo 85% de attainment el último mes?' },
  { context: 'utilization', q: '¿Quién tiene timecards incompletas este trimestre?' },
  { context: 'utilization', q: '¿Cuál es la utilización por región?' },
  { context: 'utilization', q: 'Show me utilization trend by month' },
  { context: 'projects',    q: '¿Qué proyectos están en rojo y activos?' },
  { context: 'projects',    q: 'Which projects are overdue or at risk?' },
  { context: 'projects',    q: '¿Cuántos proyectos están próximos a vencer?' },
  { context: 'projects',    q: 'Who has the most active projects?' },
];

const CONTEXTS = [['all', 'Todo'], ['utilization', 'Utilization'], ['projects', 'Projects']];

const AiAssistantView = () => {
  const [messages, setMessages] = useState([]);
  const [input,    setInput]    = useState('');
  const [loading,  setLoading]  = useState(false);
  const [context,  setContext]  = useState('all');
  const bottomRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  const send = async (preset) => {
    const question = preset || input.trim();
    if (!question || loading) return;
    setInput('');
    const history = [...messages, { role: 'user', content: question }];
    setMessages(history);
    setLoading(true);
    try {
      const { answer } = await api.askAssistant(history, context);
      setMessages(prev => [...prev, { role: 'assistant', content: answer }]);
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: `❌ Error: ${err.message}` }]);
    } finally {
      setLoading(false);
    }
  };

  const canSend = input.trim() && !loading;
  const assistantAvatar = (
    <div style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #A78BFA, #00bcff)' }}>
      <Sparkles size={14} color="#fff" />
    </div>
  );

  return (
    <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 130px)', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Contexto:</span>
        <div style={{ display: 'flex', background: '#F5F4F0', borderRadius: 8, padding: 3, gap: 2 }}>
          {CONTEXTS.map(([v, lbl]) => (
            <button key={v} onClick={() => setContext(v)} style={{
              padding: '5px 12px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 600,
              background: context === v ? 'white' : 'transparent',
              color: context === v ? 'var(--text-1)' : 'var(--text-3)',
              boxShadow: context === v ? '0 1px 4px rgba(0,0,0,0.10)' : 'none',
            }}>{lbl}</button>
          ))}
        </div>
        {messages.length > 0 && (
          <button onClick={() => setMessages([])} style={{
            marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 6,
            border: '1px solid var(--border)', background: 'white', cursor: 'pointer', fontSize: 11, fontWeight: 600, color: 'var(--text-3)',
          }}>
            <RefreshCw size={11} /> Nueva conversación
          </button>
        )}
      </div>

      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16, paddingRight: 4 }}>
        {messages.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24, padding: '40px 20px' }}>
            <div style={{ width: 56, height: 56, borderRadius: 16, background: 'linear-gradient(135deg, #A78BFA22, #00bcff22)', border: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Sparkles size={24} style={{ color: 'var(--accent)' }} />
            </div>
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-1)', margin: '0 0 6px' }}>¿En qué te puedo ayudar?</p>
              <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>Pregunta sobre utilización o proyectos de LATAM</p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%', maxWidth: 640 }}>
              {SUGGESTIONS.filter(s => context === 'all' || s.context === context).slice(0, 6).map((s, i) => (
                <button key={i} onClick={() => send(s.q)}
                  style={{
                    padding: '12px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-card)',
                    cursor: 'pointer', textAlign: 'left', fontSize: 12, fontWeight: 500, color: 'var(--text-2)',
                    transition: 'border-color 0.15s, box-shadow 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.boxShadow = '0 0 0 2px var(--accent-dim)'; }}
                  onMouseLeave={e => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.boxShadow = 'none'; }}>
                  {s.q}
                </button>
              ))}
            </div>
          </div>
        ) : messages.map((m, i) => {
          const isUser = m.role === 'user';
          return (
            <div key={i} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flexDirection: isUser ? 'row-reverse' : 'row' }}>
              {isUser ? (
                <div style={{ width: 30, height: 30, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--accent)' }}>
                  <User size={14} color="#000" />
                </div>
              ) : assistantAvatar}
              <div style={{
                maxWidth: '75%', padding: '12px 16px',
                borderRadius: isUser ? '14px 4px 14px 14px' : '4px 14px 14px 14px',
                background: isUser ? 'var(--accent)' : 'var(--bg-card)',
                border: isUser ? 'none' : '1px solid var(--border)',
                color: isUser ? '#000' : 'var(--text-1)',
                fontSize: 13, lineHeight: 1.6, fontWeight: 400, whiteSpace: 'pre-wrap',
              }}>{m.content}</div>
            </div>
          );
        })}
        {loading && (
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            {assistantAvatar}
            <div style={{ padding: '12px 16px', borderRadius: '4px 14px 14px 14px', background: 'var(--bg-card)', border: '1px solid var(--border)', display: 'flex', gap: 5, alignItems: 'center' }}>
              {[0, 1, 2].map(d => (
                <div key={d} style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent)', animation: 'pulse-dot 1.2s ease-in-out infinite', animationDelay: `${d * 0.2}s` }} />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div style={{ display: 'flex', gap: 10, background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 14, padding: '10px 12px', alignItems: 'flex-end' }}>
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Escribe tu pregunta… (Enter para enviar, Shift+Enter para nueva línea)"
          disabled={loading}
          rows={1}
          style={{
            flex: 1, border: 'none', outline: 'none', resize: 'none', fontFamily: 'Outfit, sans-serif', fontSize: 13,
            color: 'var(--text-1)', background: 'transparent', lineHeight: 1.5, maxHeight: 120, overflowY: 'auto',
          }} />
        <button onClick={() => send()} disabled={!canSend} style={{
          width: 34, height: 34, borderRadius: 8, border: 'none', cursor: canSend ? 'pointer' : 'not-allowed',
          background: canSend ? 'var(--accent)' : '#E5E7EB', display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, transition: 'background 0.15s',
        }}>
          <Send size={15} color={canSend ? '#000' : '#9CA3AF'} />
        </button>
      </div>
    </div>
  );
};

export default AiAssistantView;
