import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Play, Headphones } from 'lucide-react';

interface SplashScreenProps {
  logo: string;
  title: string;
  subtitle: string;
  audioUrl: string;
  onEnter: (playAudio: boolean) => void;
}

export default function SplashScreen({ logo, title, subtitle, audioUrl, onEnter }: SplashScreenProps) {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(false);
    }, 1200);
    return () => clearTimeout(timer);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.1 }}
      transition={{ duration: 0.8, ease: [0.65, 0, 0.35, 1] }}
      className="fixed inset-0 z-[100] bg-brand-dark flex flex-col items-center justify-center overflow-hidden h-[100dvh]"
    >
      {/* Background Banner Kenburns */}
      <div 
        className="absolute inset-0 opacity-20 bg-cover bg-center animate-kenburns"
        style={{ backgroundImage: "url('https://images.unsplash.com/photo-1610440042657-612c34d95e9f?ixlib=rb-1.2.1&auto=format&fit=crop&w=1950&q=80')" }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-brand-dark/80 to-transparent" />

      {!loading && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="relative z-10 text-center flex flex-col items-center px-4 w-full"
        >
          {/* Logo with pulsing glow */}
          <div className="relative animate-float mb-6">
            <img 
              src={logo || 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg'} 
              alt="Logo" 
              className="h-32 w-32 md:h-40 md:w-40 rounded-full border-4 border-brand-primary shadow-[0_0_40px_rgba(245,158,11,0.6)] object-cover"
            />
            <div className="absolute -inset-2 rounded-full border border-brand-primary/30 animate-ping" />
          </div>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-display font-black text-white uppercase tracking-widest mb-2 w-full text-center">
            {title || 'El Rey'}
          </h1>
          <h2 className="text-lg sm:text-xl md:text-2xl text-brand-primary tracking-[0.2em] mb-10 font-light text-center">
            {subtitle || 'De los Snacks'}
          </h2>

          <button
            id="btn-splash-enter"
            onClick={() => onEnter(true)}
            className="btn-premium text-white font-bold py-4 px-8 sm:px-10 rounded-full text-base sm:text-lg shadow-[0_10px_30px_rgba(245,158,11,0.4)] flex items-center transition-transform active:scale-95 w-[90%] sm:w-auto justify-center cursor-pointer"
          >
            <Play size={18} className="mr-3 fill-current" /> Entrar al Menú
          </button>
          
          <p className="text-gray-500 text-xs mt-6 flex items-center justify-center">
            <Headphones size={14} className="mr-2" /> Experiencia con sonido activado
          </p>
        </motion.div>
      )}
    </motion.div>
  );
}
