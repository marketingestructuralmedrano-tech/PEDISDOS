import { Volume2, VolumeX, ShoppingBag, Settings } from 'lucide-react';
import { motion } from 'motion/react';

interface NavbarProps {
  logo: string;
  brandName: string;
  subtitle: string;
  isMuted: boolean;
  cartCount: number;
  hideAdminButton?: boolean;
  onToggleAudio: () => void;
  onOpenCart: () => void;
  onOpenAdmin: () => void;
  onLogoClick?: () => void;
}

export default function Navbar({
  logo,
  brandName,
  subtitle,
  isMuted,
  cartCount,
  hideAdminButton = false,
  onToggleAudio,
  onOpenCart,
  onOpenAdmin,
  onLogoClick
}: NavbarProps) {
  return (
    <nav className="fixed w-full z-40 glass-nav top-0 transition-all duration-300">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16 sm:h-20">
          {/* Logo & Brand Name */}
          <div 
            onClick={onLogoClick}
            className="flex-shrink-0 flex items-center cursor-pointer transform hover:scale-105 transition"
          >
            <img 
              src={logo || 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg'} 
              alt="Logo El Rey" 
              className="h-10 w-10 sm:h-12 sm:w-12 rounded-full object-cover border-2 border-brand-primary shadow-[0_0_15px_rgba(245,158,11,0.4)]"
            />
            <div className="ml-3 hidden sm:block">
              <span className="block font-display font-black text-lg tracking-wider leading-none text-white uppercase">
                {brandName || 'EL REY'}
              </span>
              <span className="block text-brand-primary text-[10px] uppercase tracking-widest leading-none mt-1">
                {subtitle || 'Snacks'}
              </span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center space-x-3 sm:space-x-4">
            {/* System / Admin Button */}
            {!hideAdminButton && (
              <button
                id="btn-nav-admin"
                onClick={onOpenAdmin}
                className="relative px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-full bg-white/5 hover:bg-brand-primary/20 border border-white/10 hover:border-brand-primary/40 text-gray-300 hover:text-white transition flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider cursor-pointer"
                title="Panel de Administración y Sistema POS"
              >
                <Settings size={16} className="text-brand-primary" />
                <span className="hidden md:inline">Acceso Sistema</span>
              </button>
            )}

            {/* Audio Toggle */}
            <button 
              id="btn-nav-audio"
              onClick={onToggleAudio} 
              className="relative w-11 h-11 flex items-center justify-center rounded-full bg-white/5 border border-white/10 hover:bg-brand-primary/20 hover:border-brand-primary active:scale-95 transition group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark"
              title={isMuted ? "Activar audio" : "Silenciar audio"}
            >
              {isMuted ? (
                <VolumeX size={18} className="text-gray-500 transition-transform group-hover:scale-110" />
              ) : (
                <>
                  <Volume2 size={18} className="text-brand-primary transition-transform group-hover:scale-110" />
                  <span className="absolute -inset-1 rounded-full border border-brand-primary/50 animate-ping opacity-50 pointer-events-none" />
                </>
              )}
            </button>

            {/* Cart Button */}
            <button 
              id="btn-nav-cart"
              onClick={onOpenCart} 
              className="relative w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full btn-premium shadow-lg hover:shadow-brand-primary/50 active:scale-95 transition transform hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark"
              title="Ver carrito de compra"
            >
              <ShoppingBag size={18} className="text-white" />
              
              {cartCount > 0 && (
                <motion.span 
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute -top-1 -right-1 bg-white text-brand-dark text-[10px] sm:text-xs font-black rounded-full h-5 w-5 sm:h-6 sm:w-6 flex items-center justify-center shadow-md border-2 border-brand-primary"
                >
                  {cartCount}
                </motion.span>
              )}
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
