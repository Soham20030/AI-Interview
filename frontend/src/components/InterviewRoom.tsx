import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Loader2, Trophy, Star, MessageSquare, ArrowLeft, CheckCircle, RotateCcw, SkipForward, Keyboard, Send, MousePointer2 } from 'lucide-react';
import axios from 'axios';
import { VoiceOrb } from './VoiceOrb';

interface InterviewRoomProps {
  session: any;
  setSession: (s: any) => void;
  onExit: () => void;
}

// --- NEW COMPONENT: Real-time Audio Waveform ---
const AudioWaveform = ({ stream, isRecording, fillerAlert }: { stream: MediaStream | null, isRecording: boolean, fillerAlert: boolean }) => {
  const [dataArray, setDataArray] = useState<Uint8Array>(new Uint8Array(32).fill(0));
  const animationRef = useRef<number>();

  useEffect(() => {
    if (!stream || !isRecording) {
      setDataArray(new Uint8Array(32).fill(0));
      return;
    }

    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 64;
    source.connect(analyser);

    const bufferLength = analyser.frequencyBinCount;
    const data = new Uint8Array(bufferLength);

    const update = () => {
      analyser.getByteFrequencyData(data);

      // Focus on human voice range (first 16 frequencies)
      // and mirror them to create a symmetrical 32-bar wave
      const voiceRange = Array.from(data.slice(0, 16));
      const mirrored = [...[...voiceRange].reverse(), ...voiceRange];

      setDataArray(new Uint8Array(mirrored));
      animationRef.current = requestAnimationFrame(update);
    };

    update();
    return () => {
      cancelAnimationFrame(animationRef.current!);
      audioContext.close();
    };
  }, [stream, isRecording]);

  return (
    <div className="flex items-center justify-center gap-1.5 h-16 w-full pointer-events-none px-4">
      {Array.from(dataArray).map((val, i) => (
        <motion.div
          key={i}
          animate={{
            height: isRecording ? Math.max(6, (val / 255) * 60) : 4,
            opacity: isRecording ? 1 : 0.2
          }}
          transition={{ type: 'spring', damping: 12, stiffness: 200 }}
          className={`w-1.5 rounded-full transition-colors duration-300 ${fillerAlert
              ? 'bg-red-500 shadow-[0_0_15px_rgba(239,68,68,0.6)]'
              : 'bg-primary shadow-[0_0_15px_rgba(59,130,246,0.4)]'
            }`}
        />
      ))}
    </div>
  );
};

export const InterviewRoom: React.FC<InterviewRoomProps> = ({ session, setSession, onExit }) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAudioReady, setIsAudioReady] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(null);
  const [liveTranscript, setLiveTranscript] = useState("");
  const [fillerAlert, setFillerAlert] = useState(false);
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const hasInitialized = React.useRef(false);

  // Cleanup WebSocket on unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const isCompleted = session.current_index >= session.questions.length;
  const currentQuestionText = isCompleted ? "Interview Complete" : session.questions[session.current_index]?.question;

  // Calculate main question progression (ignore follow-ups for the counter)
  const mainQuestions = session.questions.filter((q: any) => !q.is_follow_up);
  const totalMainQuestions = mainQuestions.length;

  // To find the current "Main Question" number, we count how many main questions 
  // have been asked up to the current_index.
  const mainQuestionsAsked = session.questions.slice(0, session.current_index + 1).filter((q: any) => !q.is_follow_up).length;
  // If the current question itself is a follow-up, the "Main Question" number is the index of the most recent main question.
  const currentMainNumber = Math.max(1, mainQuestionsAsked);
  const isFollowUp = !isCompleted && session.questions[session.current_index]?.is_follow_up;

  const stopVoice = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current.src = "";
      audioRef.current = null;
    }
    setIsPlaying(false);
  };

  // AUTO-PLAY VOICE when a new question arrives
  useEffect(() => {
    if (isCompleted || !currentQuestionText || isProcessing) return;

    let cancelled = false; // flag to abort if the effect re-runs before audio loads

    const playVoice = async () => {
      stopVoice(); // Stop any existing voice first
      setIsAudioReady(false);

      const fallbackTimeout = setTimeout(() => {
        setIsAudioReady(true);
      }, 1500);

      try {
        const response = await axios.get(`http://localhost:8000/api/v1/speak?text=${encodeURIComponent(currentQuestionText)}`);

        if (cancelled) {
          clearTimeout(fallbackTimeout);
          return; // User already clicked Speak/Type — don't start audio
        }

        const { audio_url } = response.data;

        const audio = new Audio(audio_url);
        audioRef.current = audio;
        audio.onplay = () => {
          clearTimeout(fallbackTimeout);
          setIsPlaying(true);
          setIsAudioReady(true);
        };
        audio.onended = () => {
          setIsPlaying(false);
          audioRef.current = null;
        };

        audio.play().catch(err => {
          console.warn("Auto-play blocked or failed:", err);
          clearTimeout(fallbackTimeout);
          setIsAudioReady(true);
        });
      } catch (err) {
        console.warn("TTS failed to fetch:", err);
        clearTimeout(fallbackTimeout);
        setIsAudioReady(true);
      }
    };

    playVoice();
    return () => {
      cancelled = true; // Cancel in-flight fetch
      stopVoice();      // Stop any playing audio on cleanup
    };
  }, [currentQuestionText, isCompleted]);

  useEffect(() => {
    if (hasInitialized.current) return;
    hasInitialized.current = true;
    if (session.current_index === 0 && !session.answers.length) {
      handleNextStep("");
    }
  }, []);

  const handleNextStep = async (answer: string) => {
    setIsProcessing(true);
    try {
      const response = await axios.post(`http://localhost:8000/api/v1/sessions/${session.session_id}/next?last_answer=${encodeURIComponent(answer)}`);
      if (!sessionEnded.current) {
        setSession(response.data);
      }
    } catch (error) {
      if (!sessionEnded.current) {
        console.error("Failed to advance interview:", error);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRetry = async () => {
    stopVoice();
    setIsProcessing(true);
    try {
      const response = await axios.post(`http://localhost:8000/api/v1/sessions/${session.session_id}/retry`);
      if (!sessionEnded.current) {
        setSession(response.data);
      }
    } catch (error) {
      if (!sessionEnded.current) {
        console.error("Failed to retry question:", error);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSkip = async () => {
    stopVoice();
    setIsProcessing(true);
    try {
      const response = await axios.post(`http://localhost:8000/api/v1/sessions/${session.session_id}/skip`);
      if (!sessionEnded.current) {
        setSession(response.data);
      }
    } catch (error) {
      if (!sessionEnded.current) {
        console.error("Failed to skip question:", error);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const startStreaming = () => {
    setLiveTranscript("");
    const ws = new WebSocket(`ws://localhost:8000/api/v1/ws/stream/${session.session_id}`);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.text) setLiveTranscript(data.text);
      if (data.fillers && data.fillers.length > 0) {
        setFillerAlert(true);
        setTimeout(() => setFillerAlert(false), 800);
      }
    };

    ws.onclose = () => {
      console.log("--- STREAM: WebSocket Closed ---");
    };
  };

  const startRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    setAudioStream(stream);
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];

    startStreaming();

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        chunks.push(e.data);
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(e.data);
        }
      }
    };

    recorder.onstop = async () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }

      const finalBlob = new Blob(chunks, { type: 'audio/webm' });
      await handleTranscription(finalBlob);
      setLiveTranscript(""); // Clear live transcript after submission
      setAudioStream(null); // Clear stream

      const tracks = stream.getTracks();
      tracks.forEach(track => track.stop());
    };

    recorder.start(1000); // Send chunks every 1 second
    setMediaRecorder(recorder);
    setIsRecording(true);
  };

  const stopRecording = () => {
    mediaRecorder?.stop();
    setIsRecording(false);
  };

  const handleTranscription = async (blob: Blob) => {
    if (sessionEnded.current) return;
    setIsProcessing(true);
    const formData = new FormData();
    formData.append('file', blob, 'recording.webm');
    try {
      const transResponse = await axios.post('http://localhost:8000/api/v1/transcribe', formData, { timeout: 30000 });
      if (!sessionEnded.current) {
        await handleNextStep(transResponse.data.transcript);
      }
    } catch (error) {
      if (!sessionEnded.current) {
        console.error("Transcription failed — submitting empty answer to unblock UI:", error);
        await handleNextStep(""); // Submit empty answer so the interview can continue
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const sessionEnded = useRef(false);

  const handleEndSession = async () => {
    if (sessionEnded.current) return;
    console.log("--- SYSTEM: End Session Requested ---");

    sessionEnded.current = true;
    stopVoice();

    // Immediate cleanup
    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      try { mediaRecorder.stop(); } catch (e) {}
    }
    
    // Stop all tracks in the stream
    if (audioStream) {
      audioStream.getTracks().forEach(track => track.stop());
    }
    
    setAudioStream(null);
    setIsRecording(false);
    setIsProcessing(false);

    try {
      await axios.post(
        `http://localhost:8000/api/v1/sessions/${session.session_id}/end`,
        {},
        { timeout: 1500 } // Shorter timeout for faster exit
      );
      // No need to setSession if we're exiting, but let's do it for state consistency
      setSession(prev => prev ? { ...prev, is_completed: true, current_index: prev.questions.length } : null);
    } catch (error) {
      // Mute the "Unreachable" warning since we're forcing an exit anyway
      setSession(prev => prev ? { ...prev, is_completed: true, current_index: prev.questions.length } : null);
    }
  };

  const handleSubmitText = async () => {
    console.log("DEBUG: handleSubmitText called. Answer length:", typedAnswer.trim().length);
    if (!typedAnswer.trim() || isProcessing) {
      console.log("DEBUG: Submission blocked. isProcessing:", isProcessing, "Empty:", !typedAnswer.trim());
      return;
    }

    const answer = typedAnswer;
    setTypedAnswer("");
    setIsTyping(false);
    console.log("DEBUG: Calling handleNextStep with text answer.");
    await handleNextStep(answer);
  };

  if (isCompleted) {
    const scores = session.scores || [];
    const questions = session.questions || [];
    const answers = session.answers || [];
    const avgScore = scores.length ? Math.round(scores.reduce((acc: number, s: any) => acc + (s?.overall || 0), 0) / scores.length) : 0;
    const avgTech = scores.length ? Math.round(scores.reduce((acc: number, s: any) => acc + (s?.technical || 0), 0) / scores.length) : 0;
    const avgComm = scores.length ? Math.round(scores.reduce((acc: number, s: any) => acc + (s?.communication || 0), 0) / scores.length) : 0;

    return (
      <div className="flex flex-col items-center w-full max-w-5xl h-full overflow-y-auto pr-4 animate-studio custom-scrollbar">
        <div className="glass-panel w-full rounded-[48px] p-16 text-center mb-12 relative overflow-hidden flex-shrink-0">
          <div className="mb-10 flex flex-col items-center gap-4">
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center text-black shadow-[0_0_30px_rgba(255,255,255,0.2)]">
              <Trophy size={32} />
            </div>
            <h2 className="text-6xl font-bold text-white tracking-tighter mt-4 uppercase">Session Summary</h2>
            <p className="text-slate-500 uppercase tracking-[0.3em] text-xs font-light">Performance Analysis Complete</p>
          </div>
          
          <div className="grid grid-cols-3 gap-8 mb-12">
            <div className="p-8 rounded-[32px] bg-white/[0.02] border border-white/5">
              <p className="text-slate-500 text-[10px] uppercase tracking-widest mb-4 font-bold">Overall Quotient</p>
              <p className="text-6xl font-bold text-white tracking-tighter">{avgScore}<span className="text-2xl text-slate-600">%</span></p>
            </div>
            <div className="p-8 rounded-[32px] bg-white/[0.02] border border-white/5">
              <p className="text-slate-500 text-[10px] uppercase tracking-widest mb-4 font-bold">Technical</p>
              <p className="text-6xl font-bold text-white tracking-tighter">{avgTech}<span className="text-2xl text-slate-600">%</span></p>
            </div>
            <div className="p-8 rounded-[32px] bg-white/[0.02] border border-white/5">
              <p className="text-slate-500 text-[10px] uppercase tracking-widest mb-4 font-bold">Communication</p>
              <p className="text-6xl font-bold text-white tracking-tighter">{avgComm}<span className="text-2xl text-slate-600">%</span></p>
            </div>
          </div>

          <div className="flex gap-6 justify-center">
            <button 
              onClick={() => window.open(`http://localhost:8000/api/v1/sessions/${session.session_id}/report`, '_blank')}
              className="px-10 py-5 bg-white text-black rounded-full font-bold hover:bg-slate-200 transition-all text-sm uppercase tracking-widest shadow-[0_20px_40px_rgba(255,255,255,0.1)]"
            >
              Export Report
            </button>
            <button 
              onClick={onExit} 
              className="px-10 py-5 bg-white/5 text-white rounded-full font-bold border border-white/10 hover:bg-white/10 transition-all text-sm uppercase tracking-widest"
            >
              Return Home
            </button>
          </div>
        </div>

        <div className="w-full space-y-8 pb-12 text-left">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-[0.4em] ml-8 mb-6 text-left">Detailed Log</h3>
          {questions.map((q: any, i: number) => (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              key={i} 
              className={`glass-panel w-full rounded-[40px] p-10 ${q.is_follow_up ? 'border-white/10' : ''}`}
            >
              <div className="flex justify-between items-start mb-10 text-left">
                <div className="max-w-[80%] text-left">
                  <div className="flex items-center gap-3 mb-4">
                    <div className={`w-1.5 h-1.5 rounded-full ${q.is_follow_up ? 'bg-slate-400' : 'bg-white'}`} />
                    <p className={`text-[10px] font-bold uppercase tracking-widest ${q.is_follow_up ? 'text-slate-400' : 'text-white'}`}>
                      {q.is_follow_up ? "Deep Dive" : `Core Module`}
                    </p>
                  </div>
                  <p className="text-3xl font-bold text-white tracking-tight leading-tight mb-8 text-left">{q.question}</p>
                  
                  <div className="p-6 rounded-[32px] bg-white/[0.02] border border-white/5 text-left">
                    <p className="text-slate-500 text-[9px] font-bold uppercase mb-4 tracking-widest">Candidate Input</p>
                    <p className="text-slate-300 italic text-lg leading-relaxed">
                      "{answers[i] || "No input captured."}"
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-5xl font-bold text-white tracking-tighter">
                    {scores[i]?.overall || 0}<span className="text-lg text-slate-600">%</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-12 border-t border-white/5 pt-10 text-left">
                <div>
                  <p className="text-slate-500 text-[10px] font-bold uppercase mb-6 tracking-widest text-left">
                    Evaluation
                  </p>
                  <p className="text-slate-300 leading-relaxed text-lg border-l border-white/20 pl-6 text-left">
                    {scores[i]?.feedback || 'Processing...'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 text-[10px] font-bold uppercase mb-6 tracking-widest text-left">
                    Optimization
                  </p>
                  <ul className="space-y-4 text-left">
                    {(scores[i]?.improvement_tips || ["Analysis pending."]).map((tip: string, idx: number) => (
                      <li key={idx} className="text-slate-400 flex items-start gap-3 text-base text-left">
                        <span className="text-white mt-1.5 w-1 h-1 rounded-full bg-white flex-shrink-0" /> {tip}
                      </li>
                    ))}
                  </ul>

                  {scores[i]?.filler_stats && Object.keys(scores[i].filler_stats).length > 0 && (
                    <div className="mt-8 pt-8 border-t border-white/5 text-left">
                      <p className="text-slate-500 text-[9px] font-bold uppercase mb-4 tracking-widest">Disfluencies</p>
                      <div className="flex flex-wrap gap-3">
                        {Object.entries(scores[i].filler_stats).map(([word, count]) => (
                          <span key={word} className="px-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-white text-[10px] font-bold uppercase tracking-tighter">
                            {word} ({count as number})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="h-full w-full overflow-y-auto custom-scrollbar pb-32 md:pb-24"
    >
      <div className="fixed top-4 right-4 md:top-10 md:right-10 z-[9999]">
        <button 
          onClick={handleEndSession}
          className="px-4 py-2 md:px-6 md:py-2.5 rounded-full bg-white/5 text-slate-500 hover:bg-red-500/20 hover:text-red-400 transition-all duration-500 border border-white/5 hover:border-red-500/20 text-[9px] md:text-[11px] font-bold uppercase tracking-widest"
        >
          Terminate
        </button>
      </div>

      <div className="max-w-5xl mx-auto px-4 md:px-6 pt-4 flex flex-col items-center">
        <div className="mb-4 flex flex-col items-center gap-2 relative z-[10]">
          <div className="flex flex-col items-center gap-1">
            <span className="text-[9px] md:text-[10px] font-bold text-slate-500 uppercase tracking-[0.3em]">
              Phase {currentMainNumber} / {totalMainQuestions}
            </span>
            {isFollowUp && (
              <motion.span 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-[8px] md:text-[9px] font-bold text-white uppercase tracking-widest bg-white/10 px-3 py-1 rounded-full"
              >
                Deep Dive
              </motion.span>
            )}
          </div>
        </div>

        {/* Dynamic Orb Visualization */}
        <div className="relative w-full flex flex-col items-center justify-center py-4 md:py-6">
          <div className={`absolute w-48 h-48 md:w-64 md:h-64 rounded-full blur-[60px] md:blur-[80px] transition-all duration-500 ${fillerAlert ? 'bg-red-500/30 scale-125' : 'bg-transparent'}`}></div>

          <VoiceOrb
            state={
              isProcessing ? 'thinking' :
                isRecording ? 'listening' :
                  isPlaying ? 'speaking' : 'idle'
            }
          />

          <div className="mt-4 md:mt-8 text-center min-h-[40px] md:min-h-[60px]">
            <p className="text-white/40 font-mono tracking-[0.4em] text-[8px] md:text-[10px] uppercase">
              {isProcessing ? 'Processing' :
                isRecording ? 'Capturing' :
                  isPlaying ? 'Speaking' : 'Standby'}
            </p>
          </div>
        </div>

        <div className="glass-panel w-full rounded-[24px] md:rounded-[32px] p-4 md:p-6 mb-4 flex flex-col justify-center relative border border-white/10 shadow-2xl">
          <AnimatePresence mode="wait">
            {!isAudioReady || isProcessing ? (
              <motion.div 
                key="loading-shimmer"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-4 md:space-y-6"
              >
                <div className="h-4 md:h-6 bg-white/5 rounded-full w-3/4 mx-auto animate-pulse"></div>
                <div className="h-4 md:h-6 bg-white/5 rounded-full w-1/2 mx-auto animate-pulse"></div>
              </motion.div>
            ) : (
              <motion.p
                key="question"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-base md:text-xl text-white font-bold tracking-tight leading-relaxed px-2 md:px-8 max-w-4xl mx-auto text-center"
              >
                {currentQuestionText}
              </motion.p>
            )}
          </AnimatePresence>
        </div>

        <AnimatePresence>
          {isTyping && (
            <motion.div 
              initial={{ opacity: 0, y: 20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              className="w-full mb-4"
            >
              <div className="glass-panel rounded-[24px] md:rounded-[32px] p-2 flex flex-col gap-2 border-white/20">
                <textarea
                  value={typedAnswer}
                  onChange={(e) => setTypedAnswer(e.target.value)}
                  onFocus={stopVoice}
                  placeholder="PROMPT INPUT..."
                  className="w-full bg-transparent border-none text-white p-4 focus:ring-0 text-sm min-h-[100px] resize-none font-medium placeholder:text-white/10 uppercase tracking-[0.2em] leading-relaxed"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && e.ctrlKey) {
                      handleSubmitText();
                    }
                  }}
                />
                <div className="flex justify-end p-2 md:p-4 gap-2 md:gap-4">
                  <button 
                    onClick={() => setIsTyping(false)}
                    className="px-4 md:px-8 py-3 md:py-4 rounded-full font-bold text-slate-500 hover:text-white transition-all uppercase tracking-widest text-[10px] md:text-[11px]"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleSubmitText}
                    disabled={!typedAnswer.trim() || isProcessing}
                    className="bg-white text-black px-6 md:px-10 py-3 md:py-4 rounded-full font-bold flex items-center gap-3 transition-all disabled:opacity-30 uppercase tracking-widest text-[10px] md:text-[11px]"
                  >
                    {isProcessing ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                    Execute
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-col items-center gap-6 mt-auto w-full pb-6">
          {/* Command Strip: Integrated Controls */}
          <div className="flex flex-wrap items-center justify-center gap-4 md:gap-6">
            <button
              onClick={handleRetry}
              disabled={isProcessing || isRecording}
              className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-white/5 text-slate-500 hover:text-white hover:bg-white/10 transition-all disabled:opacity-20 border border-white/5 flex items-center justify-center"
              title="Retry Question"
            >
              <RotateCcw size={18} />
            </button>

            <div className="flex items-center gap-1.5 md:gap-2 bg-white/5 p-1 rounded-full border border-white/10">
              <button 
                onClick={() => {
                  stopVoice();
                  if (isRecording) stopRecording();
                  setIsTyping(false);
                }} 
                disabled={isProcessing}
                className={`flex items-center gap-2 px-4 md:px-6 py-2 md:py-2.5 rounded-full transition-all text-[9px] md:text-[10px] font-black uppercase tracking-widest ${!isTyping ? 'bg-white text-black' : 'text-slate-500 hover:text-white'}`}
              >
                <Mic size={12} /> <span className="hidden xs:inline">Voice</span>
              </button>
              
              <button 
                onClick={() => {
                  stopVoice();
                  if (isRecording) stopRecording();
                  setIsTyping(true);
                }} 
                disabled={isProcessing}
                className={`flex items-center gap-2 px-4 md:px-6 py-2 md:py-2.5 rounded-full transition-all text-[9px] md:text-[10px] font-black uppercase tracking-widest ${isTyping ? 'bg-white text-black' : 'text-slate-500 hover:text-white'}`}
              >
                <Keyboard size={12} /> <span className="hidden xs:inline">Text</span>
              </button>
            </div>

            <button
              onClick={handleSkip}
              disabled={isProcessing || isRecording}
              className="w-10 h-10 md:w-12 md:h-12 rounded-full bg-white/5 text-slate-500 hover:text-white hover:bg-white/10 transition-all disabled:opacity-20 border border-white/5 flex items-center justify-center"
              title="Skip Question"
            >
              <SkipForward size={18} />
            </button>

            {!isTyping && (
              <button
                onClick={() => {
                  stopVoice();
                  isRecording ? stopRecording() : startRecording();
                }}
                disabled={isProcessing}
                className={`w-12 h-12 md:w-14 md:h-14 rounded-full flex items-center justify-center transition-all shadow-2xl ${isRecording ? 'bg-red-500 text-white animate-pulse' : 'bg-white text-black hover:scale-105'}`}
              >
                {isRecording ? <MicOff size={20} md:size={24} /> : <Mic size={20} md:size={24} />}
              </button>
            )}
          </div>

          {/* Dedicated Feedback/Visualizer Area */}
          <div className="h-12 md:h-16 w-full flex items-center justify-center">
            {!isTyping && (
              <div className="animate-studio scale-75 md:scale-100">
                <AudioWaveform
                  stream={audioStream}
                  isRecording={isRecording}
                  fillerAlert={fillerAlert}
                />
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

function StatCard({ label, value, icon }: { label: string, value: any, icon: React.ReactNode }) {
  return (
    <div className="glass-panel p-6 rounded-3xl text-center flex flex-col items-center gap-2">
      <div className="mb-2">{icon}</div>
      <p className="text-xs text-slate-500 uppercase tracking-widest">{label}</p>
      <p className="text-3xl font-bold text-white">{value}</p>
    </div>
  );
}
