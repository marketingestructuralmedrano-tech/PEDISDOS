import { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { 
  subscribeToSettings, 
  subscribeToCategories, 
  subscribeToProducts, 
  subscribeToBanners, 
  subscribeToPromotions, 
  subscribeToOrders,
  createOrder,
  saveProduct,
  deleteProduct,
  formatErrorMessage
} from './lib/db-service';
import { seedDatabaseIfNeeded } from './lib/firebase';
import { Category, Product, Order, SiteSettings, Banner, Promotion, OrderItem, Employee } from './types';
import { 
  loginAdminSimple, 
  logoutEmployee, 
  loginCashierWithPin,
  getStoredEmployeeSession,
  DEFAULT_ADMIN_USER
} from './lib/auth-service';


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
import POSModule from './components/POSModule';
import { ShoppingBag, Lock, Eye, EyeOff, ArrowLeft, X } from 'lucide-react';

export default function App() {
  // App view navigation
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  // Routing & Hash navigation
  const [currentRoute, setCurrentRoute] = useState<'client' | 'admin' | 'pos'>('client');
  const [currentEmployee, setCurrentEmployee] = useState<Employee | null>(null);
  const [isEmployeeLoggedIn, setIsEmployeeLoggedIn] = useState(false);
  const [posUsername, setPosUsername] = useState(DEFAULT_ADMIN_USER);
  const [posPassword, setPosPassword] = useState('');
  const [showPosPassword, setShowPosPassword] = useState(false);
  const [posLoginError, setPosLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // PIN Keypad State for Cajeros
  const [pinInput, setPinInput] = useState('');
  const [loginMode, setLoginMode] = useState<'pin' | 'admin'>('pin');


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

    // Check hash for direct routing
    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash === '#admin') {
        setCurrentRoute('admin');
        setIsAdminOpen(true);
      } else if (hash === '#pos') {
        setCurrentRoute('pos');
        setIsAdminOpen(false);
      } else {
        setCurrentRoute('client');
        setIsAdminOpen(false);
      }
    };

    // Restore saved employee session from localStorage
    const storedSession = getStoredEmployeeSession();
    if (storedSession) {
      setCurrentEmployee(storedSession);
      setIsEmployeeLoggedIn(true);
    }

    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);

    return () => {
      unsubSettings();
      unsubCategories();
      unsubProducts();
      unsubBanners();
      unsubPromotions();
      unsubOrders();
      window.removeEventListener('hashchange', handleHashChange);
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
        body {
          background-color: ${settings.colors.bgDark};
          ${settings.colors.bgImage ? `
            background-image: linear-gradient(to bottom, rgba(5, 5, 5, 0.85), rgba(5, 5, 5, 0.95)), url('${settings.colors.bgImage}');
            background-size: cover;
            background-position: center;
            background-attachment: fixed;
            background-repeat: no-repeat;
          ` : `
            background-image: none;
          `}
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
        text += `🛵 *Costo Envío:* $${settings.config.costoEnvio}%0A`;
      }
      text += `💰 *TOTAL A PAGAR: $${totalWithShipping}*%0A`;
      
      if (orderData.paymentMethod === 'efectivo' && orderData.cashAmount) {
        const change = orderData.cashAmount - totalWithShipping;
        if (change > 0) {
          text += `💵 *Llevar cambio de:* $${change}%0A`;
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
      alert('Error enviando el pedido: ' + formatErrorMessage(err));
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

  // Render employee login screen or POS module if route is '#pos'
  if (currentRoute === 'pos') {
    if (!settings) {
      return (
        <div className="bg-brand-dark min-h-screen text-white flex items-center justify-center font-bold">
          Cargando configuración...
        </div>
      );
    }

    if (!isEmployeeLoggedIn) {
      return (
        <div className="bg-brand-dark min-h-screen text-white flex items-center justify-center p-4 relative">
          <div 
            className="absolute inset-0 opacity-10 bg-cover bg-center"
            style={{ backgroundImage: "url('https://images.unsplash.com/photo-1550547660-d9450f859349?ixlib=rb-1.2.1&auto=format&fit=crop&w=1950&q=80')" }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-brand-dark/95 to-brand-dark" />

          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md bg-brand-card p-6 sm:p-8 rounded-[2rem] border border-white/10 shadow-2xl relative z-10"
          >
            <div className="text-center mb-6">
              <div className="w-14 h-14 bg-brand-primary/10 rounded-full flex items-center justify-center mx-auto mb-3 border border-brand-primary/20">
                <Lock className="text-brand-primary" size={24} />
              </div>
              <h2 className="text-2xl font-display font-black text-white uppercase">
                COMANDERO <span className="text-brand-primary font-bold">POS</span>
              </h2>
              <p className="text-xs text-gray-400 mt-1">
                Ingresa tu PIN de 4 dígitos o credenciales de administrador
              </p>

              {/* Login Mode Selector Tabs */}
              <div className="grid grid-cols-2 gap-2 mt-4 p-1 bg-brand-dark/80 rounded-xl border border-white/10 text-xs font-bold uppercase">
                <button
                  type="button"
                  onClick={() => { setLoginMode('pin'); setPosLoginError(''); }}
                  className={`py-2 rounded-lg transition cursor-pointer ${loginMode === 'pin' ? 'bg-brand-primary text-brand-dark shadow' : 'text-gray-400 hover:text-white'}`}
                >
                  💳 PIN Cajero
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginMode('admin'); setPosLoginError(''); }}
                  className={`py-2 rounded-lg transition cursor-pointer ${loginMode === 'admin' ? 'bg-brand-primary text-brand-dark shadow' : 'text-gray-400 hover:text-white'}`}
                >
                  👑 Admin Acceso
                </button>
              </div>
            </div>

            {loginMode === 'pin' ? (
              /* PIN Keypad for Cajeros */
              <div className="space-y-5">
                <div className="text-center">
                  <label className="block text-xs font-bold text-gray-400 mb-2 uppercase tracking-wider">
                    Ingresa tu PIN de 4 Dígitos
                  </label>
                  <div className="flex justify-center gap-3 my-3">
                    {[0, 1, 2, 3].map((idx) => (
                      <div
                        key={idx}
                        className={`w-12 h-14 rounded-2xl border-2 flex items-center justify-center text-2xl font-black transition-all ${
                          pinInput.length > idx
                            ? 'border-brand-primary bg-brand-primary/20 text-brand-primary shadow-[0_0_15px_rgba(242,125,38,0.3)]'
                            : 'border-white/20 bg-brand-dark/60 text-gray-600'
                        }`}
                      >
                        {pinInput.length > idx ? '●' : ''}
                      </div>
                    ))}
                  </div>
                </div>

                {posLoginError && (
                  <p className="text-xs text-red-400 bg-red-500/10 p-3 rounded-xl border border-red-500/20 text-center font-semibold">
                    {posLoginError}
                  </p>
                )}

                {/* Touch Keypad Grid */}
                <div className="grid grid-cols-3 gap-2.5 max-w-xs mx-auto">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={async () => {
                        if (pinInput.length < 4) {
                          const nextPin = pinInput + num;
                          setPinInput(nextPin);
                          if (nextPin.length === 4) {
                            setIsLoggingIn(true);
                            setPosLoginError('');
                            try {
                              const emp = await loginCashierWithPin(nextPin);
                              setCurrentEmployee(emp);
                              setIsEmployeeLoggedIn(true);
                            } catch (err: any) {
                              setPosLoginError(err.message || 'PIN incorrecto');
                              setPinInput('');
                            } finally {
                              setIsLoggingIn(false);
                            }
                          }
                        }
                      }}
                      className="h-14 bg-white/5 hover:bg-white/10 active:bg-brand-primary active:text-brand-dark rounded-2xl text-xl font-bold text-white transition flex items-center justify-center border border-white/10 shadow cursor-pointer"
                    >
                      {num}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setPinInput('')}
                    className="h-14 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-2xl text-xs font-bold transition flex items-center justify-center border border-red-500/20 cursor-pointer uppercase"
                  >
                    C
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (pinInput.length < 4) {
                        const nextPin = pinInput + '0';
                        setPinInput(nextPin);
                        if (nextPin.length === 4) {
                          setIsLoggingIn(true);
                          setPosLoginError('');
                          try {
                            const emp = await loginCashierWithPin(nextPin);
                            setCurrentEmployee(emp);
                            setIsEmployeeLoggedIn(true);
                          } catch (err: any) {
                            setPosLoginError(err.message || 'PIN incorrecto');
                            setPinInput('');
                          } finally {
                            setIsLoggingIn(false);
                          }
                        }
                      }
                    }}
                    className="h-14 bg-white/5 hover:bg-white/10 active:bg-brand-primary active:text-brand-dark rounded-2xl text-xl font-bold text-white transition flex items-center justify-center border border-white/10 shadow cursor-pointer"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={() => setPinInput(pinInput.slice(0, -1))}
                    className="h-14 bg-white/5 hover:bg-white/10 text-gray-300 rounded-2xl text-xs font-bold transition flex items-center justify-center border border-white/10 cursor-pointer uppercase"
                  >
                    ⌫
                  </button>
                </div>

                <div className="pt-2 text-center">
                  <p className="text-[11px] text-gray-500">
                    ¿No tienes un PIN asignado? Solicítalo al Administrador.
                  </p>
                </div>
              </div>
            ) : (
              /* Admin Simple Form */
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  setPosLoginError('');
                  setIsLoggingIn(true);
                  try {
                    const emp = loginAdminSimple(posUsername, posPassword, settings || undefined);
                    setCurrentEmployee(emp);
                    setIsEmployeeLoggedIn(true);
                  } catch (err: any) {
                    setPosLoginError(err.message || 'Usuario o contraseña incorrectos.');
                  } finally {
                    setIsLoggingIn(false);
                  }
                }} 
                className="space-y-4"
              >
                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1 uppercase">Usuario Administrador</label>
                  <input 
                    type="text" 
                    required
                    value={posUsername}
                    onChange={(e) => setPosUsername(e.target.value)}
                    placeholder="Alitas"
                    className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-400 mb-1 uppercase">Contraseña</label>
                  <div className="relative">
                    <input 
                      type={showPosPassword ? "text" : "password"} 
                      required
                      value={posPassword}
                      onChange={(e) => setPosPassword(e.target.value)}
                      placeholder="Alitas245"
                      className="w-full bg-brand-dark border border-white/10 rounded-xl pl-4 pr-12 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPosPassword(!showPosPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer p-1"
                    >
                      {showPosPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                {posLoginError && (
                  <p className="text-xs text-red-500 bg-red-500/10 p-3 rounded-lg border border-red-500/20 leading-relaxed font-medium">
                    {posLoginError}
                  </p>
                )}

                <button 
                  type="submit"
                  disabled={isLoggingIn}
                  className="w-full btn-premium py-3.5 text-white font-bold rounded-xl flex justify-center items-center gap-2 cursor-pointer text-xs uppercase tracking-wider disabled:opacity-50"
                >
                  {isLoggingIn ? 'Iniciando sesión...' : 'Ingresar como Admin'}
                </button>
              </form>
            )}

            <button 
              onClick={() => {
                window.location.hash = '';
              }} 
              className="absolute top-4 right-4 text-gray-500 hover:text-white cursor-pointer"
            >
              <X size={20} />
            </button>
            
            <div className="mt-6 text-center">
              <button
                onClick={() => {
                  window.location.hash = '';
                }}
                className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft size={14} /> Volver al sitio público
              </button>
            </div>
          </motion.div>
        </div>
      );
    }

    // Is logged in as employee -> render full POSModule screen
    return (
      <div className="bg-brand-dark min-h-screen text-white">
        <POSModule 
          categories={categories}
          products={products}
          saveProduct={saveProduct}
          deleteProduct={deleteProduct}
          onBackToAdmin={() => {
            // No admin panel back view in fullscreen mode
          }}
          settings={settings}
          userRole={currentEmployee?.rol || 'cajero'}
          currentEmployee={currentEmployee}
          onLogout={async () => {
            await logoutEmployee();
            setCurrentEmployee(null);
            setIsEmployeeLoggedIn(false);
          }}
        />
      </div>
    );
  }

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
            hideAdminButton={settings.hideAdminButtonOnMenu}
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
            hideAdminButton={settings.hideAdminButtonOnMenu}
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
            currentEmployee={currentEmployee}
            onLogout={async () => {
              await logoutEmployee();
              setCurrentEmployee(null);
            }}
          />
        )}
      </AnimatePresence>

    </div>
  );
}
