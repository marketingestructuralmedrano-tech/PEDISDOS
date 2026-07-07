import { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { 
  subscribeToSettings, 
  subscribeToCategories, 
  subscribeToProducts, 
  subscribeToBanners, 
  subscribeToPromotions, 
  subscribeToOrders,
  createOrder 
} from './lib/db-service';
import { seedDatabaseIfNeeded } from './lib/firebase';
import { Category, Product, Order, SiteSettings, Banner, Promotion, OrderItem } from './types';

// Import modular components
import SplashScreen from './components/SplashScreen';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import MenuSection from './components/MenuSection';
import LocationSection from './components/LocationSection';
import Footer from './components/Footer';
import CartModal from './components/CartModal';
import UpsellModal from './components/UpsellModal';
import CheckoutModal from './components/CheckoutModal';
import AdminPanel from './components/AdminPanel';
import { ShoppingBag } from 'lucide-react';

export default function App() {
  // App view navigation
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  // Firestore Data Streams
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  // Cart Management
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isUpsellOpen, setIsUpsellOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('Todos');

  // Audio / Sound states
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Toast Notification
  const [showToast, setShowToast] = useState(false);

  // 1. Initial Seeding and Streams Subscription
  useEffect(() => {
    // Seed database with premium default products if empty
    seedDatabaseIfNeeded();

    // Subscribe to site settings
    const unsubSettings = subscribeToSettings((data) => {
      setSettings(data);
    });

    // Subscribe to active categories
    const unsubCategories = subscribeToCategories((data) => {
      setCategories(data);
    });

    // Subscribe to products
    const unsubProducts = subscribeToProducts((data) => {
      setProducts(data);
    });

    // Subscribe to promo banners
    const unsubBanners = subscribeToBanners((data) => {
      setBanners(data);
    });

    // Subscribe to promotions
    const unsubPromotions = subscribeToPromotions((data) => {
      setPromotions(data);
    });

    // Subscribe to orders
    const unsubOrders = subscribeToOrders((data) => {
      setOrders(data);
    });

    // Check hash for direct admin loading
    if (window.location.hash === '#admin') {
      setIsAdminOpen(true);
    }

    return () => {
      unsubSettings();
      unsubCategories();
      unsubProducts();
      unsubBanners();
      unsubPromotions();
      unsubOrders();
    };
  }, []);

  // 2. Dynamic Inject CSS styling system when settings update from Firestore
  useEffect(() => {
    if (settings) {
      const styleId = 'dynamic-site-styles';
      let styleEl = document.getElementById(styleId);
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = styleId;
        document.head.appendChild(styleEl);
      }
      styleEl.innerHTML = `
        :root {
          --brand-primary: ${settings.colors.primary};
          --brand-primary-hover: ${settings.colors.primaryHover};
          --brand-bg-dark: ${settings.colors.bgDark};
          --brand-bg-card: ${settings.colors.bgCard};
          --brand-text-primary: ${settings.colors.textPrimary};
          --brand-text-secondary: ${settings.colors.textSecondary};
          --brand-border-glow: ${settings.colors.borderGlow};

          --color-brand-primary: ${settings.colors.primary};
          --color-brand-primary-hover: ${settings.colors.primaryHover};
          --color-brand-dark: ${settings.colors.bgDark};
          --color-brand-card: ${settings.colors.bgCard};
          --color-text-primary: ${settings.colors.textPrimary};
          --color-text-secondary: ${settings.colors.textSecondary};
          --color-border-glow: ${settings.colors.borderGlow};
        }
      `;
      
      // Update HTML header metadata dynamically
      document.title = settings.seo.titulo || 'El Rey de los Snacks';
      
      let linkFavicon: any = document.querySelector("link[rel~='icon']");
      if (!linkFavicon) {
        linkFavicon = document.createElement('link');
        linkFavicon.rel = 'icon';
        document.head.appendChild(linkFavicon);
      }
      linkFavicon.href = settings.logos.favicon || 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg';
    }
  }, [settings]);

  // 3. Audio Handlers
  useEffect(() => {
    if (settings && settings.audio.activo && !audioRef.current) {
      audioRef.current = new Audio(settings.audio.url);
      audioRef.current.loop = true;
      audioRef.current.volume = settings.audio.volumen;
    }
  }, [settings]);

  const handleEnterExperience = (playAudio: boolean) => {
    setShowSplash(false);
    if (playAudio && audioRef.current && !isMuted) {
      audioRef.current.play().catch(() => {});
    }
  };

  const handleToggleAudio = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    playClick();

    if (audioRef.current) {
      if (nextMute) {
        audioRef.current.pause();
      } else {
        audioRef.current.play().catch(() => {});
      }
    }
  };

  const playClick = () => {
    if (isMuted) return;
    const click = new Audio('https://assets.mixkit.co/sfx/preview/mixkit-modern-click-box-check-1120.mp3');
    click.volume = 0.5;
    click.play().catch(() => {});
  };

  // 4. Cart Handlers
  const handleAddToCart = (product: Product, variant: any, extras: any[], qty: number) => {
    playClick();
    
    let unitPrice = variant ? variant.price : product.price;
    extras.forEach(ext => unitPrice += ext.price);

    const newItem: OrderItem = {
      productId: product.id,
      name: product.name,
      variant: variant ? variant.name : undefined,
      extras: extras.map(e => e.name),
      qty,
      unitPrice,
      totalPrice: unitPrice * qty
    };

    setCart([...cart, newItem]);
    
    // Trigger success toast
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
    }, 3000);
  };

  const handleRemoveCartItem = (index: number) => {
    playClick();
    const newCart = [...cart];
    newCart.splice(index, 1);
    setCart(newCart);
  };

  const handleCartCheckoutTrigger = () => {
    setIsCartOpen(false);
    playClick();

    // Check if drinks category exists in current order
    const drinksCategory = categories.find(c => c.name === 'Bebidas');
    const hasDrinks = cart.some(item => {
      const prod = products.find(p => p.id === item.productId);
      return prod && drinksCategory && prod.categoryId === drinksCategory.id;
    });

    if (!hasDrinks && drinksCategory) {
      setIsUpsellOpen(true);
    } else {
      setIsCheckoutOpen(true);
    }
  };

  const handleUpsellAccept = () => {
    setIsUpsellOpen(false);
    playClick();
    
    // Set active category to 'Bebidas' (or matched category in database)
    const match = categories.find(c => 
      c.name.toLowerCase().includes('bebida') || 
      c.name.toLowerCase().includes('bebeida')
    );
    if (match) {
      setActiveCategory(match.name);
    } else {
      setActiveCategory('Bebidas');
    }
    
    // Smooth scroll directly to Bebidas filter on menu
    const menuEl = document.getElementById('menu-section');
    if (menuEl) {
      menuEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleUpsellSkip = () => {
    setIsUpsellOpen(false);
    playClick();
    setIsCheckoutOpen(true);
  };

  // 5. Final Checkout Submission (Database & WhatsApp integration!)
  const handleFinalOrderSubmit = async (orderData: {
    name: string;
    phone: string;
    deliveryType: 'recoger' | 'domicilio';
    address: string;
    paymentMethod: 'efectivo' | 'transferencia' | 'tarjeta';
    cashAmount?: number;
  }) => {
    playClick();
    if (!settings) return;

    const totalProductsPrice = cart.reduce((sum, item) => sum + item.totalPrice, 0);
    const totalWithShipping = totalProductsPrice + (orderData.deliveryType === 'domicilio' ? settings.config.costoEnvio : 0);

    const orderId = 'ped-' + Math.floor(100000 + Math.random() * 900000).toString();
    const currentDate = new Date().toISOString().split('T')[0];
    const currentTime = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });

    const newOrder: Order = {
      id: orderId,
      customerName: orderData.name,
      phone: orderData.phone,
      items: cart,
      totalPrice: totalWithShipping,
      date: currentDate,
      time: currentTime,
      status: 'nuevo',
      comments: '',
      deliveryType: orderData.deliveryType,
      address: orderData.address,
      paymentMethod: orderData.paymentMethod,
      cashChangeFor: orderData.cashAmount
    };

    try {
      // Save order in Firestore DB
      await createOrder(newOrder);

      // Build premium formatted message for WhatsApp
      let text = `👑 *NUEVO PEDIDO VIP - ${settings.business.nombre.toUpperCase()}* 👑%0A`;
      text += `━━━━━━━━━━━━━━━━━━━━━━%0A%0A`;
      text += `👤 *Cliente:* ${orderData.name}%0A`;
      text += `📞 *Contacto:* ${orderData.phone}%0A`;
      text += `🚚 *Modalidad:* ${orderData.deliveryType === 'domicilio' ? 'Envío a domicilio' : 'Pasar a recoger'}%0A`;
      
      if (orderData.deliveryType === 'domicilio') {
        text += `📍 *Dirección:* ${orderData.address}%0A`;
      } else {
        text += `🏪 *(Pasará a sucursal)*%0A`;
      }
      
      let paymentLabel = orderData.paymentMethod === 'efectivo' ? '💵 Efectivo al recibir' :
                         orderData.paymentMethod === 'transferencia' ? '📱 Transferencia / SPEI' : '💳 Tarjeta (Terminal)';
      
      if (orderData.paymentMethod === 'efectivo' && orderData.cashAmount) {
        paymentLabel += ` (Paga con $${orderData.cashAmount})`;
      }
      text += `💳 *Pago:* ${paymentLabel}%0A%0A`;
      
      text += `━━━━━━━━━━━━━━━━━━━━━━%0A`;
      text += `🛒 *RESUMEN DEL PEDIDO:*%0A%0A`;

      cart.forEach(item => {
        text += `🔸 *${item.qty}x ${item.name}* ($${item.totalPrice})%0A`;
        if (item.variant) text += `   └ Tipo: ${item.variant}%0A`;
        if (item.extras && item.extras.length > 0) {
          text += `   └ Extras: ${item.extras.join(', ')}%0A`;
        }
        text += `%0A`;
      });

      text += `━━━━━━━━━━━━━━━━━━━━━━%0A`;
      if (orderData.deliveryType === 'domicilio') {
        text += `🛵 *Costo Envío:* $${settings.config.costoEnvio} MXN%0A`;
      }
      text += `💰 *TOTAL A PAGAR: $${totalWithShipping} MXN*%0A`;
      
      if (orderData.paymentMethod === 'efectivo' && orderData.cashAmount) {
        const change = orderData.cashAmount - totalWithShipping;
        if (change > 0) {
          text += `💵 *Llevar cambio de:* $${change} MXN%0A`;
        }
      }
      
      text += `━━━━━━━━━━━━━━━━━━━━━━%0A%0A`;
      text += `¡Gracias por elegirnos! 🍔🍟✨`;

      // Reset cart and modals
      setCart([]);
      setIsCheckoutOpen(false);

      // Open WhatsApp in new window
      const waUrl = `https://wa.me/${settings.business.whatsapp}?text=${text}`;
      window.open(waUrl, '_blank');

    } catch (err) {
      alert('Error enviando el pedido. Inténtalo de nuevo.');
    }
  };

  // Helpers to get item images for cart listing
  const getCartImages = () => {
    const images: Record<string, string> = {};
    products.forEach(p => {
      images[p.id] = p.img;
    });
    return images;
  };

  return (
    <div className="bg-brand-dark min-h-screen text-white relative">
      
      {/* 1. ANIMATED SPLASH SCREEN */}
      <AnimatePresence>
        {showSplash && settings && (
          <SplashScreen 
            logo={settings.logos.logoSplash}
            title={settings.business.nombre}
            subtitle="De los Snacks"
            audioUrl={settings.audio.url}
            onEnter={handleEnterExperience}
          />
        )}
      </AnimatePresence>

      {/* 2. DYNAMIC APP CLIENT SHELL */}
      {settings && (
        <div className={`transition-opacity duration-1000 ${showSplash ? 'opacity-0' : 'opacity-100'}`}>
          
          {/* Header navigation bar */}
          <Navbar 
            logo={settings.logos.logoHeader}
            brandName={settings.business.nombre}
            subtitle="Snacks"
            isMuted={isMuted}
            cartCount={cart.reduce((sum, item) => sum + item.qty, 0)}
            onToggleAudio={handleToggleAudio}
            onOpenCart={() => setIsCartOpen(true)}
            onOpenAdmin={() => {
              window.location.hash = '#admin';
              setIsAdminOpen(true);
            }}
            onLogoClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          />

          {/* Banner Hero */}
          <Hero 
            title="Sabor Supremo"
            subtitle={settings.seo.descripcion}
            backgroundImage={settings.logos.logoSplash}
            banners={banners}
            onScrollToMenu={() => {
              playClick();
              document.getElementById('menu-section')?.scrollIntoView({ behavior: 'smooth' });
            }}
          />

          {/* Premium Filterable Interactive Menu Grid */}
          <MenuSection 
            categories={categories}
            products={products}
            onAddToCart={handleAddToCart}
            activeCategory={activeCategory}
            onCategoryChange={setActiveCategory}
          />

          {/* Embedded Google Map and local details */}
          <LocationSection 
            direccion={settings.business.direccion}
            mapaIframe={settings.business.mapaIframe}
            telefono={settings.business.telefono}
            whatsapp={settings.business.whatsapp}
          />

          {/* Custom Footer */}
          <Footer 
            logo={settings.logos.logoFooter}
            brandName={settings.business.nombre}
            subtitle="De los Snacks"
            facebook={settings.business.facebook}
            instagram={settings.business.instagram}
            tiktok={settings.business.tiktok}
          />

          {/* ========================================== */}
          {/* OVERLAYS & MODALS POR ENCIMA DEL CLIENTE */}
          {/* ========================================== */}

          {/* Cart Drawer */}
          <CartModal 
            isOpen={isCartOpen}
            cartItems={cart}
            cartImages={getCartImages()}
            cartVariants={{}}
            cartExtrasText={{}}
            onClose={() => setIsCartOpen(false)}
            onRemoveItem={handleRemoveCartItem}
            onCheckout={handleCartCheckoutTrigger}
          />

          {/* Sed de la buena upsell popup */}
          <UpsellModal 
            isOpen={isUpsellOpen}
            onAccept={handleUpsellAccept}
            onSkip={handleUpsellSkip}
          />

          {/* Checkout Data Form */}
          <CheckoutModal 
            isOpen={isCheckoutOpen}
            cartItems={cart}
            direccionLocal={settings.business.direccion}
            whatsappNumber={settings.business.whatsapp}
            costoEnvio={settings.config.costoEnvio}
            onClose={() => setIsCheckoutOpen(false)}
            onSubmitOrder={handleFinalOrderSubmit}
          />

          {/* Float success toast */}
          <AnimatePresence>
            {showToast && (
              <motion.div 
                initial={{ opacity: 0, y: -20, x: '-50%' }}
                animate={{ opacity: 1, y: 0, x: '-50%' }}
                exit={{ opacity: 0, y: -20, x: '-50%' }}
                className="fixed top-20 sm:top-24 left-1/2 transform bg-white text-brand-dark px-4 sm:px-6 py-2 sm:py-3 rounded-full font-bold shadow-[0_10px_40px_rgba(0,0,0,0.5)] z-[60] flex items-center border-l-4 border-brand-primary w-11/12 sm:w-auto max-w-sm justify-center text-sm sm:text-base pointer-events-none"
              >
                <span className="text-emerald-500 mr-2 sm:mr-3">✓</span> ¡Agregado al pedido!
              </motion.div>
            )}
          </AnimatePresence>

          {/* Sticky/Floating Cart Button on Mobile & Desktop */}
          <AnimatePresence>
            {cart.length > 0 && !isCartOpen && !isAdminOpen && !showSplash && (
              <motion.button
                initial={{ scale: 0, y: 50, opacity: 0 }}
                animate={{ scale: 1, y: 0, opacity: 1 }}
                exit={{ scale: 0, y: 50, opacity: 0 }}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                  if (typeof playClick === 'function') playClick();
                  setIsCartOpen(true);
                }}
                className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-5 py-4 rounded-full bg-brand-primary text-brand-dark font-black shadow-[0_15px_30px_rgba(242,125,38,0.4)] border border-white/10 hover:brightness-110 active:scale-95 transition-all group"
              >
                <div className="relative">
                  <ShoppingBag size={20} />
                  <span className="absolute -top-2.5 -right-2.5 bg-white text-brand-dark font-black text-[10px] w-5 h-5 rounded-full flex items-center justify-center border-2 border-brand-primary shadow">
                    {cart.reduce((sum, item) => sum + item.qty, 0)}
                  </span>
                </div>
                <span className="text-xs sm:text-sm tracking-wide uppercase font-display">Ver mi orden</span>
                <span className="text-xs sm:text-sm font-mono border-l border-brand-dark/20 pl-2.5">
                  ${cart.reduce((sum, item) => sum + item.totalPrice, 0)}
                </span>
              </motion.button>
            )}
          </AnimatePresence>

        </div>
      )}

      {/* 3. CORE SECURE ADMIN PANEL */}
      <AnimatePresence>
        {isAdminOpen && (
          <AdminPanel 
            isOpen={isAdminOpen}
            onClose={() => {
              window.location.hash = '';
              setIsAdminOpen(false);
            }}
            categories={categories}
            products={products}
            orders={orders}
            banners={banners}
            promotions={promotions}
            settings={settings!}
          />
        )}
      </AnimatePresence>

    </div>
  );
}
