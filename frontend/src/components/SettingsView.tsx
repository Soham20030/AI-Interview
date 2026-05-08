import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, ShieldAlert, CheckCircle, Loader2 } from 'lucide-react';
import axios from 'axios';

export const SettingsView: React.FC = () => {
  const [isWiping, setIsWiping] = useState(false);
  const [wipeType, setWipeType] = useState<'sessions' | 'resume' | 'all' | null>(null);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleWipeData = async (type: 'sessions' | 'resume' | 'all') => {
    setIsWiping(true);
    try {
      if (type === 'sessions' || type === 'all') {
        await axios.delete('http://localhost:8000/api/v1/sessions');
      }
      if (type === 'resume' || type === 'all') {
        await axios.delete('http://localhost:8000/api/v1/resume-analyses/all');
      }
      
      setStatus('success');
      setWipeType(null);
      setTimeout(() => setStatus('idle'), 3000);
    } catch (error) {
      console.error("Wipe failed:", error);
      setStatus('error');
    } finally {
      setIsWiping(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-12 h-full overflow-y-auto custom-scrollbar pb-32 animate-studio">
      <header className="mb-8 md:mb-16 mt-4">
        <h2 className="text-3xl md:text-5xl font-bold text-white mb-4 tracking-tighter uppercase">Preferences</h2>
        <p className="text-slate-500 uppercase tracking-[0.4em] text-[8px] md:text-[10px] font-bold">System Configuration & Global State</p>
      </header>

      <section className="glass-panel rounded-[32px] md:rounded-[48px] p-6 md:p-12 border border-white/5 relative overflow-hidden">
        <div className="flex flex-col gap-8 md:gap-10">
          <div className="flex flex-col md:flex-row items-start md:items-center gap-4 md:gap-6">
            <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center text-slate-500 border border-white/10">
              <ShieldAlert size={24} />
            </div>
            <div>
              <h4 className="text-xl md:text-2xl font-bold text-white tracking-tight uppercase">Security & Data</h4>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest mt-1">Management of local persistence layers</p>
            </div>
          </div>

          <div className="p-6 md:p-8 rounded-[24px] md:rounded-[32px] bg-white/[0.01] border border-white/5">
            <p className="text-slate-300 mb-6 md:mb-8 text-base md:text-lg leading-relaxed font-light">
              Permanently purge historical session data and extracted resume intelligence. This action is irreversible.
            </p>
            
            {!wipeType ? (
              <div className="flex flex-col sm:flex-row flex-wrap gap-4">
                <button 
                  onClick={() => setWipeType('sessions')}
                  className="px-6 md:px-8 py-3 md:py-4 bg-white/5 hover:bg-white/10 text-white rounded-full font-bold transition-all border border-white/10 text-[9px] md:text-[10px] uppercase tracking-widest"
                >
                  Clear Sessions
                </button>
                <button 
                  onClick={() => setWipeType('resume')}
                  className="px-6 md:px-8 py-3 md:py-4 bg-white/5 hover:bg-white/10 text-white rounded-full font-bold transition-all border border-white/10 text-[9px] md:text-[10px] uppercase tracking-widest"
                >
                  Clear Profiles
                </button>
                <button 
                  onClick={() => setWipeType('all')}
                  className="px-6 md:px-8 py-3 md:py-4 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-full font-bold transition-all border border-red-500/20 text-[9px] md:text-[10px] uppercase tracking-widest"
                >
                  Initialize System Wipe
                </button>
              </div>
            ) : (
              <div className="p-6 md:p-8 rounded-[24px] md:rounded-[32px] border border-red-500/20 bg-red-500/5 animate-studio">
                <div className="flex items-center gap-4 text-red-500 font-bold mb-6 text-[10px] md:text-sm uppercase tracking-widest">
                  <AlertTriangle size={20} />
                  Authentication Required: Confirm Data Destruction?
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                  <button 
                    onClick={() => handleWipeData(wipeType)}
                    disabled={isWiping}
                    className="flex-1 px-8 py-4 bg-white text-black rounded-full font-bold transition-all flex items-center justify-center gap-3 text-[9px] md:text-[10px] uppercase tracking-widest shadow-[0_20px_40px_rgba(255,255,255,0.1)]"
                  >
                    {isWiping ? <Loader2 className="animate-spin" size={16} /> : <ShieldAlert size={16} />}
                    Execute Wipe
                  </button>
                  <button 
                    onClick={() => setWipeType(null)}
                    disabled={isWiping}
                    className="px-8 py-4 bg-white/5 hover:bg-white/10 text-white rounded-full font-bold transition-all border border-white/10 text-[9px] md:text-[10px] uppercase tracking-widest"
                  >
                    Abort
                  </button>
                </div>
              </div>
            )}

            {status === 'success' && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 flex items-center gap-3 text-green-500 text-[10px] font-bold uppercase tracking-widest">
                <CheckCircle size={16} />
                System state cleared successfully
              </motion.div>
            )}
          </div>
        </div>
      </section>

      <footer className="mt-12 md:mt-24 pt-10 border-t border-white/5 text-center">
        <p className="text-slate-600 text-[8px] md:text-[10px] font-bold uppercase tracking-[0.4em]">Local AI Interviewer v1.0.0 — Privacy-First Engineering</p>
      </footer>
    </div>
  );
};
