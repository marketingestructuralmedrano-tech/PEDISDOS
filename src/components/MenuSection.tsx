import { useState } from 'react';
import { Plus, X, Check, Minus, Search, Sparkles, Flame, Tag, ChevronLeft, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Category, Product, ProductVariant, ProductExtra } from '../types';
import { getFoodFallbackImage } from '../utils/imageHelper';

interface MenuSectionProps {
  categories: Category[];
  products: Product[];
  onAddToCart: (product: Product, variant: ProductVariant | null, extras: ProductExtra[], qty: number) => void;
  activeCategory?: string;
  onCategoryChange?: (categoryName: string) => void;
}

export default function MenuSection({ 
  categories, 
  products, 
  onAddToCart,
  activeCategory,
  onCategoryChange
}: MenuSectionProps) {
  const [localCategory, setLocalCategory] = useState<string>('Todos');
  const currentCategory = activeCategory !== undefined ? activeCategory : localCategory;
  const setCurrentCategory = onCategoryChange !== undefined ? onCategoryChange : setLocalCategory;
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  
  // Search and Tag filters
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeTag, setActiveTag] = useState<'mas_vendido' | 'nuevo' | 'promocion' | null>(null);

  // Modal states
  const [activeVariant, setActiveVariant] = useState<number>(0);
  const [selectedExtras, setSelectedExtras] = useState<ProductExtra[]>([]);
  const [qty, setQty] = useState<number>(1);
  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);

  // Active categories list (only active ones)
  const activeCategories = categories.filter(c => c.active);
  const categoriesList = ['Todos', ...activeCategories.map(c => c.name)];

  // Filter products by category, active status, search query, and tags
  const filteredProducts = products.filter(p => {
    // Exclude hidden products
    if (p.status === 'oculto') return false;

    // Filter by Category
    if (currentCategory !== 'Todos') {
      const cat = categories.find(c => c.name === currentCategory);
      if (!cat || p.categoryId !== cat.id) return false;
    }

    // Filter by Search Query
    if (searchQuery.trim() !== '') {
      const query = searchQuery.toLowerCase().trim();
      const nameMatch = p.name?.toLowerCase().includes(query);
      const descMatch = p.desc?.toLowerCase().includes(query);
      if (!nameMatch && !descMatch) return false;
    }

    // Filter by Quick Tags
    if (activeTag) {
      if (!p.tags || !p.tags.includes(activeTag)) return false;
    }

    return true;
  });

  const openModal = (product: Product) => {
    setSelectedProduct(product);
    setActiveVariant(0);
    setSelectedExtras([]);
    setQty(1);
    setActiveImageIndex(0);
  };

  const closeModal = () => {
    setSelectedProduct(null);
  };

  const toggleExtra = (extra: ProductExtra, isChecked: boolean) => {
    if (isChecked) {
      setSelectedExtras([...selectedExtras, extra]);
    } else {
      setSelectedExtras(selectedExtras.filter(e => e.name !== extra.name));
    }
  };

  const getBasePrice = () => {
    if (!selectedProduct) return 0;
    if (selectedProduct.variants && selectedProduct.variants.length > 0) {
      return selectedProduct.variants[activeVariant].price;
    }
    return selectedProduct.price;
  };

  const getUnitPrice = () => {
    let unit = getBasePrice();
    selectedExtras.forEach(e => unit += e.price);
    return unit;
  };

  const handleAddClick = () => {
    if (!selectedProduct) return;
    const variant = selectedProduct.variants && selectedProduct.variants.length > 0 
      ? selectedProduct.variants[activeVariant] 
      : null;
    onAddToCart(selectedProduct, variant, selectedExtras, qty);
    closeModal();
  };

  return (
    <section id="menu-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 mb-20 -mt-5 sm:-mt-10">
      
      {/* Category selector & Search bar & Tags chips (all within sticky container) */}
      <div className="sticky top-[60px] sm:top-20 z-30 py-3 sm:py-4 mb-6 sm:mb-8 -mx-4 px-4 sm:mx-0 sm:px-0 backdrop-blur-xl bg-brand-dark/80 border-b border-white/5 shadow-lg shadow-black/20 flex flex-col gap-3 sm:gap-4 rounded-b-2xl sm:rounded-none">
        
        {/* Buscador de productos */}
        <div className="relative w-full max-w-lg">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="¿Qué se te antoja hoy? Buscar..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white/5 border border-white/10 rounded-full pl-11 pr-10 py-2.5 text-xs sm:text-sm text-white placeholder-gray-400 focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/30 transition-all font-sans"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white p-1 rounded-full hover:bg-white/10 transition cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {/* Categorías horizontal scroller */}
        <div className="flex overflow-x-auto no-scrollbar gap-2 sm:gap-3 pb-1 snap-x snap-mandatory touch-pan-x">
          {categoriesList.map((cat, index) => {
            const isSelected = cat === currentCategory;
            return (
              <button
                key={index}
                onClick={() => setCurrentCategory(cat)}
                className={`whitespace-nowrap px-4 sm:px-6 py-2 sm:py-2.5 rounded-full snap-center text-xs sm:text-sm font-bold tracking-wide transition-all duration-300 border backdrop-blur-md flex-shrink-0 cursor-pointer ${
                  isSelected
                    ? "bg-brand-primary text-brand-dark border-brand-primary shadow-[0_0_15px_rgba(245,158,11,0.5)] transform scale-105 font-black"
                    : "bg-white/5 text-gray-300 border-white/10 hover:border-brand-primary/50 hover:text-brand-primary hover:bg-white/10"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Filtros rápidos por etiqueta */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'mas_vendido', label: '🔥 Más vendidos' },
            { id: 'nuevo', label: '✨ Nuevos' },
            { id: 'promocion', label: '🏷️ Promociones' }
          ].map((chip) => {
            const isSelected = activeTag === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveTag(activeTag === chip.id ? null : (chip.id as any))}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-brand-primary text-brand-dark border-brand-primary font-black shadow-[0_2px_10px_rgba(245,158,11,0.3)]'
                    : 'bg-white/5 text-gray-400 border-white/10 hover:border-white/20 hover:text-white'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Products Grid */}
      {filteredProducts.length > 0 ? (
        <motion.div layout className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6 md:gap-8">
          <AnimatePresence mode="popLayout">
            {filteredProducts.map((product, index) => {
              const displayPrice = product.price > 0 ? product.price : (product.variants?.[0]?.price || 0);
              const priceText = product.variants && product.variants.length > 0 ? `Desde $${displayPrice}` : `$${displayPrice}`;
              
              // Find Category Info
              const catInfo = categories.find(c => c.id === product.categoryId);

              return (
                <motion.div
                  key={product.id}
                  layout
                  initial={{ opacity: 0, scale: 0.9, y: 15 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 15 }}
                  transition={{ duration: 0.35 }}
                  onClick={() => openModal(product)}
                  className="glass-card rounded-2xl sm:rounded-[2rem] overflow-hidden flex flex-col group cursor-pointer w-full h-full relative"
                >
                {/* Image Section */}
                <div className="h-48 sm:h-56 overflow-hidden relative flex-shrink-0 bg-white/5">
                  <div className="absolute inset-0 bg-brand-dark/20 group-hover:bg-transparent transition duration-500 z-10" />
                  <img 
                    src={product.img || getFoodFallbackImage(product.name, product.categoryId)} 
                    alt={product.name} 
                    className="w-full h-full object-cover transition duration-700 transform group-hover:scale-110"
                    onError={(e) => {
                      e.currentTarget.onerror = null; // Prevent infinite loops
                      e.currentTarget.src = getFoodFallbackImage(product.name, product.categoryId);
                    }}
                  />
                  
                  {/* Category Badge */}
                  {catInfo && (
                    <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20 bg-black/60 backdrop-blur-md text-[8px] sm:text-[10px] uppercase font-black tracking-widest px-2 py-1 sm:px-3 sm:py-1.5 rounded-full border border-white/10 text-white shadow-lg">
                      {catInfo.name}
                    </div>
                  )}

                  {/* State/Tags badges */}
                  {product.tags && product.tags.length > 0 && (
                    <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 flex flex-col gap-1">
                      {product.tags.map((tag, tIdx) => {
                        if (tag === 'disponible' || tag === 'agotado') return null;
                        const label = tag === 'mas_vendido' ? 'MÁS VENDIDO' : tag.toUpperCase();
                        return (
                          <span key={tIdx} className="bg-brand-primary text-brand-dark font-black text-[7px] sm:text-[9px] px-2 py-0.5 rounded-md shadow-md tracking-wider">
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Text Info */}
                <div className="p-4 sm:p-6 flex flex-col flex-grow relative">
                  {/* Float Add Button */}
                  <div className="absolute -top-5 right-4 sm:-top-6 sm:right-6 z-20">
                    <div className="bg-brand-primary text-brand-dark rounded-full w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center transition-transform duration-300 transform group-hover:scale-110 group-hover:rotate-90 shadow-[0_10px_20px_rgba(245,158,11,0.4)]">
                      <Plus size={20} className="stroke-[3]" />
                    </div>
                  </div>

                  <h3 className="font-display font-black text-xl sm:text-2xl mb-1.5 sm:mb-2 text-white group-hover:text-brand-primary transition-colors leading-tight pr-8 sm:pr-10 break-words">
                    {product.name}
                  </h3>
                  
                  <p className="text-gray-400 text-xs sm:text-sm mb-4 sm:mb-6 flex-grow line-clamp-2 leading-relaxed">
                    {product.desc}
                  </p>

                  <div className="mt-auto pt-3 sm:pt-4 border-t border-white/5 flex items-center justify-between">
                    <span className="text-base sm:text-xl font-bold text-white bg-white/5 px-3 py-1 sm:px-4 sm:py-1.5 rounded-xl border border-white/5 inline-block">
                      {priceText}
                    </span>
                    
                    {product.status === 'agotado' && (
                      <span className="text-[10px] sm:text-xs font-bold text-red-500 bg-red-500/10 px-2 py-1 rounded-lg border border-red-500/20">
                        AGOTADO
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
          </AnimatePresence>
        </motion.div>
      ) : (
        <div className="glass-card rounded-[2rem] p-10 text-center max-w-md mx-auto space-y-5 border border-white/5 animate-fadeIn my-12">
          <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-full flex items-center justify-center mx-auto text-brand-primary shadow-[0_0_20px_rgba(245,158,11,0.1)]">
            <Search size={24} />
          </div>
          <div className="space-y-1">
            <h4 className="text-base font-black text-white uppercase tracking-wider">No se encontraron snacks</h4>
            <p className="text-xs text-gray-400 leading-relaxed font-sans">
              No encontramos productos que coincidan con tu búsqueda o filtros seleccionados en este momento.
            </p>
          </div>
          <button
            onClick={() => {
              setSearchQuery('');
              setActiveTag(null);
              setCurrentCategory('Todos');
            }}
            className="bg-brand-primary text-brand-dark font-black text-xs uppercase tracking-wider px-6 py-3 rounded-xl hover:scale-105 active:scale-95 transition-all cursor-pointer shadow-[0_4px_12px_rgba(245,158,11,0.2)]"
          >
            Limpiar Filtros
          </button>
        </div>
      )}

      {/* ========================================== */}
      {/* PRODUCT DETAIL MODAL (MODAL PRODUCTO) */}
      {/* ========================================== */}
      <AnimatePresence>
        {selectedProduct && (
          <div className="fixed inset-0 z-[70] flex justify-center items-end sm:items-center">
            {/* Backdrop */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeModal}
              className="fixed inset-0 bg-black/80 backdrop-blur-md transition-opacity"
            />
            
            {/* Modal Box */}
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 180 }}
              className="bg-brand-card w-full sm:w-[95%] max-w-lg rounded-t-[2rem] sm:rounded-3xl shadow-2xl relative z-10 max-h-[90dvh] flex flex-col border border-white/10"
            >
              {(() => {
                const productImages = [
                  selectedProduct.img,
                  ...(selectedProduct.gallery || [])
                ].filter(Boolean) as string[];
                
                const displayImages = productImages.length > 0
                  ? productImages
                  : [getFoodFallbackImage(selectedProduct.name, selectedProduct.categoryId)];

                return (
                  <>
                    <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto mt-3 mb-2 sm:hidden flex-shrink-0" />
                    
                    <button 
                      onClick={closeModal} 
                      className="absolute top-4 right-4 z-30 bg-black/50 backdrop-blur-md text-white rounded-full w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center hover:bg-brand-primary hover:text-brand-dark transition border border-white/10 cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                    
                    {/* Product Image Gallery */}
                    <div className="relative h-48 sm:h-64 w-full sm:rounded-t-3xl overflow-hidden flex-shrink-0 bg-white/5">
                      <img 
                        src={displayImages[activeImageIndex]} 
                        alt={selectedProduct.name} 
                        className="w-full h-full object-cover transition-all duration-350"
                        onError={(e) => {
                          e.currentTarget.onerror = null; // Prevent infinite loops
                          e.currentTarget.src = getFoodFallbackImage(selectedProduct!.name, selectedProduct!.categoryId);
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-brand-card via-transparent to-transparent" />

                      {/* Navigation arrows if >1 image */}
                      {displayImages.length > 1 && (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveImageIndex((prev) => (prev === 0 ? displayImages.length - 1 : prev - 1))}
                            className="absolute left-3 top-1/2 -translate-y-1/2 z-20 bg-black/60 hover:bg-brand-primary hover:text-brand-dark text-white rounded-full w-8 h-8 flex items-center justify-center transition border border-white/10 active:scale-95 cursor-pointer"
                          >
                            <ChevronLeft size={16} className="stroke-[3]" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveImageIndex((prev) => (prev === displayImages.length - 1 ? 0 : prev + 1))}
                            className="absolute right-3 top-1/2 -translate-y-1/2 z-20 bg-black/60 hover:bg-brand-primary hover:text-brand-dark text-white rounded-full w-8 h-8 flex items-center justify-center transition border border-white/10 active:scale-95 cursor-pointer"
                          >
                            <ChevronRight size={16} className="stroke-[3]" />
                          </button>
                          
                          {/* Indicator label */}
                          <div className="absolute bottom-3 right-3 z-20 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-md text-[9px] font-mono text-gray-300 border border-white/10 font-bold">
                            {activeImageIndex + 1} / {displayImages.length}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Thumbnail slider if > 1 image */}
                    {displayImages.length > 1 && (
                      <div className="flex gap-2 px-5 sm:px-6 py-2 bg-brand-card/90 overflow-x-auto no-scrollbar flex-shrink-0 border-b border-white/5">
                        {displayImages.map((img, idx) => {
                          const isActive = idx === activeImageIndex;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setActiveImageIndex(idx)}
                              className={`w-12 h-12 rounded-lg overflow-hidden border-2 transition-all flex-shrink-0 cursor-pointer ${
                                isActive ? 'border-brand-primary scale-105 shadow-[0_0_8px_rgba(245,158,11,0.5)]' : 'border-white/10 opacity-60 hover:opacity-100'
                              }`}
                            >
                              <img 
                                src={img} 
                                alt={`Thumbnail ${idx}`} 
                                className="w-full h-full object-cover" 
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = getFoodFallbackImage(selectedProduct!.name, selectedProduct!.categoryId);
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
              
              {/* Content Scroll Area */}
              <div className="px-5 sm:px-6 pb-6 overflow-y-auto overscroll-contain flex-grow no-scrollbar -mt-6 relative z-10">
                <div className="flex justify-between items-end mb-2 gap-3">
                  <h3 className="text-2xl sm:text-3xl font-display font-black text-white leading-tight break-words flex-1">
                    {selectedProduct.name}
                  </h3>
                  <span className="text-xl sm:text-2xl font-bold text-brand-primary bg-brand-primary/10 px-2 sm:px-3 py-1 rounded-lg border border-brand-primary/20 flex-shrink-0">
                    ${getUnitPrice()}
                  </span>
                </div>
                
                <p className="text-gray-400 text-xs sm:text-sm mb-6 sm:mb-8 leading-relaxed">
                  {selectedProduct.desc}
                </p>

                {/* Variants Selector */}
                {selectedProduct.variants && selectedProduct.variants.length > 0 && (
                  <div className="mb-6 sm:mb-8">
                    <div className="flex items-center justify-between mb-3 sm:mb-4">
                      <h4 className="font-bold text-white text-base sm:text-lg">
                        Opciones <span className="text-brand-primary font-normal text-[10px] sm:text-xs ml-1">(Requerido)</span>
                      </h4>
                    </div>
                    <div className="space-y-2 sm:space-y-3">
                      {selectedProduct.variants.map((v, index) => {
                        const isVarSelected = activeVariant === index;
                        return (
                          <label 
                            key={index}
                            onClick={() => setActiveVariant(index)}
                            className="flex items-center justify-between p-3 sm:p-4 border border-white/10 rounded-xl sm:rounded-2xl cursor-pointer hover:bg-white/5 transition bg-brand-dark relative overflow-hidden group"
                          >
                            <div className="flex items-center relative z-10 w-full pr-4">
                              <div className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 flex items-center justify-center mr-3 sm:mr-4 transition-colors flex-shrink-0 ${isVarSelected ? 'border-brand-primary' : 'border-gray-500'}`}>
                                <div className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-brand-primary transition-transform ${isVarSelected ? 'scale-100' : 'scale-0'}`} />
                              </div>
                              <span className="text-xs sm:text-sm font-bold text-white break-words">{v.name}</span>
                            </div>
                            <span className="text-brand-primary font-black text-xs sm:text-sm relative z-10 flex-shrink-0">
                              ${v.price}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Extras Selector */}
                {selectedProduct.extras && selectedProduct.extras.length > 0 && (
                  <div className="mb-6 sm:mb-8">
                    <h4 className="font-bold text-white text-base sm:text-lg mb-3 sm:mb-4">
                      Potencia tu sabor <span className="text-gray-500 font-normal text-xs ml-1">(Opcional)</span>
                    </h4>
                    <div className="space-y-2 sm:space-y-3">
                      {selectedProduct.extras.map((ext, index) => {
                        const isExtChecked = selectedExtras.some(e => e.name === ext.name);
                        return (
                          <label 
                            key={index}
                            className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl cursor-pointer hover:bg-white/5 transition border border-transparent hover:border-white/5"
                          >
                            <div className="flex items-center w-full pr-2">
                              <div className="relative flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 mr-2 sm:mr-3 flex-shrink-0">
                                <input 
                                  type="checkbox" 
                                  checked={isExtChecked}
                                  onChange={(e) => toggleExtra(ext, e.target.checked)}
                                  className="peer appearance-none w-4 h-4 sm:w-5 sm:h-5 border-2 border-gray-500 rounded bg-transparent checked:bg-brand-primary checked:border-brand-primary transition-colors cursor-pointer"
                                />
                                <Check size={10} className="text-brand-dark absolute opacity-0 peer-checked:opacity-100 pointer-events-none stroke-[4]" />
                              </div>
                              <span className="text-xs sm:text-sm text-gray-300 font-medium break-words">{ext.name}</span>
                            </div>
                            <span className="text-brand-primary font-semibold text-xs sm:text-sm flex-shrink-0">
                              {ext.price > 0 ? `+$${ext.price}` : 'Gratis'}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Quantity Controller */}
                <div className="flex items-center justify-between bg-white/5 rounded-2xl p-3 sm:p-4 border border-white/5">
                  <h4 className="font-bold text-white text-sm sm:text-base">Cantidad</h4>
                  <div className="flex items-center bg-black rounded-full p-1 border border-white/10 shadow-inner">
                    <button 
                      onClick={() => setQty(Math.max(1, qty - 1))}
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-brand-card flex items-center justify-center text-white active:scale-95 transition shadow cursor-pointer"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-10 sm:w-12 text-center font-bold text-base sm:text-lg text-white">
                      {qty}
                    </span>
                    <button 
                      onClick={() => setQty(Math.min(20, qty + 1))}
                      className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white text-black flex items-center justify-center active:scale-95 transition shadow cursor-pointer"
                    >
                      <Plus size={14} className="stroke-[3]" />
                    </button>
                  </div>
                </div>
              </div>
              
              {/* Action Buttons */}
              <div className="p-4 sm:p-5 border-t border-white/10 bg-brand-card sm:rounded-b-3xl flex-shrink-0">
                <button 
                  onClick={handleAddClick}
                  disabled={selectedProduct.status === 'agotado'}
                  className="w-full btn-premium text-white font-bold py-3 sm:py-4 rounded-xl sm:rounded-2xl flex justify-between items-center px-4 sm:px-6 transition transform active:scale-95 shadow-[0_10px_20px_rgba(245,158,11,0.3)] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  <span className="text-base sm:text-lg">Añadir al Pedido</span>
                  <span className="bg-black/30 px-2 sm:px-3 py-1 rounded-lg text-lg sm:text-xl font-black">
                    ${getUnitPrice() * qty}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
