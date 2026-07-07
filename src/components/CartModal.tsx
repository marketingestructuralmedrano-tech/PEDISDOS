import { X, ShoppingBag, Trash2, Ghost } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { OrderItem } from '../types';
import { getFoodFallbackImage } from '../utils/imageHelper';

interface CartModalProps {
  isOpen: boolean;
  cartItems: OrderItem[];
  cartImages: Record<string, string>; // Maps productId/itemId to image url
  cartVariants: Record<string, string>; // Maps item unique key to variant name
  cartExtrasText: Record<string, string>; // Maps item unique key to extras description
  onClose: () => void;
  onRemoveItem: (index: number) => void;
  onCheckout: () => void;
}

export default function CartModal({
  isOpen,
  cartItems,
  cartImages,
  cartVariants,
  cartExtrasText,
  onClose,
  onRemoveItem,
  onCheckout
}: CartModalProps) {
  const subtotal = cartItems.reduce((sum, item) => sum + item.totalPrice, 0);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[80] flex justify-end">
          {/* Backdrop */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
          />
          
          {/* Drawer Box */}
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="bg-brand-dark w-full md:w-[400px] h-[100dvh] shadow-2xl relative z-10 flex flex-col border-l border-white/10"
          >
            {/* Header */}
            <div className="p-5 sm:p-6 border-b border-white/10 flex justify-between items-center bg-brand-card relative overflow-hidden flex-shrink-0">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-brand-primary to-orange-500" />
              <h2 className="text-xl sm:text-2xl font-display font-black text-white flex items-center">
                <ShoppingBag size={20} className="text-brand-primary mr-2 sm:mr-3" /> Tu Orden
              </h2>
              <button 
                onClick={onClose} 
                className="w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-full bg-white/5 text-gray-400 hover:text-white active:scale-95 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            
            {/* Items List Area */}
            <div className="flex-grow overflow-y-auto overscroll-contain p-4 sm:p-6 no-scrollbar bg-brand-dark">
              {cartItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-white/20 mt-20 px-4">
                  <Ghost size={48} className="mb-4 sm:mb-6 animate-pulse" />
                  <p className="font-display font-bold text-lg sm:text-xl uppercase tracking-widest text-center text-gray-400">
                    Tu corona está vacía
                  </p>
                  <p className="text-xs sm:text-sm font-light mt-2 text-center max-w-[200px] text-gray-500">
                    Agrega deliciosos snacks para comenzar.
                  </p>
                </div>
              ) : (
                cartItems.map((item, index) => {
                  const itemImg = cartImages[item.productId] || getFoodFallbackImage(item.name);
                  
                  return (
                    <motion.div 
                      key={index}
                      initial={{ opacity: 0, x: 20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.3, delay: index * 0.05 }}
                      className="flex items-center gap-3 sm:gap-4 bg-white/5 border border-white/5 rounded-xl sm:rounded-2xl p-2.5 sm:p-3 mb-3 sm:mb-4 relative overflow-hidden group bg-brand-card"
                    >
                      <img 
                        src={itemImg} 
                        alt={item.name} 
                        className="w-16 h-16 sm:w-20 sm:h-20 rounded-lg sm:rounded-xl object-cover shadow-md flex-shrink-0 bg-white/5"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getFoodFallbackImage(item.name);
                        }}
                      />
                      
                      <div className="flex-grow pr-8 overflow-hidden">
                        <h4 className="font-bold text-xs sm:text-sm text-white leading-tight break-words">
                          {item.name}
                        </h4>
                        
                        {item.variant && (
                          <p className="text-[10px] sm:text-[11px] text-brand-primary font-bold uppercase mt-1 break-words">
                            {item.variant}
                          </p>
                        )}
                        
                        {item.extras && item.extras.length > 0 && (
                          <p className="text-[10px] sm:text-xs text-gray-400 mt-1 flex items-start break-words">
                            <span className="text-brand-primary mr-1">+</span> 
                            <span>{item.extras.join(', ')}</span>
                          </p>
                        )}
                        
                        <div className="flex justify-between items-center mt-2 sm:mt-3">
                          <span className="text-[10px] sm:text-xs font-bold bg-black/50 px-1.5 py-0.5 sm:px-2 sm:py-1 rounded text-gray-300 border border-white/10">
                            x{item.qty}
                          </span>
                          <span className="font-black text-brand-primary text-base sm:text-lg">
                            ${item.totalPrice}
                          </span>
                        </div>
                      </div>
                      
                      {/* Trash Button */}
                      <button 
                        onClick={() => onRemoveItem(index)} 
                        className="absolute top-1/2 -translate-y-1/2 right-2 sm:right-3 w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-full bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                        title="Eliminar de la orden"
                      >
                        <Trash2 size={12} />
                      </button>
                    </motion.div>
                  );
                })
              )}
            </div>

            {/* Footer Summary */}
            <div className="p-5 sm:p-6 border-t border-white/10 bg-brand-card shadow-[0_-10px_30px_rgba(0,0,0,0.5)] flex-shrink-0">
              <div className="flex justify-between items-center mb-4 sm:mb-6">
                <span className="text-gray-400 font-medium text-sm sm:text-base">Subtotal a pagar</span>
                <span className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  ${subtotal}
                </span>
              </div>
              <button 
                id="btn-cart-checkout"
                onClick={onCheckout} 
                disabled={cartItems.length === 0}
                className="w-full btn-premium text-white font-bold py-3 sm:py-4 rounded-xl sm:rounded-2xl transition active:scale-95 shadow-[0_10px_20px_rgba(245,158,11,0.3)] disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed flex justify-center items-center gap-2 text-base sm:text-lg cursor-pointer"
              >
                Ir a Pagar
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
