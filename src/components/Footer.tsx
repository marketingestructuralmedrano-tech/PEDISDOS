import { Facebook, Instagram, Music2 } from 'lucide-react';

interface FooterProps {
  logo: string;
  brandName: string;
  subtitle: string;
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  hideAdminButton?: boolean;
}

export default function Footer({ logo, brandName, subtitle, facebook, instagram, tiktok, hideAdminButton = false }: FooterProps) {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-brand-card py-12 sm:py-16 border-t border-white/5 relative z-10 overflow-hidden w-full">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-[800px] h-[1px] bg-gradient-to-r from-transparent via-brand-primary to-transparent opacity-30" />
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[300px] h-[300px] bg-brand-primary rounded-full blur-[150px] opacity-10 pointer-events-none" />
      
      <div className="max-w-7xl mx-auto px-4 text-center relative z-10">
        <img 
          src={logo || 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg'} 
          alt="Logo" 
          className="h-16 w-16 sm:h-20 sm:w-20 mx-auto rounded-full object-cover border-2 border-white/10 mb-4 sm:mb-6 shadow-2xl"
        />
        
        <h2 className="text-2xl sm:text-3xl font-display font-black text-white mb-2 uppercase tracking-widest">
          {brandName || 'El Rey'}
        </h2>
        
        <p className="text-brand-primary tracking-[0.2em] text-xs sm:text-sm uppercase mb-6">
          {subtitle || 'De los Snacks'}
        </p>

        {/* Redes Sociales */}
        {(facebook || instagram || tiktok) && (
          <div className="flex justify-center items-center gap-4 sm:gap-6 mb-8">
            {facebook && (
              <a 
                href={facebook.startsWith('http') ? facebook : `https://${facebook}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-brand-primary hover:border-brand-primary/40 transition-all hover:scale-110 shadow-lg"
                id="footer-facebook-link"
              >
                <Facebook size={18} />
              </a>
            )}
            {instagram && (
              <a 
                href={instagram.startsWith('http') ? instagram : `https://${instagram}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-brand-primary hover:border-brand-primary/40 transition-all hover:scale-110 shadow-lg"
                id="footer-instagram-link"
              >
                <Instagram size={18} />
              </a>
            )}
            {tiktok && (
              <a 
                href={tiktok.startsWith('http') ? tiktok : `https://${tiktok}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-gray-400 hover:text-brand-primary hover:border-brand-primary/40 transition-all hover:scale-110 shadow-lg"
                id="footer-tiktok-link"
              >
                <Music2 size={18} />
              </a>
            )}
          </div>
        )}
        
        {/* Acceso a Personal / Sistema */}
        {!hideAdminButton && (
          <div className="flex justify-center items-center gap-3 my-6">
            <a
              href="#admin"
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-gray-300 hover:text-white transition flex items-center gap-1.5 uppercase cursor-pointer"
            >
              👑 Panel Administrador
            </a>
            <a
              href="#pos"
              className="px-4 py-2 rounded-xl bg-brand-primary/10 hover:bg-brand-primary/20 border border-brand-primary/30 text-xs font-bold text-brand-primary transition flex items-center gap-1.5 uppercase cursor-pointer"
            >
              💳 Comandero POS (Cajeros)
            </a>
          </div>
        )}

        <p className="text-[10px] sm:text-xs text-gray-600 uppercase tracking-wider">
          © {currentYear} {brandName || 'El Rey de los Snacks'}. Todos los derechos reservados.
        </p>

        <div className="mt-8 p-5 rounded-2xl bg-white/[0.02] border border-white/5 inline-block max-w-sm sm:max-w-md w-full">
          <p className="text-xs sm:text-sm font-black text-brand-primary uppercase tracking-wider">
            ¿Quieres un menú digital como este?
          </p>
          <p className="text-sm text-white font-bold mt-1.5">
            ¡Mándame mensaje! WhatsApp: <span className="font-mono text-brand-primary text-base">5586359777</span>
          </p>
          <div className="h-[1px] bg-white/5 my-2.5" />
          <p className="text-[10px] text-gray-400 font-mono tracking-widest font-black uppercase">
            MARKETING QUE FUNCIONA
          </p>
        </div>
      </div>
    </footer>
  );
}
