import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Calendar, Award, FileText, ChevronRight, Search, Trash2, Loader2 } from 'lucide-react';
import axios from 'axios';

interface PastInterviewsProps {
  onSelectSession: (session: any) => void;
}

export const PastInterviews: React.FC<PastInterviewsProps> = ({ onSelectSession }) => {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const response = await axios.get('http://localhost:8000/api/v1/sessions');
      // Filter out incomplete sessions (those with no scores yet)
      setSessions(response.data.filter((s: any) => s.scores && s.scores.length > 0));
    } catch (error) {
      console.error("Failed to fetch sessions:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const deleteSession = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this interview session?")) return;
    
    try {
      await axios.delete(`http://localhost:8000/api/v1/sessions/${id}`);
      setSessions(sessions.filter(s => s.session_id !== id));
    } catch (error) {
      console.error("Failed to delete session:", error);
      alert("Failed to delete interview session.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <header className="mb-8 md:mb-12">
        <h2 className="text-3xl md:text-4xl font-bold text-white mb-2">Interview History</h2>
        <p className="text-slate-500 text-sm md:text-base">Review your past performances and track your growth.</p>
      </header>

      {sessions.length === 0 ? (
        <div className="glass-panel p-12 md:p-20 rounded-[32px] text-center border border-dashed border-white/10">
          <p className="text-slate-500 text-lg">No sessions recorded yet.</p>
        </div>
      ) : (
        <div className="space-y-4 md:space-y-6">
          {sessions.map((session, index) => {
            const avgScore = calculateAverageScore(session);
            return (
              <motion.div 
                key={session.session_id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.1 }}
                onClick={() => onSelectSession(session)}
                className="glass-panel p-4 md:p-6 rounded-[24px] md:rounded-[32px] flex flex-col md:flex-row items-start md:items-center justify-between gap-4 md:gap-0 group cursor-pointer hover:bg-white/[0.03] transition-all border border-white/5"
              >
                <div className="flex items-center gap-4 md:gap-6 w-full md:w-auto">
                  <div className={`w-14 h-14 md:w-16 md:h-16 rounded-2xl flex items-center justify-center text-xl font-black ${
                    avgScore >= 70 ? 'bg-green-500/10 text-green-500' : 
                    avgScore >= 40 ? 'bg-yellow-500/10 text-yellow-500' : 
                    'bg-red-500/10 text-red-500'
                  }`}>
                    {avgScore}%
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-lg md:text-xl font-bold text-white mb-1 truncate">
                      {session.profile.target_role && session.profile.target_role !== "Not specified" 
                        ? session.profile.target_role 
                        : `${session.profile.name}'s Interview`}
                    </h4>
                    <div className="flex flex-wrap items-center gap-3 md:gap-4 text-xs text-slate-500">
                      <span className="flex items-center gap-1 uppercase tracking-tighter text-[9px] md:text-[10px] font-bold"><Calendar size={12} /> {session.updated_at ? new Date(session.updated_at).toLocaleDateString() : 'Recent'}</span>
                      <span className="flex items-center gap-1 uppercase tracking-tighter text-[9px] md:text-[10px] font-bold"><FileText size={12} /> {session.questions.length} Questions</span>
                      <span className="px-2 py-0.5 rounded bg-white/5 text-white/40 text-[8px] md:text-[9px] font-black uppercase tracking-widest border border-white/5">{session.interview_mode || 'Standard'}</span>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center justify-between w-full md:w-auto gap-4">
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={(e) => deleteSession(e, session.session_id)}
                      className="p-3 rounded-xl bg-white/5 text-slate-500 hover:bg-red-500/10 hover:text-red-500 transition-all md:opacity-0 group-hover:opacity-100"
                      title="Delete Interview"
                    >
                      <Trash2 size={18} />
                    </button>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        window.open(`http://localhost:8000/api/v1/sessions/${session.session_id}/report`, '_blank');
                      }}
                      className="p-3 rounded-xl bg-white/5 text-slate-400 hover:text-primary transition-colors"
                      title="View Report"
                    >
                      <FileText size={20} />
                    </button>
                  </div>
                  <ChevronRight className="text-slate-700 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
};
