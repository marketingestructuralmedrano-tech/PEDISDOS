import { ArrowDown, Flame } from 'lucide-react';
import { Banner } from '../types';

interface HeroProps {
  title: string;
  subtitle: string;
  backgroundImage?: string;
  banners?: Banner[];
  onScrollToMenu: () => void;
}

export default function Hero({ title, subtitle, backgroundImage, banners, onScrollToMenu }: HeroProps) {
  // Use active banner if available, otherwise default background
  const activeBanner = banners && banners.find(b => b.active);
  const heroBg = activeBanner?.img || backgroundImage || 'https://images.unsplash.com/photo-1550547660-d9450f859349?ixlib=rb-1.2.1&auto=format&fit=crop&w=1950&q=80';
  const heroTitle = activeBanner?.title || title || 'Sabor Supremo';
  const heroSubtitle = activeBanner?.subtitle || subtitle || 'La experiencia gastronómica urbana más brutal de Neza. Calidad que se saborea.';

  return (
    <div className="relative pt-20 pb-20 sm:pb-32 flex content-center items-center justify-center overflow-hidden" style={{ minHeight: 'max(75dvh, 500px)' }}>
      {/* Background with Kenburns Effect */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        <div 
          className="w-full h-full bg-center bg-cover animate-kenburns opacity-60 transition-all duration-1000" 
          style={{ backgroundImage: `url('${heroBg}')` }}
        />
      </div>
      
      {/* Gradients */}
      <div className="absolute inset-0 z-1 bg-gradient-to-b from-brand-dark/80 via-transparent to-brand-dark" />
      <div className="absolute inset-0 z-1 bg-gradient-to-r from-brand-dark/90 via-brand-dark/40 to-brand-dark/90" />

      <div className="container relative z-10 mx-auto px-4 text-center flex flex-col items-center">
        <div className="inline-block mb-4 px-4 py-1.5 rounded-full border border-brand-primary/30 bg-brand-primary/10 backdrop-blur-sm">
          <span className="text-brand-primary text-[10px] sm:text-xs font-bold tracking-widest uppercase flex items-center gap-1.5 justify-center">
            <Flame size={12} className="text-brand-primary animate-pulse" /> Recién Preparado
          </span>
        </div>
        
        <h1 className="font-display font-black text-5xl sm:text-6xl md:text-7xl lg:text-8xl text-white uppercase tracking-tighter mb-4 leading-none w-full break-words">
          {heroTitle.includes(' ') ? (
            <>
              {heroTitle.substring(0, heroTitle.indexOf(' '))} <br className="md:hidden" />
              <span className="text-gradient">{heroTitle.substring(heroTitle.indexOf(' '))}</span>
            </>
          ) : (
            <span className="text-gradient">{heroTitle}</span>
          )}
        </h1>
        
        <p className="text-base sm:text-lg md:text-2xl text-gray-300 mb-8 sm:mb-10 font-light max-w-2xl mx-auto px-2 leading-relaxed">
          {heroSubtitle}
        </p>
        
        <button 
          id="btn-hero-scroll"
          onClick={onScrollToMenu} 
          className="btn-premium text-white font-bold py-3.5 sm:py-4 px-8 sm:px-10 rounded-full text-base sm:text-lg shadow-[0_10px_30px_rgba(245,158,11,0.4)] flex items-center justify-center min-h-[44px] transition-transform hover:scale-105 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark"
        >
          Ver Menú <ArrowDown size={18} className="ml-3 animate-bounce text-white" />
        </button>
      </div>
    </div>
  );
}
