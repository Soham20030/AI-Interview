import React, { useState, useRef } from 'react';
import { 
  FileText, 
  Settings as SettingsIcon, 
  History, 
  LayoutDashboard,
  BrainCircuit,
  Upload,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { uploadResume, createSession, generateQuestions } from './api';
import { InterviewRoom } from './components/InterviewRoom';
import { PastInterviews } from './components/PastInterviews';
import { ResumeView } from './components/ResumeView';
import { ResumeHistoryView } from './components/ResumeHistoryView';
import { SettingsView } from './components/SettingsView';

import { useEffect } from 'react';

function App() {
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem('activeTab') || 'dashboard');
  const [isUploading, setIsUploading] = useState(false);
  const [session, setSession] = useState<any>(() => {
    const saved = localStorage.getItem('activeSession');
    return saved ? JSON.parse(saved) : null;
  });
  const [interviewProfile, setInterviewProfile] = useState<any>(null);
  const [resumeProfile, setResumeProfile] = useState<any>(null);
  const [interviewMode, setInterviewMode] = useState('medium');
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync session to localStorage
  useEffect(() => {
    if (session) {
      localStorage.setItem('activeSession', JSON.stringify(session));
    } else {
      localStorage.removeItem('activeSession');
    }
  }, [session]);

  // Sync tab to localStorage
  useEffect(() => {
    localStorage.setItem('activeTab', activeTab);
  }, [activeTab]);

  const modes = [
    { id: 'easy', name: 'Easy', icon: '🌱' },
    { id: 'medium', name: 'Medium', icon: '🚀' },
    { id: 'hard', name: 'Hard', icon: '🔥' },
  ];

  const handleFileUpload = async (file: File, mode: 'interview' | 'analysis' = 'interview') => {
    try {
      setIsUploading(true);
      // 1. Upload and Parse
      const profileData = await uploadResume(file);
      
      if (mode === 'analysis') {
        setResumeProfile(profileData);
        setIsUploading(false);
        setActiveTab('resume');
        return;
      }

      setInterviewProfile(profileData);

      // 2. Generate personalized questions
      const questionsData = await generateQuestions(profileData, interviewMode);
      
      // 3. Create Interview Session
      const newSession = await createSession(profileData, questionsData.questions, interviewMode); 
      
      setSession(newSession);
      setActiveTab('interview');
    } catch (error: any) {
      console.error("Upload failed:", error);
      const message = error.response?.data?.detail || "Upload failed. Please ensure you are uploading a valid resume.";
      alert(message);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex flex-col md:flex-row h-screen w-screen bg-vanta text-slate-200 overflow-hidden font-['Inter']">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-72 glass-panel m-6 rounded-[32px] flex-col items-center py-10 gap-12 z-50">
        <div 
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-4 px-6 cursor-pointer hover:opacity-70 transition-all duration-500 group"
        >
          <div className="bg-white p-2.5 rounded-2xl shadow-[0_0_20px_rgba(255,255,255,0.1)] group-hover:scale-110 transition-transform duration-500">
            <BrainCircuit size={24} className="text-black" />
          </div>
          <h1 className="text-2xl font-bold tracking-tighter text-white">
            STATION
          </h1>
        </div>

        <nav className="flex-1 w-full px-6 space-y-3">
          <SidebarItem 
            icon={<LayoutDashboard size={18} />} 
            label="Dashboard" 
            active={activeTab === 'dashboard'} 
            onClick={() => setActiveTab('dashboard')} 
          />
          <SidebarItem 
            icon={<FileText size={18} />} 
            label="Resume Lab" 
            active={activeTab === 'resume'} 
            onClick={() => setActiveTab('resume')} 
          />
          <SidebarItem 
            icon={<History size={18} />} 
            label="Session Logs" 
            active={activeTab === 'history'} 
            onClick={() => setActiveTab('history')} 
          />
          <SidebarItem 
            icon={<FileText size={18} />} 
            label="Archive" 
            active={activeTab === 'resume-history'} 
            onClick={() => { setActiveTab('resume-history'); setHistoryRefreshKey(k => k + 1); }} 
          />
          <div className="h-px bg-white/5 my-6 mx-2" />
          <SidebarItem 
            icon={<SettingsIcon size={18} />} 
            label="Preferences" 
            active={activeTab === 'settings'} 
            onClick={() => setActiveTab('settings')} 
          />
        </nav>
      </aside>

      {/* Mobile Bottom Dock */}
      <div className="md:hidden fixed bottom-6 left-6 right-6 z-[100] glass-panel rounded-full p-2 flex justify-around items-center border-white/20 shadow-2xl">
        <MobileNavItem icon={<LayoutDashboard size={20} />} active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
        <MobileNavItem icon={<FileText size={20} />} active={activeTab === 'resume'} onClick={() => setActiveTab('resume')} />
        <MobileNavItem icon={<History size={20} />} active={activeTab === 'history'} onClick={() => setActiveTab('history')} />
        <MobileNavItem icon={<FileText size={20} />} active={activeTab === 'resume-history'} onClick={() => { setActiveTab('resume-history'); setHistoryRefreshKey(k => k + 1); }} />
        <MobileNavItem icon={<SettingsIcon size={20} />} active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} />
      </div>

      {/* Main Content */}
      <main className="flex-1 p-4 md:p-6 relative overflow-y-auto custom-scrollbar h-full">
        <AnimatePresence mode="wait">
          {activeTab === 'dashboard' && (
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="min-h-full flex flex-col gap-6 md:gap-8 p-2 md:p-4 max-w-5xl mx-auto"
            >
              <header className="space-y-2 text-center mt-4">
                <h2 className="text-4xl md:text-5xl font-bold text-white tracking-tighter">
                  LEVEL UP
                </h2>
                <p className="text-slate-500 text-[10px] md:text-sm uppercase tracking-[0.2em] font-light">
                  Professional Interview Simulation
                </p>
              </header>

              <div className="mt-4 md:mt-6">
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-4 text-center">Intensity Selection</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
                  {modes.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => setInterviewMode(m.id)}
                      className={`px-6 py-3 md:py-4 rounded-[20px] border transition-all duration-500 text-center flex flex-col items-center gap-2 ${
                        interviewMode === m.id 
                        ? 'bg-white text-black border-white shadow-[0_20px_40px_rgba(255,255,255,0.1)]' 
                        : 'bg-white/[0.02] border-white/5 text-slate-400 hover:border-white/20'
                      }`}
                    >
                      <span className="text-[10px] md:text-xs uppercase tracking-widest font-bold">{m.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-center mt-4 md:mt-6">
                <div className="w-full max-w-xl">
                  {/* Resume Upload Area - Compact Studio Style */}
                  <div className="glass-panel rounded-[32px] p-6 md:p-8 flex flex-col items-center text-center gap-6 group hover:scale-[1.01] transition-all duration-700 border border-white/10">
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(file, 'interview');
                      }} 
                      className="hidden" 
                      accept=".pdf,.docx" 
                    />
                    <div className="w-12 h-12 md:w-16 md:h-16 bg-white/5 rounded-2xl flex items-center justify-center text-white border border-white/10 group-hover:bg-white group-hover:text-black transition-all duration-700">
                      {isUploading ? <Loader2 className="animate-spin" size={24} /> : <Upload size={24} />}
                    </div>
                    <div className="space-y-2">
                      <h3 className="text-xl md:text-2xl font-bold text-white tracking-tight">Deployment</h3>
                      <p className="text-slate-500 text-xs md:text-sm max-w-sm mx-auto leading-relaxed">
                        Upload project history to calibrate engine.
                      </p>
                    </div>
                    <button 
                      disabled={isUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full max-w-[240px] bg-white text-black py-3 rounded-full font-bold hover:bg-white/90 transition-all flex items-center justify-center gap-3 group text-[10px] md:text-xs uppercase tracking-widest"
                    >
                      {isUploading ? 'Calibrating...' : 'Initiate Session'} <ArrowRight size={16} className="group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
          {activeTab === 'resume' && (
            <ResumeView 
              profile={resumeProfile} 
              onRefresh={() => {}} 
              onUpload={(file) => handleFileUpload(file, 'analysis')}
              onReset={() => setResumeProfile(null)}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView />
          )}
          {activeTab === 'interview' && session && (
            <InterviewRoom 
              session={session} 
              setSession={setSession} 
              onExit={() => {
                setSession(null);
                setActiveTab('dashboard');
              }} 
            />
          )}
          {activeTab === 'history' && (
            <PastInterviews onSelectSession={(s) => {
              setSession(s);
              setActiveTab('interview');
            }} />
          )}
          {activeTab === 'resume-history' && (
            <ResumeHistoryView key={historyRefreshKey} onSelectProfile={(p) => {
              setResumeProfile(p);
              setActiveTab('resume');
            }} />
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function MobileNavItem({ icon, active, onClick }: { icon: React.ReactNode, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`p-3 rounded-full transition-all duration-500 ${active ? 'bg-white text-black scale-110 shadow-lg' : 'text-slate-500'}`}
    >
      {icon}
    </button>
  );
}

function SidebarItem({ icon, label, active, onClick }: { icon: React.ReactNode, label: string, active: boolean, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`w-full flex items-center gap-4 px-5 py-4 rounded-2xl transition-all duration-700 group ${
        active 
        ? 'bg-white text-black shadow-[0_15px_30px_rgba(255,255,255,0.1)]' 
        : 'text-slate-500 hover:text-white'
      }`}
    >
      <div className={`${active ? 'text-black' : 'text-slate-500 group-hover:text-white'} transition-colors duration-500`}>
        {icon}
      </div>
      <span className="text-[13px] font-bold uppercase tracking-widest">{label}</span>
      {active && (
        <motion.div 
          layoutId="active-pill" 
          className="ml-auto w-1 h-1 bg-black rounded-full" 
        />
      )}
    </button>
  );
}

export default App;
