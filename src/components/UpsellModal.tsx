import { Martini, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface UpsellModalProps {
  isOpen: boolean;
  onAccept: () => void;
  onSkip: () => void;
}

export default function UpsellModal({ isOpen, onAccept, onSkip }: UpsellModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[85] flex justify-center items-center p-4">
          {/* Backdrop */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/90 backdrop-blur-xl transition-opacity"
          />
          
          {/* Box Content */}
          <motion.div 
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.95 }}
            className="bg-brand-card w-full max-w-md rounded-[2rem] shadow-[0_20px_50px_rgba(245,158,11,0.2)] relative z-10 flex flex-col border border-brand-primary/30 overflow-hidden text-center max-h-[90dvh]"
          >
            <div className="relative h-40 sm:h-48 w-full flex-shrink-0">
              <img 
                src="https://images.unsplash.com/photo-1572490122747-3968b75cc699?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80" 
                className="w-full h-full object-cover"
                alt="Refrescos y malteadas premium"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-brand-card via-brand-card/50 to-transparent" />
              <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 w-12 h-12 sm:w-16 sm:h-16 bg-brand-dark border-2 border-brand-primary rounded-full flex items-center justify-center shadow-lg">
                <Martini size={24} className="text-brand-primary animate-bounce" />
              </div>
            </div>
            
            <div className="p-6 sm:p-8 pt-8 sm:pt-10 overflow-y-auto no-scrollbar">
              <h2 className="text-2xl sm:text-3xl font-display font-black text-white mb-2 sm:mb-3">
                ¿Sed de la <span className="text-brand-primary">buena?</span>
              </h2>
              <p className="text-gray-300 text-xs sm:text-sm mb-6 sm:mb-8 leading-relaxed">
                Te estás perdiendo de acompañar tus snacks con uno de nuestros famosos Frappés o una refrescante Soda.
              </p>
              
              <div className="space-y-3 sm:space-y-4">
                <button 
                  id="btn-upsell-accept"
                  onClick={onAccept} 
                  className="w-full btn-premium text-white font-bold py-3.5 sm:py-4 rounded-xl transition shadow-lg active:scale-95 flex justify-center items-center gap-2 text-sm sm:text-base min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark"
                >
                  <Plus size={16} className="stroke-[3]" /> Sí, pedir bebida
                </button>
                <button 
                  id="btn-upsell-skip"
                  onClick={onSkip} 
                  className="w-full bg-white/5 hover:bg-white/10 border border-white/10 text-gray-400 active:scale-95 font-semibold py-3.5 sm:py-4 rounded-xl transition text-sm sm:text-base min-h-[44px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-dark"
                >
                  No gracias, omitir y pagar
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
