import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  CheckCircle, 
  AlertCircle, 
  Zap, 
  ShieldCheck, 
  BarChart3, 
  Loader2, 
  Upload,
  History,
  Clock,
  ChevronRight,
  FilePlus,
  RefreshCw
} from 'lucide-react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';

interface ResumeViewProps {
  profile: any;
  onRefresh: () => void;
  onUpload: (file: File) => Promise<void>;
  onReset: () => void;
}

export const ResumeView: React.FC<ResumeViewProps> = ({ profile, onRefresh, onUpload, onReset }) => {
  const [analysis, setAnalysis] = useState<any>(null);
  const [loading, setLoading] = useState(true);  // Start as true so UI shows spinner immediately
  const [isUploading, setIsUploading] = useState(false);
  const [history, setHistory] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const isFetchingRef = React.useRef(false); // Prevent double-calls

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsUploading(true);
      await onUpload(file);
      setIsUploading(false);
      fetchHistory(); // Refresh history after upload
    }
  };

  const getAnalysis = async () => {
    setLoading(true);
    try {
      const response = await axios.post('http://localhost:8000/api/v1/analyze-resume', profile);
      setAnalysis(response.data);
      fetchHistory(); // Refresh history list
    } catch (error) {
      console.error("Analysis failed:", error);
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async () => {
    if (!profile?.email) return;
    try {
      const response = await axios.get(`http://localhost:8000/api/v1/resume-analyses/${profile.email}`);
      setHistory(response.data);
    } catch (error) {
      console.error("Failed to fetch history:", error);
    }
  };

  useEffect(() => {
    if (!profile || isFetchingRef.current) return;
    isFetchingRef.current = true;

    const fetchExistingAnalysis = async () => {
      setLoading(true);
      if (profile?.email) {
        try {
          const response = await axios.get(`http://localhost:8000/api/v1/resume-analysis/${profile.email}`);
          setAnalysis(response.data);
          fetchHistory();
          setLoading(false);
        } catch (error) {
          // No existing analysis — generate a fresh one
          await getAnalysis();
        }
      } else {
        await getAnalysis();
      }
      isFetchingRef.current = false;
    };

    fetchExistingAnalysis();
  }, [profile]);

  if (!profile) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center p-20">
        <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center mb-6">
          <FileText size={40} className="text-slate-700" />
        </div>
        <h3 className="text-2xl font-bold text-white mb-2">No Resume Profile Found</h3>
        <p className="text-slate-400 max-w-md mb-8">Upload your resume here to get a deep AI analysis and improve your scores before the interview.</p>
        
        <input 
          type="file" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          className="hidden" 
          accept=".pdf,.docx" 
        />
        
        <button 
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="px-10 py-5 bg-white text-black rounded-full font-bold hover:bg-slate-200 transition-all shadow-[0_20px_40px_rgba(255,255,255,0.1)] flex items-center gap-3 text-xs uppercase tracking-widest"
        >
          {isUploading ? <Loader2 className="animate-spin" size={18} /> : <Upload size={18} />}
          {isUploading ? 'Analyzing...' : 'Upload Resume Profile'}
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex h-full overflow-hidden">
      {/* Loading Overlay */}
      {loading && (
        <div className="absolute inset-0 z-20 bg-[#0d0f1a]/80 backdrop-blur-sm flex flex-col items-center justify-center gap-4 rounded-3xl">
          <div className="w-16 h-16 rounded-full border-4 border-primary/20 border-t-primary animate-spin" />
          <p className="text-white font-bold text-xl">Analyzing Resume...</p>
          <p className="text-slate-400 text-sm">The AI is reviewing your profile. This takes ~15–30 seconds.</p>
        </div>
      )}
      {/* Main Content */}
      <div className={`flex-1 p-8 overflow-y-auto transition-all duration-500 ${showHistory ? 'pr-80' : ''}`}>
        <div className="max-w-5xl mx-auto">
          <header className="mb-12 flex justify-between items-end">
            <div>
              <h2 className="text-4xl font-bold text-white mb-2">Resume Intelligence</h2>
              <p className="text-slate-400 text-lg">Detailed analysis of your professional profile.</p>
            </div>
            <div className="flex gap-3">
              <button 
                onClick={() => setShowHistory(!showHistory)}
                className={`p-3 rounded-xl transition-all border ${
                  showHistory 
                  ? 'bg-primary/20 border-primary text-primary' 
                  : 'bg-white/5 border-white/10 text-white hover:bg-white/10'
                }`}
                title="View Analysis History"
              >
                <History size={20} />
              </button>
              <button 
                onClick={getAnalysis}
                disabled={loading}
                className="px-6 py-3 bg-white text-black rounded-full font-bold hover:bg-slate-200 transition-all flex items-center gap-2 text-[10px] uppercase tracking-widest"
              >
                {loading ? <Loader2 className="animate-spin" size={16} /> : <Zap size={16} />}
                Re-Analyze
              </button>
              <button 
                onClick={onReset}
                className="px-6 py-3 bg-white/5 hover:bg-white/10 text-white rounded-full font-bold transition-all border border-white/10 flex items-center gap-2 text-[10px] uppercase tracking-widest"
              >
                <FilePlus size={16} />
                Start New
              </button>
            </div>
          </header>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-12">
            {/* Main Stats */}
            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-4">
              <StatCard title="Resume Score" value={analysis?.resume_score || "--"} color="primary" icon={<ShieldCheck />} />
              <StatCard title="ATS Compatibility" value={analysis?.ats_compatibility || "--"} color="accent" icon={<BarChart3 />} />
              <StatCard title="Impact Score" value={analysis?.impact_score || "--"} color="secondary" icon={<Zap />} />
            </div>

            {/* Quick Actions */}
            <div className="glass-panel rounded-3xl p-6 border border-white/5">
              <h4 className="text-lg font-bold text-white mb-4">Candidate Information</h4>
              <div className="space-y-4">
                <div>
                  <p className="text-slate-500 text-xs uppercase font-bold">Full Name</p>
                  <p className="text-white font-medium">{profile.name}</p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs uppercase font-bold">Target Role</p>
                  <p className="text-primary font-bold">{profile.target_role || 'Not specified'}</p>
                </div>
                <div>
                  <p className="text-slate-500 text-xs uppercase font-bold">Experience</p>
                  <p className="text-white font-medium">{profile.years_of_experience ?? 0} Years</p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Analysis Details */}
            <div className="space-y-6">
              <section className="glass-panel rounded-3xl p-8 border border-white/5">
                <h4 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                  <CheckCircle className="text-green-500" size={20} /> Strengths
                </h4>
                <div className="space-y-3">
                  {analysis?.strengths?.map((s: string, i: number) => (
                    <div key={i} className="p-4 bg-green-500/5 border border-green-500/10 rounded-2xl text-slate-300 text-sm">
                      {s}
                    </div>
                  ))}
                </div>
              </section>

              <section className="glass-panel rounded-3xl p-8 border border-white/5">
                <h4 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                  <AlertCircle className="text-red-500" size={20} /> Areas for Improvement
                </h4>
                <div className="space-y-3">
                  {analysis?.weaknesses?.map((w: string, i: number) => (
                    <div key={i} className="p-4 bg-red-500/5 border border-red-500/10 rounded-2xl text-slate-300 text-sm">
                      {w}
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Quick Fixes & Keywords */}
            <div className="space-y-6">
              <section className="glass-panel rounded-3xl p-8 border border-primary/20 bg-primary/5">
                <h4 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                  <Zap className="text-primary" size={20} /> Quick Fixes (Priority)
                </h4>
                <div className="space-y-4">
                  {analysis?.quick_fixes?.map((f: string, i: number) => (
                    <div key={i} className="flex gap-4">
                      <div className="w-8 h-8 rounded-full bg-primary text-white flex-shrink-0 flex items-center justify-center font-bold">
                        {i + 1}
                      </div>
                      <p className="text-slate-200 text-sm leading-relaxed">{f}</p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="glass-panel rounded-3xl p-8 border border-white/5">
                <h4 className="text-xl font-bold text-white mb-6">Missing Key Keywords</h4>
                <div className="flex flex-wrap gap-2">
                  {analysis?.missing_keywords?.map((k: string, i: number) => (
                    <span key={i} className="px-3 py-1.5 rounded-lg bg-white/5 text-slate-400 text-xs font-bold border border-white/5">
                      {k}
                    </span>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>

      {/* History Sidebar */}
      <AnimatePresence>
        {showHistory && (
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="absolute right-0 top-0 bottom-0 w-80 bg-slate-900/95 backdrop-blur-xl border-l border-white/10 z-20 p-6 flex flex-col"
          >
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-xl font-bold text-white flex items-center gap-2">
                <History className="text-primary" size={20} /> Past Reports
              </h3>
              <button 
                onClick={() => setShowHistory(false)}
                className="text-slate-400 hover:text-white p-1"
              >
                <ChevronRight size={24} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-2 scrollbar-thin">
              {history.length === 0 ? (
                <div className="text-center py-20">
                  <Clock className="mx-auto text-slate-700 mb-4" size={32} />
                  <p className="text-slate-500 text-sm">No previous reports found.</p>
                </div>
              ) : (
                history.map((item, idx) => (
                  <button
                    key={item.id || idx}
                    onClick={() => setAnalysis(item)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all ${
                      analysis?.created_at === item.created_at
                      ? 'bg-primary/10 border-primary shadow-lg shadow-primary/5'
                      : 'bg-white/5 border-white/5 hover:border-white/20'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-white font-bold">Score: {item.resume_score}%</span>
                      <span className="text-[10px] text-slate-500 bg-white/5 px-2 py-0.5 rounded-full uppercase tracking-wider font-black">
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-1">{item.target_role || 'General Analysis'}</p>
                  </button>
                ))
              )}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
};

const StatCard = ({ title, value, color, icon }: any) => (
  <div className="glass-panel rounded-3xl p-6 border border-white/5 flex flex-col gap-4">
    <div className={`w-12 h-12 rounded-2xl bg-${color}/10 text-${color} flex items-center justify-center`}>
      {icon}
    </div>
    <div>
      <p className="text-slate-500 text-xs font-bold uppercase">{title}</p>
      <p className="text-3xl font-black text-white">{value}%</p>
    </div>
  </div>
);
