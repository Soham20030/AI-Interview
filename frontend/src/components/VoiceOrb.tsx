import React from 'react';
import { motion } from 'framer-motion';

interface VoiceOrbProps {
  state: 'idle' | 'thinking' | 'speaking' | 'listening';
}

export const VoiceOrb: React.FC<VoiceOrbProps> = ({ state }) => {
  const getGlowColor = () => {
    switch (state) {
      case 'thinking': return 'rgba(139, 92, 246, 0.6)'; // Purple
      case 'speaking': return 'rgba(34, 211, 238, 0.6)'; // Cyan
      case 'listening': return 'rgba(239, 68, 68, 0.6)'; // Red/Pink
      default: return 'rgba(99, 102, 241, 0.4)'; // Indigo
    }
  };

  return (
    <div className="relative flex items-center justify-center w-48 h-48">
      {/* Outer Glow Ring */}
      <motion.div
        animate={{
          scale: [1, 1.2, 1],
          opacity: [0.3, 0.5, 0.3],
        }}
        transition={{
          duration: 3,
          repeat: Infinity,
          ease: "easeInOut"
        }}
        className="absolute inset-0 rounded-full blur-2xl"
        style={{ backgroundColor: getGlowColor() }}
      />

      {/* Primary Orb Body */}
      <motion.div
        animate={state === 'thinking' ? {
          rotate: 360,
          scale: [1, 1.05, 1],
        } : state === 'speaking' ? {
          scale: [1, 1.1, 1],
        } : {}}
        transition={{
          duration: state === 'thinking' ? 10 : 2,
          repeat: Infinity,
          ease: "linear"
        }}
        className="relative w-32 h-32 rounded-full overflow-hidden shadow-2xl"
      >
        {/* Glassmorphism layers */}
        <div className="absolute inset-0 bg-gradient-to-tr from-slate-900/80 via-slate-800/40 to-slate-700/20 backdrop-blur-xl border border-white/10" />
        
        {/* Swirling Inner Gradients */}
        <motion.div
          animate={{
            x: ['-50%', '50%', '-50%'],
            y: ['-20%', '20%', '-20%'],
          }}
          transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
          className="absolute inset-0 opacity-40 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 blur-2xl rounded-full"
        />

        {/* Highlight Reflection */}
        <div className="absolute top-2 left-4 w-8 h-4 bg-white/20 blur-md rounded-[50%] rotate-[-15deg]" />
      </motion.div>

      {/* Pulse Rings (Only when speaking/listening) */}
      {(state === 'speaking' || state === 'listening') && (
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1.5, opacity: [0, 0.5, 0] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          className="absolute w-32 h-32 border-2 border-white/20 rounded-full"
        />
      )}
    </div>
  );
};
