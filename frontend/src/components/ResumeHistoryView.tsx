import React, { useState, useEffect } from 'react';
import { 
  FileText, 
  Calendar, 
  ChevronRight, 
  ShieldCheck, 
  BarChart3, 
  Zap, 
  Search,
  ArrowLeft,
  Trash2,
  CheckCircle,
  AlertCircle,
  Loader2
} from 'lucide-react';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';

interface ResumeHistoryViewProps {
  onSelectProfile: (profile: any) => void;
}

export const ResumeHistoryView: React.FC<ResumeHistoryViewProps> = ({ onSelectProfile }) => {
  const [reports, setReports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState<any>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchAllReports = async () => {
    setLoading(true);
    try {
      // Since we don't have a "get all reports" across all emails yet (or we do?), 
      // I'll add an endpoint for this in the backend if needed, 
      // but for now, let's assume we fetch all from a new "all-analyses" endpoint.
      const response = await axios.get('http://localhost:8000/api/v1/resume-analyses/all');
      setReports(response.data);
    } catch (error) {
      console.error("Failed to fetch all reports:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllReports();
  }, []);

  const deleteReport = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to delete this report?")) return;
    
    try {
      await axios.delete(`http://localhost:8000/api/v1/resume-analyses/${id}`);
      setReports(reports.filter(r => r.id !== id));
    } catch (error) {
      console.error("Failed to delete report:", error);
      alert("Failed to delete report.");
    }
  };

  const filteredReports = reports.filter(r => {
    const name = (r.name || "Untitled Report").toLowerCase();
    const role = (r.target_role || "No Role Specified").toLowerCase();
    const search = searchTerm.toLowerCase();
    return name.includes(search) || role.includes(search);
  });

  if (selectedReport) {
    return (
      <div className="h-full flex flex-col p-8 overflow-y-auto">
        <button 
          onClick={() => setSelectedReport(null)}
          className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors mb-8 group"
        >
          <ArrowLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
          Back to History
        </button>

        <div className="max-w-5xl mx-auto w-full">
          <header className="mb-12">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h2 className="text-4xl font-bold text-white mb-2">{selectedReport.name}'s Analysis</h2>
                <p className="text-primary font-bold text-lg">{selectedReport.target_role}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-500 text-sm font-bold uppercase tracking-widest mb-1">Generated On</p>
                <p className="text-white font-medium">{new Date(selectedReport.created_at).toLocaleString()}</p>
              </div>
            </div>
          </header>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
            <StatCard title="Resume Score" value={selectedReport.resume_score} color="primary" icon={<ShieldCheck />} />
            <StatCard title="ATS Score" value={selectedReport.ats_compatibility} color="accent" icon={<BarChart3 />} />
            <StatCard title="Impact" value={selectedReport.impact_score} color="secondary" icon={<Zap />} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
            <section className="glass-panel rounded-3xl p-8 border border-white/5">
              <h4 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <CheckCircle className="text-green-500" size={20} /> Key Strengths
              </h4>
              <div className="space-y-3">
                {selectedReport.strengths?.map((s: string, i: number) => (
                  <div key={i} className="p-4 bg-green-500/5 border border-green-500/10 rounded-2xl text-slate-300 text-sm">
                    {s}
                  </div>
                ))}
              </div>
            </section>

            <section className="glass-panel rounded-3xl p-8 border border-white/5">
              <h4 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <Zap className="text-primary" size={20} /> Quick Fixes (Priority)
              </h4>
              <div className="space-y-4">
                {selectedReport.quick_fixes?.map((fix: string, i: number) => (
                  <div key={i} className="flex gap-4 group">
                    <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center text-primary font-bold text-sm flex-shrink-0 group-hover:bg-primary group-hover:text-white transition-all">
                      {i + 1}
                    </div>
                    <p className="text-slate-400 text-sm leading-relaxed group-hover:text-slate-200 transition-colors">{fix}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="glass-panel rounded-3xl p-8 border border-white/5">
              <h4 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <AlertCircle className="text-red-500" size={20} /> Areas for Improvement
              </h4>
              <div className="space-y-3">
                {selectedReport.weaknesses?.map((w: string, i: number) => (
                  <div key={i} className="p-4 bg-red-500/5 border border-red-500/10 rounded-2xl text-slate-300 text-sm">
                    {w}
                  </div>
                ))}
              </div>
            </section>

            <section className="glass-panel rounded-3xl p-8 border border-white/5">
              <h4 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <Search className="text-slate-500" size={20} /> Missing Key Keywords
              </h4>
              <div className="flex flex-wrap gap-2">
                {selectedReport.missing_keywords?.map((keyword: string, i: number) => (
                  <span key={i} className="px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-slate-400 text-xs font-medium hover:border-primary/50 hover:text-white transition-all">
                    {keyword}
                  </span>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col p-8">
      <header className="mb-12">
        <h2 className="text-4xl font-bold text-white mb-2">Resume History</h2>
        <p className="text-slate-400 text-lg">Browse and review your past resume intelligence reports.</p>
      </header>

      <div className="flex-1 overflow-hidden flex flex-col">
        <div className="relative mb-8">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={20} />
          <input 
            type="text" 
            placeholder="Search by name or role..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-12 pr-4 text-white focus:outline-none focus:border-primary/50 transition-colors"
          />
        </div>

        <div className="flex-1 overflow-y-auto pr-4 space-y-4 scrollbar-thin">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <Loader2 className="animate-spin text-primary mb-4" size={40} />
              <p className="text-slate-400">Loading historical reports...</p>
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="text-center py-20 bg-white/5 rounded-3xl border border-white/5">
              <FileText className="mx-auto text-slate-700 mb-4" size={48} />
              <p className="text-slate-400 text-lg">No reports found.</p>
            </div>
          ) : (
            filteredReports.map((report) => (
              <motion.div 
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                key={report.id}
                onClick={() => setSelectedReport(report)}
                className="glass-panel group p-6 rounded-3xl border border-white/5 hover:border-primary/30 transition-all cursor-pointer flex items-center gap-6"
              >
                <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center text-primary group-hover:scale-110 transition-transform flex-shrink-0">
                  <FileText size={32} />
                </div>
                
                <div className="flex-1">
                  <h3 className="text-xl font-bold text-white group-hover:text-primary transition-colors">{report.name || "Untitled Report"}</h3>
                  <div className="flex items-center gap-4 text-slate-400 text-sm mt-1">
                    <span className="flex items-center gap-1.5"><Calendar size={14} /> {new Date(report.created_at).toLocaleDateString()}</span>
                    <span className="flex items-center gap-1.5"><ShieldCheck size={14} /> Score: {report.resume_score}%</span>
                  </div>
                  <p className="text-slate-500 text-sm mt-2 font-medium">{report.target_role || "No Role Specified"}</p>
                </div>

                <div className="flex items-center gap-4">
                  <button 
                    onClick={(e) => deleteReport(e, report.id)}
                    className="p-3 rounded-xl bg-white/5 text-slate-500 hover:bg-red-500/10 hover:text-red-500 transition-all md:opacity-0 md:group-hover:opacity-100"
                    title="Delete Report"
                  >
                    <Trash2 size={18} />
                  </button>
                  <ChevronRight className="text-slate-600 group-hover:text-primary transition-colors" size={24} />
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>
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
