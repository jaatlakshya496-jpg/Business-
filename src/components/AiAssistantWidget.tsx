import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Send, Sparkles, RotateCcw, ArrowRight, AlertCircle } from 'lucide-react';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}

interface AiAssistantWidgetProps {
  brandName: string;
  currentRoute: string;
  onNavigate: (route: any) => void;
  openTrigger?: number;
}

const QUICK_PROMPTS = [
  'Iss website me kya-kya hai aur kaise apply kare?',
  '50%–80% monthly subsidy (8–12 months) kaise milti hai?',
  'Best 43" ya 55" LED TV aur exchange offer batao',
  'Application track ya documents upload kaise kare?'
];

export default function AiAssistantWidget({ brandName, currentRoute, onNavigate, openTrigger }: AiAssistantWidgetProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (openTrigger && openTrigger > 0) {
      setIsOpen(true);
    }
  }, [openTrigger]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      text: `Namaste! Main ${brandName} (Pune, Maharashtra) ka AI Assistant hoon. Aap mujhse iss website ke kisi bhi page, 108+ LED TVs (24" se 85"), 50%–80% monthly subsidy (8–12 months), exchange offer, ya apply karne ke tarike ke baare me kuch bhi pooch sakte hain!`
    }
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, isOpen]);

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || loading) return;

    const userMsg: ChatMessage = {
      id: 'u-' + Date.now(),
      role: 'user',
      text: trimmed
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    if (!textOverride) setInput('');
    setLoading(true);

    try {
      const historyPayload = nextMessages
        .filter(m => !m.isError && m.id !== 'welcome-1')
        .slice(-10)
        .slice(0, -1)
        .map(m => ({
          role: m.role === 'user' ? 'user' : 'model',
          text: m.text
        }));

      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: historyPayload,
          currentRoute
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setMessages(prev => [
          ...prev,
          {
            id: 'err-' + Date.now(),
            role: 'assistant',
            text: data.error || 'Assistant response could not be generated right now.',
            isError: true
          }
        ]);
        return;
      }

      setMessages(prev => [
        ...prev,
        {
          id: 'a-' + Date.now(),
          role: 'assistant',
          text: data.reply || 'I am ready to help! Ask me anything about Sainex LED TVs or subsidies.'
        }
      ]);
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: 'err-' + Date.now(),
          role: 'assistant',
          text: 'Network error connecting to the AI Assistant. Please try again.',
          isError: true
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setMessages([
      {
        id: 'welcome-1',
        role: 'assistant',
        text: `Namaste! Main ${brandName} (Pune, Maharashtra) ka AI Assistant hoon. Aap mujhse iss website ke kisi bhi page, 108+ LED TVs (24" se 85"), 50%–80% monthly subsidy (8–12 months), exchange offer, ya apply karne ke tarike ke baare me kuch bhi pooch sakte hain!`
      }
    ]);
  };

  const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(
    `Hello ${brandName} (Pune, Maharashtra), I would like information about your LED TV models and 50%–80% monthly subsidy.`
  )}`;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="w-[calc(100vw-2rem)] sm:w-[390px] h-[540px] max-h-[calc(100vh-11rem)] bg-white rounded-3xl shadow-2xl border border-blue-200 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-[#071B3A] via-[#0757D5] to-[#00A6E8] text-white p-4 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-3">
                <div className="relative">
                  <img
                    src="/src/assets/images/sainex_ai_avatar_1795849074603.jpg"
                    alt="Sainex AI Assistant"
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-2xl object-cover border-2 border-cyan-300 shadow"
                  />
                  <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-400 border-2 border-[#071B3A] rounded-full animate-pulse" />
                </div>
                <div>
                  <div className="font-black text-sm flex items-center space-x-1.5">
                    <span>Sainex AI Assistant</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  </div>
                  <span className="text-[11px] text-cyan-100 block">
                    Pune, Maharashtra • Website & TV Guide
                  </span>
                </div>
              </div>
              <div className="flex items-center space-x-1">
                <button
                  onClick={handleReset}
                  title="New Chat"
                  className="p-2 rounded-xl hover:bg-white/15 transition text-white/90">
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  title="Close Assistant"
                  className="p-2 rounded-xl hover:bg-white/15 transition text-white">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Quick Navigation Shortcuts inside Website */}
            <div className="bg-blue-50/80 border-b border-blue-100 px-3 py-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
              {[
                { label: 'All 108 TVs', route: 'products' },
                { label: '50-80% Offers', route: 'offers' },
                { label: 'Calculator', route: 'eligibility' },
                { label: 'Apply Now', route: 'apply' },
                { label: 'Track', route: 'track' }
              ].map(btn => (
                <button
                  key={btn.route}
                  onClick={() => onNavigate(btn.route)}
                  className="shrink-0 bg-white hover:bg-[var(--sainex-primary)] hover:text-white text-[var(--sainex-primary)] border border-blue-200 px-2.5 py-1 rounded-lg text-[11px] font-bold transition flex items-center space-x-1">
                  <span>{btn.label}</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              ))}
            </div>

            {/* Message Feed */}
            <div ref={scrollRef} className="flex-grow overflow-y-auto p-4 space-y-3 bg-[var(--sainex-bg)]">
              {messages.map(msg => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap shadow-sm ${
                      msg.role === 'user'
                        ? 'bg-[var(--sainex-primary)] text-white rounded-br-sm font-medium'
                        : msg.isError
                        ? 'bg-red-50 text-red-700 border border-red-200 rounded-bl-sm font-semibold flex items-start space-x-2'
                        : 'bg-white text-[var(--sainex-ink)] border border-blue-100 rounded-bl-sm font-medium'
                    }`}
                  >
                    {msg.isError && <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
                    <span>{msg.text}</span>
                  </div>
                </motion.div>
              ))}

              {loading && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex justify-start"
                >
                  <div className="bg-white border border-blue-100 rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm flex items-center space-x-1.5">
                    <motion.span
                      animate={{ y: [0, -4, 0] }}
                      transition={{ repeat: Infinity, duration: 0.6, delay: 0 }}
                      className="w-2 h-2 rounded-full bg-[var(--sainex-primary)]"
                    />
                    <motion.span
                      animate={{ y: [0, -4, 0] }}
                      transition={{ repeat: Infinity, duration: 0.6, delay: 0.15 }}
                      className="w-2 h-2 rounded-full bg-[var(--sainex-accent)]"
                    />
                    <motion.span
                      animate={{ y: [0, -4, 0] }}
                      transition={{ repeat: Infinity, duration: 0.6, delay: 0.3 }}
                      className="w-2 h-2 rounded-full bg-emerald-500"
                    />
                  </div>
                </motion.div>
              )}

              {/* Quick Suggested Questions */}
              {messages.length <= 2 && !loading && (
                <div className="pt-2 space-y-1.5">
                  <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider block">Quick Questions</span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_PROMPTS.map(q => (
                      <button
                        key={q}
                        onClick={() => sendMessage(q)}
                        className="text-left text-[11px] font-semibold bg-white hover:bg-blue-50 text-[var(--sainex-ink)] border border-blue-200 px-3 py-1.5 rounded-xl transition shadow-xs">
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Input Form */}
            <form
              onSubmit={e => {
                e.preventDefault();
                sendMessage();
              }}
              className="p-3 bg-white border-t border-blue-100 flex items-center space-x-2 shrink-0"
            >
              <input
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                placeholder="Ask anything (Hindi / English)..."
                disabled={loading}
                className="flex-grow px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:border-[#0757D5] text-xs sm:text-sm font-medium text-[var(--sainex-ink)]"
              />
              <motion.button
                whileTap={{ scale: 0.94 }}
                type="submit"
                disabled={loading || !input.trim()}
                className="bg-gradient-to-r from-[#0757D5] to-[#00A6E8] text-white p-2.5 rounded-xl shadow-md disabled:opacity-40 hover:opacity-95 transition">
                <Send className="w-4 h-4" />
              </motion.button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Circular WhatsApp Button (Above AI Assistant) */}
      <motion.a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        title="Chat on WhatsApp"
        aria-label="Chat on WhatsApp"
        className="group relative w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white shadow-2xl border-2 border-white/90 flex items-center justify-center cursor-pointer transition-colors"
      >
        <motion.span
          animate={{ scale: [1, 1.25, 1], opacity: [0.55, 0, 0.55] }}
          transition={{ repeat: Infinity, duration: 2.6 }}
          className="absolute -inset-1 rounded-full bg-[#25D366]/45 -z-10"
        />
        <svg
          viewBox="0 0 32 32"
          className="w-7 h-7 fill-current"
          aria-hidden="true"
        >
          <path d="M16.004 3.2c-7.06 0-12.8 5.74-12.8 12.8 0 2.25.59 4.45 1.71 6.39L3.1 28.8l6.58-1.73A12.75 12.75 0 0 0 16 28.8c7.06 0 12.8-5.74 12.8-12.8S23.064 3.2 16.004 3.2zm0 23.43a10.6 10.6 0 0 1-5.41-1.48l-.39-.23-3.9 1.02 1.04-3.8-.25-.4a10.6 10.6 0 0 1-1.63-5.64c0-5.86 4.77-10.63 10.63-10.63 5.86 0 10.63 4.77 10.63 10.63 0 5.86-4.77 10.63-10.63 10.63zm5.83-7.96c-.32-.16-1.89-.93-2.18-1.04-.29-.11-.5-.16-.72.16-.21.32-.82 1.04-1.01 1.25-.19.21-.37.24-.69.08-.32-.16-1.35-.5-2.57-1.59-.95-.85-1.59-1.89-1.78-2.21-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.72-1.73-.99-2.37-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.56.08-.85.4-.29.32-1.12 1.09-1.12 2.66s1.15 3.09 1.31 3.3c.16.21 2.26 3.45 5.47 4.84.76.33 1.36.53 1.82.68.77.24 1.46.21 2.01.13.61-.09 1.89-.77 2.16-1.52.27-.75.27-1.39.19-1.52-.08-.13-.29-.21-.61-.37z" />
        </svg>
        <span className="pointer-events-none hidden sm:block opacity-0 group-hover:opacity-100 transition-opacity absolute right-16 bg-[var(--sainex-ink)] text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
          WhatsApp Support
        </span>
      </motion.a>

      {/* Circular Floating Bottom-Right AI Assistant Launcher */}
      <motion.button
        onClick={() => setIsOpen(prev => !prev)}
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        title={isOpen ? 'Close AI Assistant' : 'Open Sainex AI Assistant'}
        aria-label={isOpen ? 'Close Sainex AI Assistant' : 'Open Sainex AI Assistant'}
        className="group relative w-14 h-14 rounded-full bg-gradient-to-br from-[#071B3A] via-[#0757D5] to-[#00A6E8] text-white shadow-2xl border-2 border-white/90 flex items-center justify-center cursor-pointer"
      >
        <motion.span
          animate={{ scale: [1, 1.25, 1], opacity: [0.6, 0, 0.6] }}
          transition={{ repeat: Infinity, duration: 2.4 }}
          className="absolute -inset-1 rounded-full bg-[var(--sainex-accent)]/40 -z-10"
        />
        {isOpen ? (
          <X className="w-6 h-6 text-white" />
        ) : (
          <motion.div
            animate={{ y: [0, -2, 0] }}
            transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
            className="relative w-full h-full flex items-center justify-center"
          >
            <img
              src="/src/assets/images/sainex_ai_avatar_1795849074603.jpg"
              alt="AI Assistant"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border-2 border-amber-300 shadow"
            />
            <span className="absolute bottom-0.5 right-0.5 w-3.5 h-3.5 bg-emerald-400 border-2 border-[#071B3A] rounded-full" />
          </motion.div>
        )}
        <span className="pointer-events-none hidden sm:block opacity-0 group-hover:opacity-100 transition-opacity absolute right-16 bg-[var(--sainex-ink)] text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-lg whitespace-nowrap">
          {isOpen ? 'Close Chat' : 'AI Assistant 24×7'}
        </span>
      </motion.button>
    </div>
  );
}
