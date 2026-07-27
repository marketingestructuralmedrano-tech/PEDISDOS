import React, { useState, useEffect } from 'react';
import { 
  Search, Plus, Minus, Trash2, DollarSign, TrendingUp, Calendar, CreditCard, 
  Send, Layers, Settings, AlertCircle, CheckCircle2, Calculator, TrendingDown, 
  RefreshCw, FileText, BarChart3, Edit, PlusCircle, User, Info, Archive,
  ArrowLeft, ShoppingBag, Printer, ChevronLeft, ChevronRight, X, Clock, HelpCircle,
  Lock, Utensils, LogOut, Truck, Usb, Bluetooth, Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Category, Product, SiteSettings, Order, Employee } from '../types';
import { 
  subscribeToPOSOrders, 
  savePOSOrder, 
  subscribeToPOSSessions, 
  savePOSSession, 
  subscribeToOpenTabs, 
  saveOpenTab, 
  deleteOpenTab,
  updateSettings,
  clearAllPOSOrders,
  subscribeToOrders,
  updateOrderStatus,
  formatErrorMessage
} from '../lib/db-service';
import { getPrinterConfig, savePrinterConfig, printReceipt, connectUSBPrinter, connectBluetoothPrinter, PrinterConfig } from '../lib/printer-service';

interface POSModuleProps {
  categories: Category[];
  products: Product[];
  saveProduct: (prod: Product) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  onBackToAdmin?: () => void;
  settings?: SiteSettings;
  userRole?: 'admin' | 'employee' | 'cajero';
  currentEmployee?: Employee | null;
  onLogout?: () => void;
}

// Interfaces specific to POS
export type OrderType = 'comer_aqui' | 'llevar' | 'domicilio';

export interface OpenTab {
  id: string;
  tableName: string;
  cart: POSCartItem[];
  createdAt: string;
  updatedAt: string;
}

interface POSCartItem {
  id: string; // unique item id (productId + options keys)
  product: Product;
  qty: number;
  price: number; // captured price including variant/extras
  selectedVariant?: { name: string; price: number };
  selectedExtras?: { name: string; price: number }[];
}

interface POSOrder {
  id: string;
  items: {
    id: string;
    name: string;
    qty: number;
    price: number;
    total: number;
    selectedVariant?: { name: string; price: number };
    selectedExtras?: { name: string; price: number }[];
  }[];
  paymentMethod: 'efectivo' | 'transferencia' | 'tarjeta';
  totalPrice: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  status: 'completado' | 'cancelado';
  orderType: OrderType;
  tableName?: string;
  operatorName?: string;
  operatorRole?: 'admin' | 'employee' | 'cajero';
}

interface CashMovement {
  id: string;
  type: 'ingreso' | 'retiro';
  amount: number;
  concept: string;
  time: string;
}

interface CashSession {
  id: string;
  date: string;
  openingAmount: number;
  closingAmountExpected: number;
  closingAmountReal?: number;
  diferencia?: number;
  inflows: CashMovement[];
  outflows: CashMovement[];
  status: 'abierta' | 'cerrada';
  openedAt: string;
  closedAt?: string;
  openedBy?: string;
  closedBy?: string;
}

function compressImage(file: File, maxWidth = 800, maxHeight = 800, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

// Web Audio API short alert chime for new online store orders
function playNewOrderSound() {
  try {
    const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const playTone = (freq: number, start: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.35, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration);
    };

    const now = ctx.currentTime;
    playTone(523.25, now, 0.25);       // C5
    playTone(659.25, now + 0.15, 0.25); // E5
    playTone(783.99, now + 0.30, 0.5);  // G5
  } catch (e) {
    console.error('Audio chime error:', e);
  }
}

const getSeenOnlineOrderIds = (): Set<string> => {
  try {
    const raw = localStorage.getItem('elreydelossnacks_seen_online_orders');
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
};

const markOnlineOrderIdSeen = (orderId: string) => {
  try {
    const seen = getSeenOnlineOrderIds();
    seen.add(orderId);
    localStorage.setItem('elreydelossnacks_seen_online_orders', JSON.stringify(Array.from(seen)));
  } catch (e) {
    console.error(e);
  }
};

export default function POSModule({ 
  categories, 
  products, 
  saveProduct, 
  deleteProduct, 
  onBackToAdmin, 
  settings,
  userRole = 'admin',
  currentEmployee,
  onLogout
}: POSModuleProps) {
  // --- ROLE PERMISSIONS ---
  const effectiveRole = currentEmployee?.rol || (userRole === 'admin' ? 'admin' : 'cajero');
  const isAdmin = effectiveRole === 'admin';
  const isCajero = !isAdmin;

  // --- STATE ---
  const [activePOSTab, setActivePOSTab] = useState<'ventas' | 'historial' | 'caja' | 'reportes' | 'productos' | 'impresora'>('ventas');
  const [printerConfig, setPrinterConfig] = useState<PrinterConfig>(getPrinterConfig());
  const [isProcessingSale, setIsProcessingSale] = useState(false);
  
  // Real-Time Online Orders Notification State
  const [onlineOrders, setOnlineOrders] = useState<Order[]>([]);
  const [newOrderNotification, setNewOrderNotification] = useState<{
    id: string;
    customerName: string;
    totalPrice: number;
    deliveryType: string;
    itemsCount: number;
  } | null>(null);
  const [showOnlineOrdersModal, setShowOnlineOrdersModal] = useState(false);
  const [onlineOrderFilter, setOnlineOrderFilter] = useState<string>('todos');
  
  // Ticket width customization state
  const [ticketWidth, setTicketWidth] = useState<'58mm' | '80mm' | 'full'>('80mm');

  // Options selection state for products with variants/extras
  const [optionsModalProduct, setOptionsModalProduct] = useState<Product | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<{ name: string; price: number } | null>(null);
  const [selectedExtras, setSelectedExtras] = useState<{ name: string; price: number }[]>([]);
  
  // Custom Flow state
  const [isCreatingOrder, setIsCreatingOrder] = useState(false);
  const [isCheckoutDrawerOpen, setIsCheckoutDrawerOpen] = useState(false);
  const [lastSuccessOrder, setLastSuccessOrder] = useState<POSOrder | null>(null);
  
  // Cash Session State
  const [currentSession, setCurrentSession] = useState<CashSession | null>(null);
  const [openingAmountInput, setOpeningAmountInput] = useState<string>('500');
  const [isOpeningModalOpen, setIsOpeningModalOpen] = useState(false);
  const [cashMovementAmount, setCashMovementAmount] = useState<string>('');
  const [cashMovementConcept, setCashMovementConcept] = useState<string>('');
  const [cashMovementType, setCashMovementType] = useState<'ingreso' | 'retiro'>('retiro');
  const [realCashInput, setRealCashInput] = useState<string>('');
  const [isClosingModalOpen, setIsClosingModalOpen] = useState(false);

  // Cart / Sales State
  const [cart, setCart] = useState<POSCartItem[]>([]);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'efectivo' | 'transferencia' | 'tarjeta'>('efectivo');
  const [cashReceivedInput, setCashReceivedInput] = useState<string>('');
  const [posSearch, setPosSearch] = useState('');
  const [posCategoryFilter, setPosCategoryFilter] = useState('Todos');
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [showCustomItemModal, setShowCustomItemModal] = useState(false);

  // New "Comer Aquí" vs "Para Llevar" and Open Tabs State
  const [orderType, setOrderType] = useState<OrderType | null>(null);
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<OpenTab[]>([]);
  const [isOrderTypeModalOpen, setIsOrderTypeModalOpen] = useState(false);
  const [showSaveToTableModal, setShowSaveToTableModal] = useState(false);
  const [customTableInput, setCustomTableInput] = useState<string>('');
  const [showMobileCartDrawer, setShowMobileCartDrawer] = useState(false);

  // Custom premium Toast & Confirm states
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{ title: string; message: string; onConfirm: () => void } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleConfirmAction = (title: string, message: string, onConfirm: () => void) => {
    setConfirmModal({ title, message, onConfirm });
  };

  // Orders History State
  const [posOrders, setPosOrders] = useState<POSOrder[]>([]);
  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState<POSOrder | null>(null);
  const [orderDateFilter, setOrderDateFilter] = useState<string>(new Date().toISOString().split('T')[0]);
  const [historySearch, setHistorySearch] = useState('');
  const [historyPaymentMethod, setHistoryPaymentMethod] = useState<'Todos' | 'efectivo' | 'transferencia' | 'tarjeta'>('Todos');

  // Product management specific to POS
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [productFilterSearch, setProductFilterSearch] = useState('');

  // Report state filters
  const [reportPeriod, setReportPeriod] = useState<'diario' | 'semanal' | 'mensual' | 'personalizado'>('diario');
  const [reportStartDate, setReportStartDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [reportEndDate, setReportEndDate] = useState<string>(new Date().toISOString().split('T')[0]);

  // Sessions History State (used to find active session)
  const [allSessions, setAllSessions] = useState<CashSession[]>([]);

  // One-time migration of legacy offline data from localStorage to Firestore
  useEffect(() => {
    const migrateData = async () => {
      // Migrate local POS orders
      const savedOrders = localStorage.getItem('elreydelossnacks_pos_orders');
      if (savedOrders) {
        try {
          const localOrders: POSOrder[] = JSON.parse(savedOrders);
          for (const order of localOrders) {
            await savePOSOrder(order);
          }
          localStorage.removeItem('elreydelossnacks_pos_orders');
          console.log('Migrated POS orders to Firestore successfully');
        } catch (e) {
          console.error('Error migrating POS orders', e);
        }
      }

      // Migrate local open tabs
      const savedOpenTabs = localStorage.getItem('elreydelossnacks_pos_opentabs');
      if (savedOpenTabs) {
        try {
          const localTabs: OpenTab[] = JSON.parse(savedOpenTabs);
          for (const tab of localTabs) {
            await saveOpenTab(tab);
          }
          localStorage.removeItem('elreydelossnacks_pos_opentabs');
          console.log('Migrated open tabs to Firestore successfully');
        } catch (e) {
          console.error('Error migrating open tabs', e);
        }
      }

      // Migrate local sessions
      const savedSessions = localStorage.getItem('elreydelossnacks_pos_sessions');
      if (savedSessions) {
        try {
          const localSessions: CashSession[] = JSON.parse(savedSessions);
          for (const session of localSessions) {
            await savePOSSession(session);
          }
          localStorage.removeItem('elreydelossnacks_pos_sessions');
          console.log('Migrated sessions to Firestore successfully');
        } catch (e) {
          console.error('Error migrating sessions', e);
        }
      }
    };
    migrateData();
  }, []);

  // --- REAL-TIME FIRESTORE SUBSCRIPTIONS & NOTIFICATIONS ---
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }

    // 1. Subscribe to POS Orders
    const unsubscribeOrders = subscribeToPOSOrders((orders) => {
      setPosOrders(orders as POSOrder[]);
    });

    // 2. Subscribe to POS Open Tabs
    const unsubscribeTabs = subscribeToOpenTabs((tabs) => {
      setOpenTabs(tabs as OpenTab[]);
    });

    // 3. Subscribe to POS Sessions
    const unsubscribeSessions = subscribeToPOSSessions((sessions) => {
      const typedSessions = sessions as CashSession[];
      setAllSessions(typedSessions);
      const active = typedSessions.find(s => s.status === 'abierta');
      setCurrentSession(active || null);
    });

    // 4. Subscribe to Public Store Online Orders for Real-Time Alerts
    let isInitialLoad = true;
    const initialSeen = getSeenOnlineOrderIds();

    const unsubscribeOnlineOrders = subscribeToOrders((orders: Order[]) => {
      setOnlineOrders(orders);

      if (isInitialLoad) {
        // Mark all existing orders as seen on initial load to avoid alerting pre-existing orders
        orders.forEach(o => {
          if (o.id) initialSeen.add(o.id);
        });
        try {
          localStorage.setItem('elreydelossnacks_seen_online_orders', JSON.stringify(Array.from(initialSeen)));
        } catch {}
        isInitialLoad = false;
        return;
      }

      // Detect newly arrived online orders
      const currentSeen = getSeenOnlineOrderIds();
      const newArrivals = orders.filter(o => o.id && !currentSeen.has(o.id) && o.status !== 'cancelado');

      if (newArrivals.length > 0) {
        const latest = newArrivals[0];

        // 1. Play alert chime sound
        playNewOrderSound();

        // 2. Mark seen in localStorage
        newArrivals.forEach(o => {
          if (o.id) markOnlineOrderIdSeen(o.id);
        });

        // 3. Set visual toast/banner
        setNewOrderNotification({
          id: latest.id,
          customerName: latest.customerName || 'Cliente Online',
          totalPrice: latest.totalPrice || 0,
          deliveryType: latest.deliveryType === 'domicilio' ? 'A Domicilio' : 'Para Recoger',
          itemsCount: latest.items?.reduce((sum, item) => sum + item.qty, 0) || 0
        });

        // 4. Trigger OS Notification
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('🚨 ¡Nuevo Pedido Online!', {
              body: `${latest.customerName || 'Cliente'} - $${latest.totalPrice?.toFixed(2)} (${latest.deliveryType === 'domicilio' ? 'A Domicilio' : 'Recoger'})`,
              icon: '/favicon.ico'
            });
          } catch (e) {
            console.error('OS Notification error:', e);
          }
        }
      }
    });

    return () => {
      unsubscribeOrders();
      unsubscribeTabs();
      unsubscribeSessions();
      unsubscribeOnlineOrders();
    };
  }, []);

  // Sync Orders (calls Firebase Firestore save)
  const saveOrdersToLocalStorage = async (updatedOrders: POSOrder[]) => {
    for (const order of updatedOrders) {
      await savePOSOrder(order);
    }
  };

  // Sync Open Tabs (calls Firebase Firestore save/delete)
  const saveOpenTabsToLocalStorage = async (updatedTabs: OpenTab[]) => {
    const previousIds = openTabs.map(t => t.id);
    const currentIds = updatedTabs.map(t => t.id);
    const deletedIds = previousIds.filter(id => !currentIds.includes(id));

    for (const id of deletedIds) {
      await deleteOpenTab(id);
    }
    for (const tab of updatedTabs) {
      await saveOpenTab(tab);
    }
  };

  // Sync Current Session (calls Firebase Firestore save)
  const syncSessionToStorage = async (session: CashSession | null) => {
    setCurrentSession(session);
    if (session) {
      await savePOSSession(session);
    }
  };

  // --- HELPERS ---
  const formatMoney = (amount: number) => {
    return `$${Number(amount || 0).toFixed(2)}`;
  };

  const formatDateFriendly = (dateStr: string, timeStr: string) => {
    try {
      const [year, month, day] = dateStr.split('-');
      const [hours, minutes] = timeStr.split(':');
      const hourNum = parseInt(hours);
      const ampm = hourNum >= 12 ? 'p.m.' : 'a.m.';
      const displayHour = hourNum % 12 === 0 ? 12 : hourNum % 12;
      return `${day}/${month}/${year} - ${String(displayHour).padStart(2, '0')}:${minutes} ${ampm}`;
    } catch (e) {
      return `${dateStr} - ${timeStr}`;
    }
  };

  // Get current date string in local time (YYYY-MM-DD)
  const getLocalDateString = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  // Get current time string (HH:MM)
  const getLocalTimeString = () => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  // --- CAJA CHICA LOGIC ---
  const handleOpenCashSession = () => {
    const amt = parseFloat(openingAmountInput);
    if (isNaN(amt) || amt < 0) {
      showToast('Por favor introduce un fondo inicial válido.', 'error');
      return;
    }

    const newSession: CashSession = {
      id: 'session-' + Date.now(),
      date: getLocalDateString(),
      openingAmount: amt,
      closingAmountExpected: amt,
      inflows: [],
      outflows: [],
      status: 'abierta',
      openedAt: `${getLocalDateString()} ${getLocalTimeString()}`,
      openedBy: userRole === 'employee' ? (settings?.employeeUsername || 'Empleado TPV') : 'Administrador General'
    };

    syncSessionToStorage(newSession);
    setIsOpeningModalOpen(false);
  };

  const handleRegisterMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSession) return;

    const amount = parseFloat(cashMovementAmount);
    if (isNaN(amount) || amount <= 0) {
      showToast('Monto inválido.', 'error');
      return;
    }

    if (!cashMovementConcept.trim()) {
      showToast('Por favor indica un concepto.', 'error');
      return;
    }

    const movement: CashMovement = {
      id: 'mov-' + Date.now(),
      type: cashMovementType,
      amount,
      concept: cashMovementConcept,
      time: getLocalTimeString()
    };

    const updatedSession = { ...currentSession };
    if (cashMovementType === 'ingreso') {
      updatedSession.inflows = [...updatedSession.inflows, movement];
      updatedSession.closingAmountExpected += amount;
    } else {
      updatedSession.outflows = [...updatedSession.outflows, movement];
      updatedSession.closingAmountExpected -= amount;
    }

    syncSessionToStorage(updatedSession);
    setCashMovementAmount('');
    setCashMovementConcept('');
    showToast('Movimiento registrado con éxito.', 'success');
  };

  const handleCloseCashSession = () => {
    if (!currentSession) return;
    const realCash = parseFloat(realCashInput);
    if (isNaN(realCash) || realCash < 0) {
      showToast('Por favor introduce un monto de efectivo real en caja.', 'error');
      return;
    }

    const expectedCash = getExpectedCash();
    const diff = realCash - expectedCash;

    const updatedSession: CashSession = {
      ...currentSession,
      closingAmountExpected: expectedCash,
      closingAmountReal: realCash,
      diferencia: diff,
      status: 'cerrada',
      closedAt: `${getLocalDateString()} ${getLocalTimeString()}`,
      closedBy: currentEmployee ? currentEmployee.nombre : (userRole === 'employee' || userRole === 'cajero' ? (settings?.employeeUsername || 'Empleado TPV') : 'Administrador General')
    };

    syncSessionToStorage(updatedSession);
    setCurrentSession(null);
    setRealCashInput('');
    setIsClosingModalOpen(false);

    if (diff === 0) {
      showToast('✓ Caja cerrada con éxito. Cuadre perfecto ($0.00).', 'success');
    } else if (diff < 0) {
      showToast(`⚠️ Caja cerrada con FALTANTE de -$${Math.abs(diff).toFixed(2)}.`, 'error');
    } else {
      showToast(`ℹ️ Caja cerrada con SOBRANTE de +$${diff.toFixed(2)}.`, 'success');
    }
  };

  // Calculate expected cash in active session
  const getExpectedCash = () => {
    if (!currentSession) return 0;
    
    // Cash sales today in this active session
    const sessionStartTime = new Date(currentSession.openedAt).getTime();
    const todayCashSales = posOrders
      .filter(o => {
        const orderTime = new Date(`${o.date}T${o.time}`).getTime();
        return o.status === 'completado' && 
               o.paymentMethod === 'efectivo' && 
               orderTime >= sessionStartTime;
      })
      .reduce((sum, o) => sum + o.totalPrice, 0);

    const extraInflows = currentSession.inflows.reduce((sum, m) => sum + m.amount, 0);
    const extraOutflows = currentSession.outflows.reduce((sum, m) => sum + m.amount, 0);

    return currentSession.openingAmount + todayCashSales + extraInflows - extraOutflows;
  };

  // --- CART & ORDER LOGIC ---
  const addToCart = (product: Product, variant?: { name: string; price: number } | null, extras: { name: string; price: number }[] = []) => {
    // Generate unique ID for this cart item based on product ID, variant, and extras
    const variantPart = variant ? `-${variant.name}` : '';
    const extrasPart = extras.length > 0 ? `-${extras.map(e => e.name).sort().join(',')}` : '';
    const cartItemId = `${product.id}${variantPart}${extrasPart}`;

    // Base price
    let unitPrice = product.offerPrice !== undefined && product.offerPrice > 0 ? product.offerPrice : product.price;
    if (variant) {
      unitPrice = variant.price;
    }
    const extrasTotal = extras.reduce((sum, e) => sum + e.price, 0);
    unitPrice += extrasTotal;

    const existingIndex = cart.findIndex(item => item.id === cartItemId);

    if (existingIndex >= 0) {
      const updatedCart = [...cart];
      updatedCart[existingIndex].qty += 1;
      setCart(updatedCart);
    } else {
      setCart([...cart, { 
        id: cartItemId, 
        product, 
        qty: 1, 
        price: unitPrice,
        selectedVariant: variant || undefined,
        selectedExtras: extras.length > 0 ? extras : undefined
      }]);
    }
  };

  const updateCartQty = (cartItemId: string, delta: number) => {
    const existingIndex = cart.findIndex(item => item.id === cartItemId);
    if (existingIndex >= 0) {
      const updatedCart = [...cart];
      updatedCart[existingIndex].qty += delta;
      if (updatedCart[existingIndex].qty <= 0) {
        updatedCart.splice(existingIndex, 1);
      }
      setCart(updatedCart);
    }
  };

  const removeFromCart = (cartItemId: string) => {
    setCart(cart.filter(item => item.id !== cartItemId));
  };

  const getModalProductUnitPrice = () => {
    if (!optionsModalProduct) return 0;
    let price = (optionsModalProduct.offerPrice !== undefined && optionsModalProduct.offerPrice > 0)
      ? optionsModalProduct.offerPrice
      : optionsModalProduct.price;
    if (selectedVariant) {
      price = selectedVariant.price;
    }
    const extrasSum = selectedExtras.reduce((sum, e) => sum + e.price, 0);
    return price + extrasSum;
  };

  const addCustomItem = () => {
    const price = parseFloat(customItemPrice);
    if (!customItemName.trim() || isNaN(price) || price <= 0) {
      showToast('Por favor ingresa un nombre y precio válidos.', 'error');
      return;
    }

    const customProduct: Product = {
      id: 'custom-' + Date.now(),
      categoryId: 'custom',
      name: customItemName,
      desc: 'Producto rápido POS',
      price: price,
      img: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?ixlib=rb-1.2.1&auto=format&fit=crop&w=200&q=80',
      gallery: [],
      tags: [],
      status: 'disponible',
      order: 999,
      variants: [],
      extras: []
    };

    const cartItemId = 'custom-item-' + Date.now();
    setCart([...cart, { id: cartItemId, product: customProduct, qty: 1, price }]);
    setCustomItemName('');
    setCustomItemPrice('');
    setShowCustomItemModal(false);
  };

  const handleProductClick = (product: Product) => {
    const hasVariants = product.variants && product.variants.length > 0;
    const hasExtras = product.extras && product.extras.length > 0;

    if (hasVariants || hasExtras) {
      setOptionsModalProduct(product);
      setSelectedVariant(product.variants && product.variants.length > 0 ? product.variants[0] : null);
      setSelectedExtras([]);
    } else {
      addToCart(product);
    }
  };

  const handleStartNewSale = () => {
    setOrderType('llevar'); // default is para llevar
    setSelectedTable('');
    setCustomTableInput('');
    setActiveTabId(null);
    setIsCreatingOrder(true); // directly start the order!
    setIsOrderTypeModalOpen(false);
  };

  const handleChooseTableAndSave = (tableName: string) => {
    const nowStr = `${getLocalDateString()} ${getLocalTimeString()}`;
    const newTab: OpenTab = {
      id: 'tab-' + Date.now(),
      tableName: tableName,
      cart: cart,
      createdAt: nowStr,
      updatedAt: nowStr
    };
    const updatedTabs = [newTab, ...openTabs];
    saveOpenTabsToLocalStorage(updatedTabs);
    showToast(`Pedido guardado en "${tableName}".`, 'success');
    
    // Reset flow
    setCart([]);
    setOrderType(null);
    setSelectedTable('');
    setActiveTabId(null);
    setCustomTableInput('');
    setIsCreatingOrder(false);
    setShowSaveToTableModal(false);
  };

  const resetPOSSaleFlow = () => {
    setCart([]);
    setOrderType(null);
    setSelectedTable('');
    setActiveTabId(null);
    setCustomTableInput('');
    setIsCreatingOrder(false);
    setIsCheckoutDrawerOpen(false);
  };

  const handleSaveOpenTab = () => {
    if (cart.length === 0) {
      showToast('El carrito está vacío.', 'error');
      return;
    }

    let updatedTabs: OpenTab[] = [];
    const nowStr = `${getLocalDateString()} ${getLocalTimeString()}`;

    if (activeTabId) {
      // Update existing open tab
      updatedTabs = openTabs.map(tab => {
        if (tab.id === activeTabId) {
          return {
            ...tab,
            cart: cart,
            updatedAt: nowStr
          };
        }
        return tab;
      });
      showToast(`Mesa "${selectedTable}" actualizada con éxito.`, 'success');
    } else {
      // Create a new open tab
      const newTab: OpenTab = {
        id: 'tab-' + Date.now(),
        tableName: selectedTable || 'Mesa S/N',
        cart: cart,
        createdAt: nowStr,
        updatedAt: nowStr
      };
      updatedTabs = [newTab, ...openTabs];
      showToast(`Mesa "${selectedTable}" guardada abierta.`, 'success');
    }

    saveOpenTabsToLocalStorage(updatedTabs);

    // Clear cart and return to POS main screen
    setCart([]);
    setOrderType(null);
    setSelectedTable('');
    setActiveTabId(null);
    setCustomTableInput('');
    setIsCreatingOrder(false);
  };

  const handleAddMoreToTab = (tab: OpenTab) => {
    setCart(tab.cart);
    setOrderType('comer_aqui');
    setSelectedTable(tab.tableName);
    setActiveTabId(tab.id);
    setCustomTableInput(tab.tableName.match(/^Mesa \d$/) ? '' : tab.tableName);
    setIsCreatingOrder(true);
  };

  const handlePayAndCloseTab = (tab: OpenTab) => {
    setCart(tab.cart);
    setOrderType('comer_aqui');
    setSelectedTable(tab.tableName);
    setActiveTabId(tab.id);
    setCustomTableInput(tab.tableName.match(/^Mesa \d$/) ? '' : tab.tableName);
    setIsCreatingOrder(true);
    setIsCheckoutDrawerOpen(true);
  };

  const handleDeleteTab = (tabId: string, tableName: string) => {
    if (!isAdmin) {
      showToast('⚠️ Solo los administradores pueden eliminar mesas.', 'error');
      return;
    }
    handleConfirmAction(
      'Eliminar Mesa',
      `¿Estás seguro de eliminar la mesa "${tableName}"? Se cancelará el pedido pendiente.`,
      () => {
        const updated = openTabs.filter(t => t.id !== tabId);
        saveOpenTabsToLocalStorage(updated);
        showToast(`Mesa "${tableName}" eliminada con éxito.`, 'success');
      }
    );
  };

  const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);

  // Calculate Cash Change
  const getCashChange = () => {
    const received = parseFloat(cashReceivedInput);
    if (isNaN(received)) return 0;
    return Math.max(0, received - cartTotal);
  };

  // Determine if cash is sufficient
  const isCashSufficient = () => {
    if (selectedPaymentMethod !== 'efectivo') return true;
    const received = parseFloat(cashReceivedInput);
    if (isNaN(received)) return false;
    return received >= cartTotal;
  };

  const handlePrintTicket = () => {
    try {
      let printIframe = document.getElementById('receipt-print-iframe') as HTMLIFrameElement;
      if (!printIframe) {
        printIframe = document.createElement('iframe');
        printIframe.id = 'receipt-print-iframe';
        printIframe.style.position = 'fixed';
        printIframe.style.right = '0';
        printIframe.style.bottom = '0';
        printIframe.style.width = '0';
        printIframe.style.height = '0';
        printIframe.style.border = '0';
        document.body.appendChild(printIframe);
      }

      const iframeWindow = printIframe.contentWindow;
      const iframeDocument = printIframe.contentDocument || printIframe.contentWindow?.document;

      if (!iframeWindow || !iframeDocument) {
        window.focus();
        window.print();
        return;
      }

      const ticketElement = document.querySelector('.thermal-ticket');
      if (!ticketElement) {
        window.focus();
        window.print();
        return;
      }

      const ticketHtml = ticketElement.innerHTML;
      
      const styles = `
        <html>
          <head>
            <title>Imprimir Ticket</title>
            <style>
              @page {
                margin: 0;
                size: auto;
              }
              body {
                background: white !important;
                color: black !important;
                margin: 0 !important;
                padding: 12px !important;
                font-family: 'Courier New', Courier, monospace !important;
                font-size: 11px !important;
                line-height: 1.25 !important;
                width: ${ticketWidth === '58mm' ? '220px' : ticketWidth === '80mm' ? '300px' : '100%'} !important;
                max-width: 100% !important;
              }
              .text-center { text-align: center !important; }
              .text-left { text-align: left !important; }
              .text-right { text-align: right !important; }
              .font-black { font-weight: 900 !important; }
              .font-bold { font-weight: bold !important; }
              .font-mono { font-family: 'Courier New', Courier, monospace !important; }
              .uppercase { text-transform: uppercase !important; }
              .tracking-wider { letter-spacing: 0.05em !important; }
              .leading-tight { line-height: 1.15 !important; }
              .border-b { border-bottom: 1px solid rgba(0,0,0,0.15) !important; }
              .border-t { border-top: 1px solid rgba(0,0,0,0.15) !important; }
              .border-dashed { border-style: dashed !important; }
              .pb-3 { padding-bottom: 12px !important; }
              .pt-3 { padding-top: 12px !important; }
              .pt-1 { padding-top: 4px !important; }
              .py-1 { padding-top: 4px !important; padding-bottom: 4px !important; }
              .pb-2 { padding-bottom: 8px !important; }
              .pl-3 { padding-left: 12px !important; }
              .space-y-1 > * + * { margin-top: 4px !important; }
              .space-y-3 > * + * { margin-top: 12px !important; }
              .space-y-0.5 > * + * { margin-top: 2px !important; }
              .space-y-1.5 > * + * { margin-top: 6px !important; }
              .flex { display: flex !important; }
              .justify-center { justify-content: center !important; }
              .justify-between { justify-content: space-between !important; }
              .items-start { align-items: flex-start !important; }
              .items-center { align-items: center !important; }
              .mb-1 { margin-bottom: 4px !important; }
              .mt-1 { margin-top: 4px !important; }
              .h-12 { height: 48px !important; }
              .object-contain { object-fit: contain !important; }
              .filter { filter: grayscale(1) contrast(2) !important; }
              .whitespace-nowrap { white-space: nowrap !important; }
              .text-xs { font-size: 12px !important; }
              .text-[9px] { font-size: 9px !important; }
              .text-[10px] { font-size: 10px !important; }
              .text-[11px] { font-size: 11px !important; }
              .text-[9.5px] { font-size: 9.5px !important; }
              .text-[8.5px] { font-size: 8.5px !important; }
              .text-[8px] { font-size: 8px !important; }
              .text-black { color: black !important; }
              .text-gray-500 { color: #555555 !important; }
              .text-gray-600 { color: #444444 !important; }
              .text-gray-400 { color: #666666 !important; }
              .border { border: 1px solid rgba(0,0,0,0.15) !important; }
              .rounded { border-radius: 4px !important; }
            </style>
          </head>
          <body>
            <div>${ticketHtml}</div>
            <script>
              window.focus();
              setTimeout(function() {
                window.print();
              }, 250);
            </script>
          </body>
        </html>
      `;

      iframeDocument.open();
      iframeDocument.write(styles);
      iframeDocument.close();
    } catch (e) {
      console.error("Failed to print via iframe, falling back to window.print():", e);
      window.focus();
      window.print();
    }
  };

  const handlePrintFullReport = () => {
    try {
      const data = getReportsData();
      let printIframe = document.getElementById('report-print-iframe') as HTMLIFrameElement;
      if (!printIframe) {
        printIframe = document.createElement('iframe');
        printIframe.id = 'report-print-iframe';
        printIframe.style.position = 'fixed';
        printIframe.style.right = '0';
        printIframe.style.bottom = '0';
        printIframe.style.width = '0';
        printIframe.style.height = '0';
        printIframe.style.border = '0';
        document.body.appendChild(printIframe);
      }

      const iframeWindow = printIframe.contentWindow;
      const iframeDocument = printIframe.contentDocument || printIframe.contentWindow?.document;

      if (!iframeWindow || !iframeDocument) {
        showToast("No se pudo iniciar el módulo de impresión. Intenta de nuevo.", "error");
        return;
      }

      let periodLabel = '';
      if (reportPeriod === 'diario') periodLabel = 'HOY (' + getLocalDateString() + ')';
      else if (reportPeriod === 'semanal') periodLabel = 'ÚLTIMOS 7 DÍAS';
      else if (reportPeriod === 'mensual') periodLabel = 'ÚLTIMOS 30 DÍAS';
      else periodLabel = `RANGO PERSONALIZADO: ${reportStartDate} al ${reportEndDate}`;

      const totalValue = data.totalSales || 1;
      const cashPct = ((data.cash / totalValue) * 100).toFixed(0);
      const transferPct = ((data.transfer / totalValue) * 100).toFixed(0);
      const cardPct = ((data.card / totalValue) * 100).toFixed(0);

      const itemsHtml = data.topProducts.map((p, idx) => `
        <tr>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: center;">#${idx + 1}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; font-weight: bold;">${p.name}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: center;">${p.qty}</td>
          <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right; font-family: monospace;">${formatMoney(p.sales)}</td>
        </tr>
      `).join('');

      const ordersHtml = data.rawOrders.map((o) => {
        const orderItemsStr = o.items.map(it => `${it.qty}x ${it.name}${it.selectedVariant ? ` (${it.selectedVariant.name})` : ''}`).join(', ');
        return `
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-family: monospace; font-size: 10px;">#${o.id.slice(-8).toUpperCase()}</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${o.date} ${o.time}</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee; font-size: 11px;">${orderItemsStr}</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center; text-transform: uppercase; font-size: 10px;">${o.paymentMethod}</td>
            <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right; font-family: monospace; font-weight: bold;">${formatMoney(o.totalPrice)}</td>
          </tr>
        `;
      }).join('');

      const content = `
        <html>
          <head>
            <title>Reporte de Ventas - El Rey de los Snacks</title>
            <style>
              @page {
                size: letter;
                margin: 1.5cm;
              }
              body {
                font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
                color: #333;
                line-height: 1.4;
                margin: 0;
                padding: 0;
                font-size: 12px;
              }
              .header {
                text-align: center;
                border-bottom: 3px double #333;
                padding-bottom: 15px;
                margin-bottom: 20px;
              }
              .header h1 {
                margin: 0 0 5px 0;
                font-size: 24px;
                letter-spacing: 1px;
                text-transform: uppercase;
              }
              .header h2 {
                margin: 0;
                font-size: 14px;
                color: #666;
                font-weight: normal;
                text-transform: uppercase;
              }
              .meta-info {
                display: flex;
                justify-content: space-between;
                margin-bottom: 20px;
                background: #f9f9f9;
                padding: 10px;
                border: 1px solid #eee;
                border-radius: 6px;
              }
              .meta-item {
                font-size: 11px;
              }
              .section-title {
                font-size: 14px;
                font-weight: bold;
                text-transform: uppercase;
                border-bottom: 2px solid #333;
                padding-bottom: 4px;
                margin: 25px 0 12px 0;
                letter-spacing: 0.5px;
              }
              .kpis {
                display: grid;
                grid-template-columns: repeat(4, 1fr);
                gap: 15px;
                margin-bottom: 25px;
              }
              .kpi-card {
                border: 1px solid #ddd;
                border-radius: 6px;
                padding: 12px;
                background: #fff;
              }
              .kpi-card .title {
                font-size: 9px;
                text-transform: uppercase;
                color: #777;
                font-weight: bold;
              }
              .kpi-card .value {
                font-size: 18px;
                font-weight: bold;
                margin-top: 5px;
                font-family: monospace;
              }
              .kpi-card .sub {
                font-size: 10px;
                color: #999;
                margin-top: 3px;
              }
              table {
                width: 100%;
                border-collapse: collapse;
                margin-bottom: 20px;
              }
              th {
                background: #f0f0f0;
                padding: 8px;
                font-weight: bold;
                text-transform: uppercase;
                font-size: 11px;
                border-bottom: 2px solid #ddd;
              }
              .footer {
                text-align: center;
                margin-top: 50px;
                font-size: 10px;
                color: #888;
                border-top: 1px solid #eee;
                padding-top: 15px;
              }
              .payment-bar-container {
                display: flex;
                height: 12px;
                background-color: #eee;
                border-radius: 6px;
                overflow: hidden;
                margin: 8px 0;
              }
              .payment-bar-cash { background-color: #10b981; height: 100%; }
              .payment-bar-transfer { background-color: #3b82f6; height: 100%; }
              .payment-bar-card { background-color: #a855f7; height: 100%; }
              .legend {
                display: flex;
                justify-content: center;
                gap: 20px;
                font-size: 11px;
                margin-top: 10px;
              }
              .legend-item {
                display: flex;
                align-items: center;
                gap: 5px;
              }
              .legend-color {
                width: 10px;
                height: 10px;
                border-radius: 50%;
              }
            </style>
          </head>
          <body>
            <div class="header">
              <h1>El Rey de los Snacks</h1>
              <h2>Reporte de Ventas y Analítica Comercial</h2>
            </div>

            <div class="meta-info">
              <div class="meta-item">
                <strong>Periodo:</strong> ${periodLabel}
              </div>
              <div class="meta-item">
                <strong>Fecha Generación:</strong> ${new Date().toLocaleString('es-MX')}
              </div>
            </div>

            <div class="kpis">
              <div class="kpi-card">
                <div class="title">Ventas Netas</div>
                <div class="value" style="color: #333;">${formatMoney(data.totalSales)}</div>
                <div class="sub">${data.count} Transacciones</div>
              </div>
              <div class="kpi-card">
                <div class="title">Efectivo</div>
                <div class="value" style="color: #10b981;">${formatMoney(data.cash)}</div>
                <div class="sub">${cashPct}% del total</div>
              </div>
              <div class="kpi-card">
                <div class="title">Transferencia</div>
                <div class="value" style="color: #3b82f6;">${formatMoney(data.transfer)}</div>
                <div class="sub">${transferPct}% del total</div>
              </div>
              <div class="kpi-card">
                <div class="title">Tarjeta</div>
                <div class="value" style="color: #a855f7;">${formatMoney(data.card)}</div>
                <div class="sub">${cardPct}% del total</div>
              </div>
            </div>

            <div class="section-title">Distribución de Métodos de Pago</div>
            <div class="payment-bar-container">
              <div class="payment-bar-cash" style="width: ${cashPct}%" title="Efectivo: ${cashPct}%"></div>
              <div class="payment-bar-transfer" style="width: ${transferPct}%" title="Transferencia: ${transferPct}%"></div>
              <div class="payment-bar-card" style="width: ${cardPct}%" title="Tarjeta: ${cardPct}%"></div>
            </div>
            <div class="legend">
              <div class="legend-item">
                <span class="legend-color" style="background-color: #10b981;"></span>
                <span>Efectivo: <strong>${formatMoney(data.cash)}</strong> (${cashPct}%)</span>
              </div>
              <div class="legend-item">
                <span class="legend-color" style="background-color: #3b82f6;"></span>
                <span>Transferencia: <strong>${formatMoney(data.transfer)}</strong> (${transferPct}%)</span>
              </div>
              <div class="legend-item">
                <span class="legend-color" style="background-color: #a855f7;"></span>
                <span>Tarjeta: <strong>${formatMoney(data.card)}</strong> (${cardPct}%)</span>
              </div>
            </div>

            <div class="section-title">Top 5 Productos Más Vendidos</div>
            <table>
              <thead>
                <tr>
                  <th style="width: 80px;">Rango</th>
                  <th>Nombre de Producto</th>
                  <th style="width: 120px;">Cantidad Vendida</th>
                  <th style="width: 150px; text-align: right;">Ventas Netas</th>
                </tr>
              </thead>
              <tbody>
                ${itemsHtml || '<tr><td colspan="4" style="text-align: center; padding: 15px; color: #888;">No se registraron ventas en este periodo.</td></tr>'}
              </tbody>
            </table>

            <div class="section-title">Historial Detallado de Transacciones</div>
            <table>
              <thead>
                <tr>
                  <th style="width: 100px;">Folio Venta</th>
                  <th style="width: 140px;">Fecha y Hora</th>
                  <th>Detalle de Productos</th>
                  <th style="width: 100px;">Método Pago</th>
                  <th style="width: 120px; text-align: right;">Total</th>
                </tr>
              </thead>
              <tbody>
                ${ordersHtml || '<tr><td colspan="5" style="text-align: center; padding: 15px; color: #888;">No se registraron transacciones en este periodo.</td></tr>'}
              </tbody>
            </table>

            <div class="footer">
              <p>Reporte Oficial de Ventas - El Rey de los Snacks</p>
              <p>© ${new Date().getFullYear()} - Sistema Punto de Venta Inteligente</p>
            </div>

            <script>
              window.focus();
              setTimeout(function() {
                window.print();
              }, 400);
            </script>
          </body>
        </html>
      `;

      iframeDocument.open();
      iframeDocument.write(content);
      iframeDocument.close();
    } catch (e) {
      console.error("Failed to generate report PDF:", e);
      showToast("Hubo un error al generar el reporte imprimible.", "error");
    }
  };

  const handleRegisterSale = async () => {
    if (isProcessingSale) return;
    if (cart.length === 0) {
      showToast('El carrito está vacío.', 'error');
      return;
    }

    if (!currentSession) {
      showToast('Debes tener una sesión de caja abierta para registrar ventas.', 'error');
      setActivePOSTab('caja');
      setIsCheckoutDrawerOpen(false);
      setIsCreatingOrder(false);
      return;
    }

    if (selectedPaymentMethod === 'efectivo' && !isCashSufficient()) {
      showToast('El efectivo recibido es insuficiente para cubrir el total.', 'error');
      return;
    }

    try {
      setIsProcessingSale(true);
      const newOrder: POSOrder = {
        id: 'pos-' + Date.now(),
        items: cart.map(item => ({
          id: item.product.id,
          name: item.product.name,
          qty: item.qty,
          price: item.price,
          total: item.price * item.qty,
          selectedVariant: item.selectedVariant,
          selectedExtras: item.selectedExtras
        })),
        paymentMethod: selectedPaymentMethod,
        totalPrice: cartTotal,
        date: getLocalDateString(),
        time: getLocalTimeString(),
        status: 'completado',
        orderType: orderType || 'llevar',
        tableName: selectedTable || undefined,
        operatorName: userRole === 'employee' ? (settings?.employeeUsername || 'Empleado TPV') : 'Administrador General',
        operatorRole: userRole
      };

      const updatedOrders = [newOrder, ...posOrders];
      await saveOrdersToLocalStorage(updatedOrders);

      // Update Expected cash in current session if payment method is cash
      if (selectedPaymentMethod === 'efectivo') {
        const updatedSession = { ...currentSession };
        updatedSession.closingAmountExpected += cartTotal;
        await syncSessionToStorage(updatedSession);
      }

      // If order comes from an open tab, remove it
      if (activeTabId) {
        const updatedTabs = openTabs.filter(t => t.id !== activeTabId);
        await saveOpenTabsToLocalStorage(updatedTabs);
      }

      // Save for success dialog
      setLastSuccessOrder(newOrder);

      // Auto-Print Thermal Ticket if enabled
      const pConfig = getPrinterConfig();
      if (pConfig.autoPrint) {
        try {
          await printReceipt({
            id: newOrder.id,
            date: newOrder.date,
            time: newOrder.time,
            orderType: newOrder.orderType,
            tableName: newOrder.tableName,
            items: newOrder.items,
            totalPrice: newOrder.totalPrice,
            paymentMethod: newOrder.paymentMethod,
            cashGiven: selectedPaymentMethod === 'efectivo' && cashReceivedInput ? parseFloat(cashReceivedInput) : undefined,
            change: selectedPaymentMethod === 'efectivo' && cashReceivedInput ? (parseFloat(cashReceivedInput) - cartTotal) : undefined,
            businessName: settings?.business?.nombre,
            businessAddress: settings?.business?.direccion,
            businessPhone: settings?.business?.telefono
          });
        } catch (printErr) {
          console.error("Auto-print error:", printErr);
          showToast('Venta cobrada con éxito. No se pudo imprimir el ticket automáticamente.', 'success');
        }
      }
      
      // Reset states
      setCart([]);
      setCashReceivedInput('');
      setOrderType(null);
      setSelectedTable('');
      setActiveTabId(null);
      setCustomTableInput('');
      setIsCheckoutDrawerOpen(false);
      showToast('✓ Venta cobrada con éxito.', 'success');
    } catch (err) {
      console.error("Error processing sale:", err);
      showToast('Error al registrar el cobro: ' + formatErrorMessage(err), 'error');
    } finally {
      setIsProcessingSale(false);
    }
  };

  const handleCancelOrder = (orderId: string) => {
    if (!isAdmin) {
      showToast('⚠️ Solo los administradores pueden cancelar ventas.', 'error');
      return;
    }

    handleConfirmAction(
      'Cancelar Venta',
      '¿Estás seguro de cancelar esta venta del día? El monto será descontado de los totales.',
      () => {
        const updatedOrders = posOrders.map(o => {
          if (o.id === orderId) {
            return { ...o, status: 'cancelado' as const };
          }
          return o;
        });

        saveOrdersToLocalStorage(updatedOrders);

        // If it was cash and there is an active session, adjust the session
        const canceledOrder = posOrders.find(o => o.id === orderId);
        if (canceledOrder && canceledOrder.paymentMethod === 'efectivo' && currentSession) {
          const updatedSession = { ...currentSession };
          updatedSession.closingAmountExpected -= canceledOrder.totalPrice;
          syncSessionToStorage(updatedSession);
        }

        showToast('Venta cancelada correctamente.', 'success');
        if (selectedOrderForDetail?.id === orderId) {
          setSelectedOrderForDetail(null);
        }
      }
    );
  };

  const handleClearAllPOSOrders = async () => {
    if (!isAdmin) {
      showToast('⚠️ Solo los administradores pueden borrar el historial.', 'error');
      return;
    }

    handleConfirmAction(
      'Borrar Todo',
      '⚠️ ¿Estás seguro de que deseas eliminar permanentemente TODAS las ventas registradas en el TPV? Esta acción no se puede deshacer.',
      async () => {
        try {
          await clearAllPOSOrders();
          setSelectedOrderForDetail(null);
          showToast('Se han borrado todas las ventas del TPV de manera permanente.', 'success');
        } catch (err: any) {
          showToast('Error al borrar las ventas: ' + err.message, 'error');
        }
      }
    );
  };

  // --- FILTERS ---
  const filteredProducts = products.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(posSearch.toLowerCase()) || 
                          (p.desc && p.desc.toLowerCase().includes(posSearch.toLowerCase()));
    const matchesCategory = posCategoryFilter === 'Todos' || p.categoryId === posCategoryFilter;
    return matchesSearch && matchesCategory;
  });

  // Today's total sales by payment method
  const getSalesTotalsToday = () => {
    const todayStr = getLocalDateString();
    const todayOrders = posOrders.filter(o => o.date === todayStr && o.status === 'completado');

    const efectivo = todayOrders.filter(o => o.paymentMethod === 'efectivo').reduce((sum, o) => sum + o.totalPrice, 0);
    const transferencia = todayOrders.filter(o => o.paymentMethod === 'transferencia').reduce((sum, o) => sum + o.totalPrice, 0);
    const tarjeta = todayOrders.filter(o => o.paymentMethod === 'tarjeta').reduce((sum, o) => sum + o.totalPrice, 0);
    const total = efectivo + transferencia + tarjeta;

    return { efectivo, transferencia, tarjeta, total, count: todayOrders.length };
  };

  const todayTotals = getSalesTotalsToday();

  // --- REPORTING LOGIC ---
  const getReportsData = () => {
    const activeOrders = posOrders.filter(o => o.status === 'completado');
    const now = new Date();
    let filtered: POSOrder[] = [];

    if (reportPeriod === 'diario') {
      const todayStr = getLocalDateString();
      filtered = activeOrders.filter(o => o.date === todayStr);
    } else if (reportPeriod === 'semanal') {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(now.getDate() - 7);
      filtered = activeOrders.filter(o => new Date(o.date).getTime() >= sevenDaysAgo.getTime());
    } else if (reportPeriod === 'mensual') {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(now.getDate() - 30);
      filtered = activeOrders.filter(o => new Date(o.date).getTime() >= thirtyDaysAgo.getTime());
    } else if (reportPeriod === 'personalizado') {
      const start = new Date(reportStartDate + 'T00:00:00');
      const end = new Date(reportEndDate + 'T23:59:59');
      filtered = activeOrders.filter(o => {
        const oDate = new Date(o.date + 'T12:00:00'); // midday to avoid offset shifting issues
        return oDate >= start && oDate <= end;
      });
    }

    const cash = filtered.filter(o => o.paymentMethod === 'efectivo').reduce((sum, o) => sum + o.totalPrice, 0);
    const transfer = filtered.filter(o => o.paymentMethod === 'transferencia').reduce((sum, o) => sum + o.totalPrice, 0);
    const card = filtered.filter(o => o.paymentMethod === 'tarjeta').reduce((sum, o) => sum + o.totalPrice, 0);
    const totalSales = cash + transfer + card;

    const productSalesMap: Record<string, { name: string; qty: number; sales: number }> = {};
    filtered.forEach(o => {
      o.items.forEach(it => {
        if (!productSalesMap[it.name]) {
          productSalesMap[it.name] = { name: it.name, qty: 0, sales: 0 };
        }
        productSalesMap[it.name].qty += it.qty;
        productSalesMap[it.name].sales += it.total;
      });
    });

    const topProducts = Object.values(productSalesMap)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    const dailyDataMap: Record<string, number> = {};
    const labelList: string[] = [];
    
    if (reportPeriod === 'diario' || reportPeriod === 'semanal') {
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(now.getDate() - i);
        const dayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dailyDataMap[dayStr] = 0;
        labelList.push(dayStr);
      }
      activeOrders.forEach(o => {
        if (dailyDataMap[o.date] !== undefined) {
          dailyDataMap[o.date] += o.totalPrice;
        }
      });
    } else if (reportPeriod === 'mensual') {
      for (let i = 14; i >= 0; i--) {
        const d = new Date();
        d.setDate(now.getDate() - i);
        const dayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dailyDataMap[dayStr] = 0;
        labelList.push(dayStr);
      }
      activeOrders.forEach(o => {
        if (dailyDataMap[o.date] !== undefined) {
          dailyDataMap[o.date] += o.totalPrice;
        }
      });
    } else if (reportPeriod === 'personalizado') {
      const start = new Date(reportStartDate + 'T00:00:00');
      const end = new Date(reportEndDate + 'T23:59:59');
      let current = new Date(start);
      let countDays = 0;
      while (current <= end && countDays < 31) {
        const dayStr = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`;
        dailyDataMap[dayStr] = 0;
        labelList.push(dayStr);
        current.setDate(current.getDate() + 1);
        countDays++;
      }
      filtered.forEach(o => {
        if (dailyDataMap[o.date] !== undefined) {
          dailyDataMap[o.date] += o.totalPrice;
        }
      });
    }

    const chartData = labelList.map(dateStr => {
      const d = new Date(dateStr + 'T00:00:00');
      const label = d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric' });
      return { label, value: dailyDataMap[dateStr] || 0 };
    });

    return { cash, transfer, card, totalSales, topProducts, chartData, count: filtered.length, rawOrders: filtered };
  };

  const reports = getReportsData();

  // --- CRUD PRODUCT HANDLING ---
  const startCreateProduct = () => {
    if (!isAdmin) {
      showToast('⚠️ Permiso denegado: Solo administradores pueden crear productos.', 'error');
      return;
    }
    setEditingProduct({
      id: 'prod-' + Date.now(),
      categoryId: categories[0]?.id || '',
      name: '',
      desc: '',
      price: 0,
      img: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?ixlib=rb-1.2.1&auto=format&fit=crop&w=200&q=80',
      gallery: [],
      tags: ['disponible'],
      status: 'disponible',
      order: products.length + 1,
      variants: [],
      extras: []
    });
  };

  const startEditProduct = (p: Product) => {
    if (!isAdmin) {
      showToast('⚠️ Permiso denegado: Solo administradores pueden editar productos o precios.', 'error');
      return;
    }
    setEditingProduct({ ...p });
  };

  const handleSaveProductFromPOS = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      showToast('⚠️ Permiso denegado: Solo administradores pueden guardar cambios.', 'error');
      return;
    }
    if (!editingProduct || !editingProduct.id || !editingProduct.name) return;

    try {
      const finalProduct: Product = {
        id: editingProduct.id,
        categoryId: editingProduct.categoryId || categories[0]?.id || 'custom',
        name: editingProduct.name,
        desc: editingProduct.desc || '',
        price: Number(editingProduct.price) || 0,
        offerPrice: editingProduct.offerPrice ? Number(editingProduct.offerPrice) : undefined,
        img: editingProduct.img || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?ixlib=rb-1.2.1&auto=format&fit=crop&w=200&q=80',
        gallery: editingProduct.gallery || [],
        tags: editingProduct.tags || ['disponible'],
        status: editingProduct.status || 'disponible',
        order: editingProduct.order || 1,
        variants: editingProduct.variants || [],
        extras: editingProduct.extras || []
      };

      await saveProduct(finalProduct);
      setEditingProduct(null);
      showToast('Producto guardado correctamente en Firestore.', 'success');
    } catch (err: any) {
      showToast('Error guardando producto: ' + formatErrorMessage(err), 'error');
    }
  };

  const handleDeleteProductFromPOS = async (id: string) => {
    if (!isAdmin) {
      showToast('⚠️ Permiso denegado: Solo administradores pueden eliminar productos.', 'error');
      return;
    }
    handleConfirmAction(
      'Eliminar Producto',
      '¿Estás seguro de eliminar este producto? Se eliminará de la base de datos de Firestore.',
      async () => {
        try {
          await deleteProduct(id);
          showToast('Producto eliminado exitosamente.', 'success');
        } catch (err: any) {
          showToast('Error eliminando producto: ' + formatErrorMessage(err), 'error');
        }
      }
    );
  };

  // Helper to get selected item qty in active cart
  const getProductQtyInCart = (productId: string) => {
    const item = cart.find(i => i.product.id === productId);
    return item ? item.qty : 0;
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden text-white bg-brand-dark font-sans select-none">
      
      {/* 👑 PREMIUM DEDICATED POS TERMINAL NAVIGATION BAR */}
      <header className="flex-shrink-0 bg-brand-card/95 border-b border-white/10 px-4 sm:px-6 py-3.5 flex items-center justify-between shadow-lg relative z-20">
        <div className="flex items-center gap-2.5 sm:gap-4">
          {userRole === 'employee' ? (
            <button
              onClick={() => {
                if (isCreatingOrder) {
                  if (confirm('¿Estás seguro de cerrar sesión? Se perderá el pedido actual.')) {
                    setCart([]);
                    setIsCreatingOrder(false);
                  } else {
                    return;
                  }
                }
                if (onLogout) onLogout();
              }}
              className="bg-red-500/10 hover:bg-red-500 hover:text-white p-2 sm:p-2.5 rounded-xl text-red-400 transition-all flex items-center gap-1 sm:gap-2 cursor-pointer border border-red-500/20 font-bold text-[10px] sm:text-xs"
            >
              <LogOut size={14} /> 
              <span className="hidden sm:inline">Cerrar Sesión</span>
              <span className="sm:hidden">Salir</span>
            </button>
          ) : (
            onBackToAdmin && (
              <button
                onClick={() => {
                  if (isCreatingOrder) {
                    if (confirm('¿Estás seguro de salir? Se perderá el pedido actual.')) {
                      setCart([]);
                      setIsCreatingOrder(false);
                    } else {
                      return;
                    }
                  }
                  onBackToAdmin();
                }}
                className="bg-white/5 hover:bg-brand-primary hover:text-brand-dark p-2 sm:p-2.5 rounded-xl text-gray-300 transition-all flex items-center gap-1 sm:gap-2 cursor-pointer border border-white/5 font-bold text-[10px] sm:text-xs"
              >
                <ChevronLeft size={14} /> 
                <span className="hidden sm:inline">Salir al Panel</span>
                <span className="sm:hidden">Salir</span>
              </button>
            )
          )}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <span className="text-lg sm:text-xl hidden xs:inline">👑</span>
            <div>
              <h1 className="text-[11px] sm:text-sm font-black uppercase tracking-wider text-white flex items-center gap-1 sm:gap-1.5">
                <span className="hidden sm:inline">EL REY DE LOS SNACKS</span> 
                <span className="sm:hidden">EL REY</span> 
                <span className="text-[8px] sm:text-[10px] bg-brand-primary/10 text-brand-primary border border-brand-primary/20 px-1.5 sm:px-2 py-0.5 rounded font-black tracking-widest font-mono">TPV</span>
              </h1>
              <p className="text-[9px] text-gray-500 font-bold uppercase tracking-widest mt-0.5 font-mono">
                <span className="xs:hidden">👤 {userRole === 'employee' ? (settings?.employeeUsername?.toUpperCase() || 'EMP') : 'ADMIN'}</span>
                <span className="hidden xs:inline">Operador: {userRole === 'employee' ? (settings?.employeeUsername || 'Empleado TPV') : 'Administrador General'}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="hidden lg:flex items-center bg-brand-dark/60 p-1 rounded-xl border border-white/5 gap-1">
          <button
            onClick={() => { setIsCreatingOrder(false); setActivePOSTab('ventas'); }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition ${
              activePOSTab === 'ventas' ? 'bg-brand-primary text-brand-dark' : 'text-gray-400 hover:text-white'
            }`}
          >
            <Calculator size={14} /> TPV Caja
          </button>
          <button
            onClick={() => { setIsCreatingOrder(false); setActivePOSTab('historial'); }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition ${
              activePOSTab === 'historial' ? 'bg-brand-primary text-brand-dark' : 'text-gray-400 hover:text-white'
            }`}
          >
            <FileText size={14} /> Ventas del Día
          </button>
          <button
            onClick={() => { setIsCreatingOrder(false); setActivePOSTab('caja'); }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition ${
              activePOSTab === 'caja' ? 'bg-brand-primary text-brand-dark' : 'text-gray-400 hover:text-white'
            }`}
          >
            <DollarSign size={14} /> Control de Caja
          </button>
          <button
            onClick={() => { setIsCreatingOrder(false); setActivePOSTab('reportes'); }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition ${
              activePOSTab === 'reportes' ? 'bg-brand-primary text-brand-dark' : 'text-gray-400 hover:text-white'
            }`}
          >
            <BarChart3 size={14} /> Reportes
          </button>
          <button
            onClick={() => { setIsCreatingOrder(false); setActivePOSTab('productos'); }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition ${
              activePOSTab === 'productos' ? 'bg-brand-primary text-brand-dark' : 'text-gray-400 hover:text-white'
            }`}
          >
            <Layers size={14} /> Catálogo Rápido
          </button>
          <button
            onClick={() => { setIsCreatingOrder(false); setActivePOSTab('impresora'); }}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition ${
              activePOSTab === 'impresora' ? 'bg-brand-primary text-brand-dark' : 'text-gray-400 hover:text-white'
            }`}
          >
            <Printer size={14} /> Tiquetera
          </button>
          
          {/* Online Store Orders Button */}
          <button
            onClick={() => setShowOnlineOrdersModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-wider transition bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500 hover:text-brand-dark cursor-pointer relative"
          >
            <ShoppingBag size={14} /> Pedidos Online
            {onlineOrders.filter(o => o.status === 'nuevo').length > 0 && (
              <span className="bg-red-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full animate-pulse ml-0.5">
                {onlineOrders.filter(o => o.status === 'nuevo').length}
              </span>
            )}
          </button>
        </div>

        {/* Right Info Indicators */}
        <div className="flex items-center gap-4 text-xs font-mono">
          <div className="hidden md:flex items-center gap-2 bg-white/5 border border-white/5 px-3 py-1.5 rounded-xl">
            <span className={`w-2 h-2 rounded-full ${currentSession ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="font-bold text-[10px] text-gray-400">CAJA: {currentSession ? 'ABIERTA' : 'CERRADA'}</span>
          </div>
          <div className="hidden sm:block text-right">
            <span className="text-[10px] text-gray-500 font-bold block uppercase">Caja Chica</span>
            <span className="font-black text-green-400 text-sm">{formatMoney(currentSession ? getExpectedCash() : 0)}</span>
          </div>
        </div>
      </header>

      {/* MOBILE TAB NAVIGATOR */}
      <div className="flex-shrink-0 lg:hidden bg-brand-card/90 border-b border-white/5 p-2 flex justify-around gap-1 z-10">
        <button
          onClick={() => { setIsCreatingOrder(false); setActivePOSTab('ventas'); }}
          className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-lg text-[9px] font-black uppercase transition-all ${
            activePOSTab === 'ventas' ? 'text-brand-primary font-bold' : 'text-gray-400'
          }`}
        >
          <Calculator size={16} /> Ventas
        </button>
        <button
          onClick={() => { setIsCreatingOrder(false); setActivePOSTab('historial'); }}
          className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-lg text-[9px] font-black uppercase transition-all ${
            activePOSTab === 'historial' ? 'text-brand-primary font-bold' : 'text-gray-400'
          }`}
        >
          <FileText size={16} /> Historial
        </button>
        <button
          onClick={() => { setIsCreatingOrder(false); setActivePOSTab('caja'); }}
          className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-lg text-[9px] font-black uppercase transition-all ${
            activePOSTab === 'caja' ? 'text-brand-primary font-bold' : 'text-gray-400'
          }`}
        >
          <DollarSign size={16} /> Caja
        </button>
        <button
          onClick={() => { setIsCreatingOrder(false); setActivePOSTab('reportes'); }}
          className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-lg text-[9px] font-black uppercase transition-all ${
            activePOSTab === 'reportes' ? 'text-brand-primary font-bold' : 'text-gray-400'
          }`}
        >
          <BarChart3 size={16} /> Reportes
        </button>
        <button
          onClick={() => { setIsCreatingOrder(false); setActivePOSTab('productos'); }}
          className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-lg text-[9px] font-black uppercase transition-all ${
            activePOSTab === 'productos' ? 'text-brand-primary font-bold' : 'text-gray-400'
          }`}
        >
          <Layers size={16} /> Catálogo
        </button>
        <button
          onClick={() => { setIsCreatingOrder(false); setActivePOSTab('impresora'); }}
          className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-lg text-[9px] font-black uppercase transition-all ${
            activePOSTab === 'impresora' ? 'text-brand-primary font-bold' : 'text-gray-400'
          }`}
        >
          <Printer size={16} /> Impresora
        </button>
      </div>

      {/* --- MAIN DISPLAY --- */}
      <div className="flex-grow overflow-hidden p-4 sm:p-6 flex flex-col relative">
        <AnimatePresence mode="wait">
        {/* ============================================================= */}
        {/* TAB 1: REGISTRO DE VENTAS (TPV TRADICIONAL & STEPPED FLOW) */}
        {activePOSTab === 'ventas' && (
          <motion.div 
            key="ventas"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-grow flex flex-col overflow-hidden h-full"
          >
            
            {/* 1. INITIAL TERMINAL SCREEN: Nueva Orden o Caja Cerrada */}
            {!isCreatingOrder ? (
              <div className="flex-grow flex flex-col justify-start md:justify-center items-center max-w-4xl mx-auto w-full py-6 md:py-10 space-y-6 md:space-y-8 overflow-y-auto no-scrollbar">
                
                {/* Greeting / Brand Title */}
                <div className="text-center space-y-2">
                  <span className="text-4xl">👑</span>
                  <h2 className="text-3xl font-display font-black tracking-tight text-white uppercase">SISTEMA PUNTO DE VENTA</h2>
                  <p className="text-xs text-gray-400 max-w-md mx-auto leading-relaxed">Bienvenido a la terminal de facturación local. Desde aquí puedes despachar pedidos rápidos y registrar flujos de caja chica.</p>
                </div>

                {/* Session status warning or launch */}
                {!currentSession ? (
                  <div className="w-full max-w-md bg-amber-500/10 border border-amber-500/20 p-6 rounded-[2rem] text-center space-y-4">
                    <div className="w-12 h-12 bg-amber-500/20 rounded-full flex items-center justify-center mx-auto text-amber-500">
                      <AlertCircle size={24} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-black text-white uppercase">Caja Chica Cerrada</h3>
                      <p className="text-xs text-gray-400 leading-relaxed">Para poder cobrar y registrar ventas en el TPV, necesitas realizar la apertura de la caja chica del día.</p>
                    </div>
                    <button
                      onClick={() => setActivePOSTab('caja')}
                      className="w-full btn-premium py-3 rounded-xl font-bold uppercase text-xs tracking-wider cursor-pointer"
                    >
                      Ir a Apertura de Caja
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                    {/* Big Launch button */}
                    <button
                      onClick={handleStartNewSale}
                      className="bg-gradient-to-br from-brand-primary/20 via-brand-primary/10 to-transparent border border-brand-primary/40 p-10 rounded-[2.5rem] flex flex-col items-center justify-center text-center space-y-4 group hover:scale-[1.02] hover:border-brand-primary active:scale-95 transition-all shadow-[0_10px_40px_rgba(245,158,11,0.05)] cursor-pointer"
                    >
                      <div className="w-16 h-16 bg-brand-primary text-brand-dark rounded-full flex items-center justify-center shadow-lg group-hover:rotate-12 transition-transform">
                        <ShoppingBag size={28} />
                      </div>
                      <div className="space-y-1">
                        <span className="text-lg font-black text-white uppercase block">➕ Comenzar Nueva Venta</span>
                        <span className="text-xs text-brand-primary font-bold font-mono tracking-widest uppercase">PANTALLA COMPLETA</span>
                      </div>
                    </button>

                    {/* Stats Dashboard */}
                    <div className="bg-brand-card/40 border border-white/5 p-8 rounded-[2.5rem] flex flex-col justify-between space-y-6">
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest border-b border-white/5 pb-2 font-mono">Estadísticas Rápidas de Hoy</h4>
                        
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <span className="text-[9px] text-gray-500 uppercase tracking-wider block font-bold">Total Vendido</span>
                            <span className="text-lg font-black font-mono text-white mt-0.5 block">{formatMoney(todayTotals.total)}</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-gray-500 uppercase tracking-wider block font-bold">Ventas Completadas</span>
                            <span className="text-lg font-black font-mono text-white mt-0.5 block">{todayTotals.count} órdenes</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-gray-500 uppercase tracking-wider block font-bold">Fondo Inicial</span>
                            <span className="text-sm font-black font-mono text-gray-300 mt-0.5 block">{formatMoney(currentSession.openingAmount)}</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-gray-500 uppercase tracking-wider block font-bold">Efectivo en Caja</span>
                            <span className="text-sm font-black font-mono text-green-400 mt-0.5 block">{formatMoney(getExpectedCash())}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-[10px] text-gray-500 font-mono bg-white/5 p-3 rounded-2xl border border-white/5">
                        <Clock size={12} />
                        <span>Sesión iniciada el {currentSession.openedAt}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* 🍽️ SECTION: MESAS ABIERTAS */}
                <div className="w-full space-y-3">
                  <div className="flex items-center justify-between border-b border-white/5 pb-2">
                    <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest font-mono flex items-center gap-1.5">
                      <Utensils size={12} className="text-brand-primary" /> Mesas Abiertas ({openTabs.length})
                    </h4>
                    {openTabs.length > 0 && (
                      <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-mono font-black px-2 py-0.5 rounded-full uppercase">
                        En Consumo
                      </span>
                    )}
                  </div>

                  {openTabs.length === 0 ? (
                    <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-6 text-center text-gray-500">
                      <p className="text-xs font-bold text-gray-400 uppercase">No hay mesas en consumo</p>
                      <p className="text-[10px] text-gray-600 mt-1">Al comenzar una venta, elige "Comer Aquí" para registrar consumos en mesa sin cobrar de inmediato.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {openTabs.map((tab) => {
                        const tabTotal = tab.cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
                        return (
                          <div
                            key={tab.id}
                            className="bg-brand-card/35 border border-white/5 hover:border-brand-primary/20 p-5 rounded-[2rem] flex flex-col justify-between space-y-4 transition-all shadow-md group"
                          >
                            <div>
                              {/* Header */}
                              <div className="flex items-start justify-between">
                                <div>
                                  <h5 className="text-sm font-black text-white uppercase tracking-wide flex items-center gap-1.5">
                                    <Utensils size={13} className="text-brand-primary" /> {tab.tableName}
                                  </h5>
                                  <p className="text-[9px] text-gray-500 font-mono mt-0.5">
                                    Uto. cambio: {tab.updatedAt.split(' ')[1] || tab.updatedAt}
                                  </p>
                                </div>
                                <span className="bg-brand-primary/10 text-brand-primary border border-brand-primary/20 text-[9px] font-mono font-bold px-2 py-0.5 rounded-full">
                                  {tab.cart.reduce((sum, i) => sum + i.qty, 0)} Items
                                </span>
                              </div>

                              {/* Cart Items Summary */}
                              <div className="mt-3 text-[10px] text-gray-400 space-y-1 bg-black/20 p-3 rounded-xl border border-white/5 max-h-24 overflow-y-auto no-scrollbar">
                                {tab.cart.map((item, idx) => (
                                  <div key={idx} className="flex justify-between font-mono">
                                    <span className="truncate max-w-[140px]">
                                      {item.qty}x {item.product.name}
                                    </span>
                                    <span className="text-gray-500 font-bold">
                                      {formatMoney(item.price * item.qty)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {/* Total & Action Buttons */}
                            <div className="space-y-3">
                              <div className="flex justify-between items-center border-t border-white/5 pt-2">
                                <span className="text-[9px] text-gray-500 font-black uppercase font-mono">Total de Mesa:</span>
                                <span className="text-xs font-black text-brand-primary font-mono">
                                  {formatMoney(tabTotal)}
                                </span>
                              </div>

                              <div className="grid grid-cols-12 gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleAddMoreToTab(tab)}
                                  className="col-span-5 bg-white/5 hover:bg-white/10 text-[10px] text-white py-2 rounded-xl font-black uppercase tracking-wider transition-all text-center cursor-pointer flex items-center justify-center gap-1"
                                >
                                  Agregar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePayAndCloseTab(tab)}
                                  className="col-span-5 bg-brand-primary text-brand-dark py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all text-center cursor-pointer flex items-center justify-center gap-1 hover:brightness-110 shadow-sm"
                                >
                                  Cobrar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTab(tab.id, tab.tableName)}
                                  className="col-span-2 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white py-2 rounded-xl transition-all flex items-center justify-center cursor-pointer"
                                  title="Eliminar Mesa"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Recent Ticket logs */}
                {posOrders.length > 0 && (
                  <div className="w-full space-y-3">
                    <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest font-mono">Últimas Ventas Registradas</h4>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {posOrders.slice(0, 3).map((order) => (
                        <div key={order.id} className="bg-brand-card/30 border border-white/5 p-4 rounded-2xl flex justify-between items-center text-xs">
                          <div className="space-y-0.5">
                            <span className="font-bold font-mono text-white">#{order.id.slice(-6).toUpperCase()}</span>
                            <p className="text-[10px] text-gray-500">{order.date} • {order.time}</p>
                          </div>
                          <div className="text-right">
                            <span className="font-black text-brand-primary font-mono">{formatMoney(order.totalPrice)}</span>
                            <span className="block text-[9px] text-gray-400 uppercase font-mono mt-0.5">{order.paymentMethod}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              </div>
            ) : (
              
              /* 2. PANTALLA EN GRANDE - ALL PRODUCTS GRID SELECTION */
              <div className="flex-grow flex flex-col overflow-hidden h-full">
                
                {/* Search, Custom item and Quick Category Controls */}
                <div className="flex-shrink-0 space-y-4 mb-4">
                  
                  {/* Top search & title bar */}
                  <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => {
                          if (cart.length > 0) {
                            if (!confirm('¿Estás seguro de cancelar la venta actual? Se perderán los productos elegidos.')) return;
                          }
                          setCart([]);
                          setIsCreatingOrder(false);
                        }}
                        className="bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white p-2.5 rounded-xl transition cursor-pointer"
                        title="Volver"
                      >
                        <ChevronLeft size={18} />
                      </button>
                      <div>
                        <h2 className="text-base font-black text-white uppercase tracking-wider flex flex-wrap items-center gap-2">
                          Seleccionar Productos <span className="text-xs text-brand-primary font-mono font-bold">({filteredProducts.length} disponibles)</span>
                          {orderType === 'comer_aqui' ? (
                            <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-black px-2.5 py-1 rounded-full uppercase flex items-center gap-1">
                              Mesa: {selectedTable || 'Mesa'}
                            </span>
                          ) : orderType === 'llevar' ? (
                            <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black px-2.5 py-1 rounded-full uppercase flex items-center gap-1">
                              Para Llevar
                            </span>
                          ) : orderType === 'domicilio' ? (
                            <span className="bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[10px] font-black px-2.5 py-1 rounded-full uppercase flex items-center gap-1">
                              📍 Domicilio
                            </span>
                          ) : null}
                        </h2>
                        <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider mt-0.5">Haz clic en los productos para agregarlos al pedido</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      {/* Search */}
                      <div className="relative flex-grow sm:w-64">
                        <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-500">
                          <Search size={16} />
                        </span>
                        <input
                          type="text"
                          value={posSearch}
                          onChange={(e) => setPosSearch(e.target.value)}
                          placeholder="Buscar producto rápido..."
                          className="w-full bg-brand-card/90 border border-white/10 rounded-xl pl-9 pr-4 py-2.5 text-xs focus:outline-none focus:border-brand-primary text-white"
                        />
                      </div>
                      {/* Quick Custom Item */}
                      <button
                        onClick={() => setShowCustomItemModal(true)}
                        className="bg-brand-primary/15 hover:bg-brand-primary text-brand-primary hover:text-brand-dark px-4 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border border-brand-primary/20 transition cursor-pointer"
                      >
                        <PlusCircle size={15} /> Item Rápido
                      </button>
                    </div>
                  </div>

                  {/* Categories Tabs in Fullscreen */}
                  <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar border-b border-white/5">
                    <button
                      onClick={() => setPosCategoryFilter('Todos')}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition cursor-pointer ${
                        posCategoryFilter === 'Todos' ? 'bg-brand-primary text-brand-dark' : 'bg-brand-card text-gray-400 hover:text-white'
                      }`}
                    >
                      Todos los Snacks 🍿
                    </button>
                    {categories.map(cat => (
                      <button
                        key={cat.id}
                        onClick={() => setPosCategoryFilter(cat.id)}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition cursor-pointer ${
                          posCategoryFilter === cat.id ? 'bg-brand-primary text-brand-dark' : 'bg-brand-card text-gray-400 hover:text-white'
                        }`}
                      >
                        {cat.icon} {cat.name}
                      </button>
                    ))}
                  </div>

                </div>

                {/* Dynamic Product Grid - Fullscreen */}
                <div className="flex-grow overflow-y-auto no-scrollbar pb-24 md:pb-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-3.5">
                    {filteredProducts.map(p => {
                      const hasOffer = p.offerPrice !== undefined && p.offerPrice > 0;
                      const finalPrice = hasOffer ? p.offerPrice! : p.price;
                      const qtyInCart = getProductQtyInCart(p.id);

                      return (
                        <div
                          key={p.id}
                          onClick={() => handleProductClick(p)}
                          className={`bg-brand-card/85 border rounded-2xl p-3 flex flex-col justify-between cursor-pointer transition-all select-none hover:scale-[1.03] active:scale-[0.97] relative ${
                            qtyInCart > 0 ? 'border-brand-primary bg-brand-primary/5 shadow-[0_4px_20px_rgba(245,158,11,0.08)]' : 'border-white/5 hover:border-brand-primary/30'
                          }`}
                        >
                          {/* Active Cart Counter Badge */}
                          {qtyInCart > 0 && (
                            <div className="absolute -top-1.5 -right-1.5 bg-brand-primary text-brand-dark font-black font-mono text-[10px] w-6 h-6 rounded-full flex items-center justify-center border-2 border-brand-dark shadow-lg animate-bounce">
                              x{qtyInCart}
                            </div>
                          )}

                          <div className="relative aspect-square rounded-xl overflow-hidden mb-2 bg-brand-dark">
                            <img
                              src={p.img || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?ixlib=rb-1.2.1&auto=format&fit=crop&w=200&q=80'}
                              alt={p.name}
                              className="w-full h-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                            {hasOffer && (
                              <div className="absolute top-1.5 left-1.5 bg-red-500 text-white font-black text-[8px] uppercase px-1.5 py-0.5 rounded shadow">
                                Oferta
                              </div>
                            )}
                          </div>

                          <div className="space-y-0.5">
                            <h4 className="text-xs font-black text-white line-clamp-1 leading-tight">{p.name}</h4>
                            <p className="text-[9px] text-gray-500 line-clamp-1">{p.desc || 'Snack Delicioso'}</p>
                          </div>

                          <div className="flex items-center justify-between mt-2 pt-1 border-t border-white/5">
                            <span className="text-xs font-black text-brand-primary font-mono">{formatMoney(finalPrice)}</span>
                            <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs transition ${
                              qtyInCart > 0 ? 'bg-brand-primary text-brand-dark' : 'bg-white/5 text-gray-400 hover:bg-brand-primary hover:text-brand-dark'
                            }`}>
                              <Plus size={12} />
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {filteredProducts.length === 0 && (
                      <div className="col-span-full py-16 text-center text-gray-500">
                        <Info className="mx-auto mb-2.5 opacity-40 text-brand-primary" size={36} />
                        <p className="text-xs font-bold uppercase tracking-wider text-white">No se encontraron productos</p>
                        <p className="text-[10px] text-gray-600 mt-1">Prueba seleccionando otra categoría o limpiando el filtro de búsqueda.</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* 🛒 PANEL EN VIVO DE PRODUCTOS EN EL CARRITO (Solo desktop) */}
                {cart.length > 0 && (
                  <div className="hidden md:block flex-shrink-0 bg-brand-dark/40 border-t border-white/5 p-4 space-y-2 max-h-44 overflow-y-auto no-scrollbar">
                    <span className="block text-[10px] font-black text-gray-400 uppercase tracking-widest font-mono">Detalle del Pedido Actual:</span>
                    <div className="space-y-2">
                      {cart.map((item) => {
                        const itemSubtotal = item.price * item.qty;
                        return (
                          <div key={item.id} className="flex items-center justify-between bg-brand-card/60 p-3 rounded-xl border border-white/5 text-xs">
                            <div className="flex-grow pr-3">
                              <p className="font-bold text-white leading-tight">{item.product.name}</p>
                              {item.selectedVariant && (
                                <span className="text-[9px] text-gray-400 font-bold block mt-0.5 uppercase">
                                  Tamaño: {item.selectedVariant.name}
                                </span>
                              )}
                              {item.selectedExtras && item.selectedExtras.length > 0 && (
                                <span className="text-[9px] text-green-400 font-bold block mt-0.5">
                                  + {item.selectedExtras.map(e => e.name).join(', ')}
                                </span>
                              )}
                              <p className="text-[9px] text-gray-500 font-mono mt-1">
                                {formatMoney(item.price)} c/u
                              </p>
                            </div>

                            <div className="flex items-center gap-4">
                              {/* Quantity Controls */}
                              <div className="flex items-center bg-white/5 rounded-lg border border-white/10">
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.id, -1)}
                                  className="p-1 text-gray-400 hover:text-white transition cursor-pointer"
                                >
                                  <Minus size={11} />
                                </button>
                                <span className="px-2 text-xs font-black font-mono text-white min-w-[1.5rem] text-center">
                                  {item.qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(item.id, 1)}
                                  className="p-1 text-gray-400 hover:text-white transition cursor-pointer"
                                >
                                  <Plus size={11} />
                                </button>
                              </div>

                              {/* Price Subtotal */}
                              <span className="font-black font-mono text-brand-primary min-w-[4rem] text-right">
                                {formatMoney(itemSubtotal)}
                              </span>

                              {/* Remove Button */}
                              <button
                                type="button"
                                onClick={() => removeFromCart(item.id)}
                                className="text-gray-500 hover:text-red-400 p-1 rounded-lg transition"
                                title="Eliminar"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 🛒 FLOATING STICKY ACTION BOTTOM BAR (Solo desktop) */}
                <div className="hidden md:flex flex-shrink-0 bg-brand-card/95 border-t border-white/10 p-4 flex-col sm:flex-row items-center justify-between gap-4 z-10 backdrop-blur shadow-2xl">
                  
                  {/* Summary */}
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                      <ShoppingBag size={22} />
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-400 uppercase font-bold block font-mono">Resumen de Comanda Activa</span>
                      <h3 className="text-lg font-black text-white font-mono flex items-center gap-2">
                        {cart.reduce((sum, i) => sum + i.qty, 0)} Items <span className="text-gray-500">•</span> <span className="text-brand-primary">{formatMoney(cartTotal)}</span>
                      </h3>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                    <button
                      onClick={() => {
                        if (confirm('¿Estás seguro de vaciar el carrito actual?')) {
                          setCart([]);
                        }
                      }}
                      disabled={cart.length === 0}
                      className="bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white px-5 py-3 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Limpiar Todo
                    </button>

                    {orderType === 'comer_aqui' ? (
                      <>
                        <button
                          type="button"
                          onClick={handleSaveOpenTab}
                          disabled={cart.length === 0}
                          className="bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white px-5 py-3.5 rounded-xl text-xs font-black uppercase tracking-wider border border-emerald-500/20 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                        >
                          Agregar y Dejar Abierta
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsCheckoutDrawerOpen(true)}
                          disabled={cart.length === 0}
                          className="flex-grow sm:flex-grow-0 bg-brand-primary text-brand-dark px-6 py-3.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_4px_16px_rgba(245,158,11,0.25)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]"
                        >
                          Cerrar Venta ({formatMoney(cartTotal)}) →
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowSaveToTableModal(true)}
                          disabled={cart.length === 0}
                          className="bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white px-5 py-3.5 rounded-xl text-xs font-black uppercase tracking-wider border border-emerald-500/20 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
                        >
                          <Utensils size={14} /> Guardar en Mesa (Dejar Abierto)
                        </button>
                        <button
                          onClick={() => setIsCheckoutDrawerOpen(true)}
                          disabled={cart.length === 0}
                          className="flex-grow sm:flex-grow-0 bg-brand-primary text-brand-dark px-6 sm:px-8 py-3.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_4px_16px_rgba(245,158,11,0.25)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]"
                        >
                          SELECCIONAR MÉTODO DE PAGO ({formatMoney(cartTotal)}) →
                        </button>
                      </>
                    )}
                  </div>

                </div>

                {/* 📱 MOBILE COMPACT STICKY CART BAR */}
                {cart.length > 0 && (
                  <div className="md:hidden fixed bottom-4 left-4 right-4 bg-brand-card border border-white/10 p-3.5 rounded-2xl flex items-center justify-between z-30 shadow-[0_10px_30px_rgba(0,0,0,0.8)] backdrop-blur">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                        <ShoppingBag size={18} />
                      </div>
                      <div>
                        <span className="text-[9px] text-gray-400 uppercase font-bold block font-mono">Pedido actual</span>
                        <h4 className="text-xs font-black text-white font-mono">
                          {cart.reduce((sum, i) => sum + i.qty, 0)} Items • <span className="text-brand-primary">{formatMoney(cartTotal)}</span>
                        </h4>
                      </div>
                    </div>
                    
                    <button
                      type="button"
                      onClick={() => setShowMobileCartDrawer(true)}
                      className="bg-brand-primary text-brand-dark px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md active:scale-95 cursor-pointer"
                    >
                      Ver Pedido ({formatMoney(cartTotal)})
                    </button>
                  </div>
                )}

                {/* 📱 MOBILE CART DRAWER OVERLAY */}
                {showMobileCartDrawer && (
                  <div className="fixed inset-0 bg-brand-dark/95 z-40 flex items-end md:hidden backdrop-blur-sm">
                    <div className="w-full bg-brand-card border-t border-white/10 rounded-t-[2.5rem] p-6 space-y-6 max-h-[85vh] overflow-y-auto shadow-2xl flex flex-col">
                      
                      {/* Header */}
                      <div className="flex items-center justify-between border-b border-white/10 pb-4">
                        <div className="flex items-center gap-3">
                          <ShoppingBag size={20} className="text-brand-primary" />
                          <div>
                            <h3 className="text-sm font-black text-white uppercase tracking-wider">Mi Pedido Actual</h3>
                            <p className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">
                              {cart.reduce((sum, i) => sum + i.qty, 0)} Items Seleccionados
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowMobileCartDrawer(false)}
                          className="text-gray-400 hover:text-white p-2 rounded-xl bg-white/5 transition"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      {/* Cart Items List */}
                      <div className="flex-grow overflow-y-auto space-y-3 no-scrollbar max-h-[35vh]">
                        {cart.map((item) => {
                          const itemSubtotal = item.price * item.qty;
                          return (
                            <div key={item.id} className="flex items-center justify-between bg-brand-dark/40 p-3.5 rounded-2xl border border-white/5 text-xs">
                              <div className="flex-grow pr-3">
                                <p className="font-bold text-white leading-tight">{item.product.name}</p>
                                {item.selectedVariant && (
                                  <span className="text-[9px] text-gray-400 font-bold block mt-0.5 uppercase">
                                    Tamaño: {item.selectedVariant.name}
                                  </span>
                                )}
                                {item.selectedExtras && item.selectedExtras.length > 0 && (
                                  <span className="text-[9px] text-green-400 font-bold block mt-0.5">
                                    + {item.selectedExtras.map(e => e.name).join(', ')}
                                  </span>
                                )}
                                <p className="text-[9px] text-gray-500 font-mono mt-1">
                                  {formatMoney(item.price)} c/u
                                </p>
                              </div>

                              <div className="flex items-center gap-3">
                                {/* Quantity Controls */}
                                <div className="flex items-center bg-white/5 rounded-lg border border-white/10">
                                  <button
                                    type="button"
                                    onClick={() => updateCartQty(item.id, -1)}
                                    className="p-1 text-gray-400 hover:text-white transition cursor-pointer"
                                  >
                                    <Minus size={11} />
                                  </button>
                                  <span className="px-2 text-xs font-black font-mono text-white min-w-[1.2rem] text-center">
                                    {item.qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateCartQty(item.id, 1)}
                                    className="p-1 text-gray-400 hover:text-white transition cursor-pointer"
                                  >
                                    <Plus size={11} />
                                  </button>
                                </div>

                                {/* Price Subtotal */}
                                <span className="font-black font-mono text-brand-primary min-w-[3.5rem] text-right">
                                  {formatMoney(itemSubtotal)}
                                </span>

                                {/* Remove Button */}
                                <button
                                  type="button"
                                  onClick={() => {
                                    removeFromCart(item.id);
                                    if (cart.length <= 1) {
                                      setShowMobileCartDrawer(false);
                                    }
                                  }}
                                  className="text-gray-500 hover:text-red-400 p-1.5 rounded-lg transition"
                                  title="Eliminar"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Total Summary */}
                      <div className="border-t border-white/10 pt-4 space-y-4">
                        <div className="flex justify-between items-center">
                          <span className="text-xs font-black text-gray-400 uppercase tracking-wider font-mono">Total a Pagar:</span>
                          <span className="text-xl font-black text-brand-primary font-mono">{formatMoney(cartTotal)}</span>
                        </div>

                        {/* Actions Grid */}
                        <div className="flex flex-col gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              setShowMobileCartDrawer(false);
                              setIsCheckoutDrawerOpen(true);
                            }}
                            className="w-full bg-brand-primary text-brand-dark py-3.5 rounded-xl text-xs font-black uppercase tracking-widest transition-all shadow-[0_4px_16px_rgba(245,158,11,0.25)] flex items-center justify-center gap-2"
                          >
                            Continuar al Pago ({formatMoney(cartTotal)}) →
                          </button>

                          <div className="grid grid-cols-2 gap-2.5">
                            <button
                              type="button"
                              onClick={() => {
                                setShowMobileCartDrawer(false);
                                setShowSaveToTableModal(true);
                              }}
                              className="w-full bg-emerald-500/10 hover:bg-emerald-500 hover:text-white text-emerald-400 py-3 rounded-xl text-xs font-black uppercase border border-emerald-500/20 transition flex items-center justify-center gap-1.5"
                            >
                              <Utensils size={13} /> Guardar en Mesa
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (confirm('¿Estás seguro de vaciar el carrito actual?')) {
                                  setCart([]);
                                  setShowMobileCartDrawer(false);
                                }
                              }}
                              className="w-full bg-red-500/10 hover:bg-red-500 hover:text-white text-red-500 py-3 rounded-xl text-xs font-black uppercase border border-red-500/20 transition flex items-center justify-center gap-1"
                            >
                              Limpiar Todo
                            </button>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>
                )}

              </div>
            )}

            {/* ============================================================= */}
            {/* 🛒 PAYMENT METHODS DRAWER / MODAL ("cuando elija me saldrán") */}
            {isCheckoutDrawerOpen && (
              <div className="fixed inset-0 bg-brand-dark/95 z-50 flex items-end sm:items-center justify-center p-4 backdrop-blur-sm">
                <div className="w-full max-w-4xl bg-brand-card border border-white/10 rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] sm:max-h-[85vh]">
                  
                  {/* Modal Header */}
                  <div className="p-6 border-b border-white/10 flex items-center justify-between bg-brand-card/60">
                    <div className="flex items-center gap-3">
                      <CreditCard className="text-brand-primary" size={22} />
                      <div>
                        <h3 className="text-base font-black text-white uppercase tracking-wider">MÉTODOS DE PAGO Y FACTURACIÓN</h3>
                        <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest font-mono">Total de la orden: {formatMoney(cartTotal)}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setIsCheckoutDrawerOpen(false)}
                      className="text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 p-2 rounded-full transition"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  {/* Modal Body: Split Screen (Left: Order Review, Right: Payment Selection) */}
                  <div className="flex-grow flex flex-col md:flex-row overflow-hidden min-h-0">
                    
                    {/* Left: Summary Cart Items */}
                    <div className="md:w-5/12 border-r border-white/5 p-6 overflow-y-auto no-scrollbar flex flex-col min-h-0 bg-brand-dark/20">
                      <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-4 font-mono border-b border-white/5 pb-2">Revisión de Pedido</h4>
                      
                      <div className="space-y-3 flex-grow overflow-y-auto no-scrollbar pr-1">
                        {cart.map((item) => (
                          <div key={item.id} className="flex items-center justify-between bg-brand-dark/50 p-3 rounded-xl border border-white/5">
                            <div className="overflow-hidden mr-2">
                              <p className="text-xs font-black text-white truncate leading-none">{item.product.name}</p>
                              {item.selectedVariant && (
                                <span className="text-[9px] text-gray-400 font-bold block mt-1 uppercase">
                                  Tamaño: {item.selectedVariant.name}
                                </span>
                              )}
                              {item.selectedExtras && item.selectedExtras.length > 0 && (
                                <span className="text-[9px] text-green-400 font-bold block mt-0.5">
                                  + {item.selectedExtras.map(e => e.name).join(', ')}
                                </span>
                              )}
                              <span className="text-[10px] font-mono text-brand-primary font-bold mt-1.5 block">{formatMoney(item.price)} x unidad</span>
                            </div>

                            <div className="flex items-center gap-2 flex-shrink-0">
                              {/* Quantity selector */}
                              <div className="flex items-center bg-white/5 rounded-lg border border-white/10">
                                <button
                                  onClick={() => updateCartQty(item.id, -1)}
                                  className="p-1 text-gray-400 hover:text-white transition cursor-pointer"
                                >
                                  <Minus size={10} />
                                </button>
                                <span className="px-1 text-xs font-black font-mono text-white min-w-4 text-center">{item.qty}</span>
                                <button
                                  onClick={() => updateCartQty(item.id, 1)}
                                  className="p-1 text-gray-400 hover:text-white transition cursor-pointer"
                                >
                                  <Plus size={10} />
                                </button>
                              </div>

                              <span className="text-xs font-bold font-mono text-white min-w-16 text-right">
                                {formatMoney(item.price * item.qty)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="border-t border-white/10 pt-4 mt-4 space-y-2">
                        <div className="flex justify-between text-xs text-gray-400">
                          <span>Subtotal de Artículos</span>
                          <span className="font-mono">{formatMoney(cartTotal)}</span>
                        </div>
                        <div className="flex justify-between items-center pt-1 border-t border-white/5">
                          <span className="text-sm font-bold text-white">TOTAL COBRO</span>
                          <span className="text-xl font-black font-mono text-white">{formatMoney(cartTotal)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Payment Selection & Interactive Change Calculator */}
                    <div className="md:w-7/12 p-6 overflow-y-auto no-scrollbar flex flex-col min-h-0 bg-brand-card">
                      <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-4 font-mono border-b border-white/5 pb-2">Seleccionar Método de Pago</h4>
                      
                      {/* Payment Tabs */}
                      <div className="grid grid-cols-3 gap-3 mb-6">
                        <button
                          type="button"
                          onClick={() => { setSelectedPaymentMethod('efectivo'); setCashReceivedInput(''); }}
                          className={`py-4 px-2 rounded-2xl text-xs font-black uppercase tracking-wider transition flex flex-col items-center justify-center gap-2 border cursor-pointer ${
                            selectedPaymentMethod === 'efectivo' 
                              ? 'bg-green-500/10 text-green-400 border-green-500/30 shadow-lg' 
                              : 'bg-brand-dark/40 text-gray-400 border-white/5 hover:text-white'
                          }`}
                        >
                          <DollarSign size={20} /> Efectivo
                        </button>
                        <button
                          type="button"
                          onClick={() => { setSelectedPaymentMethod('transferencia'); setCashReceivedInput(''); }}
                          className={`py-4 px-2 rounded-2xl text-xs font-black uppercase tracking-wider transition flex flex-col items-center justify-center gap-2 border cursor-pointer ${
                            selectedPaymentMethod === 'transferencia' 
                              ? 'bg-blue-500/10 text-blue-400 border-blue-500/30 shadow-lg' 
                              : 'bg-brand-dark/40 text-gray-400 border-white/5 hover:text-white'
                          }`}
                        >
                          <Send size={20} /> Transferencia
                        </button>
                        <button
                          type="button"
                          onClick={() => { setSelectedPaymentMethod('tarjeta'); setCashReceivedInput(''); }}
                          className={`py-4 px-2 rounded-2xl text-xs font-black uppercase tracking-wider transition flex flex-col items-center justify-center gap-2 border cursor-pointer ${
                            selectedPaymentMethod === 'tarjeta' 
                              ? 'bg-purple-500/10 text-purple-400 border-purple-500/30 shadow-lg' 
                              : 'bg-brand-dark/40 text-gray-400 border-white/5 hover:text-white'
                          }`}
                        >
                          <CreditCard size={20} /> Tarjeta
                        </button>
                      </div>

                      {/* Cash calculator if 'efectivo' selected */}
                      {selectedPaymentMethod === 'efectivo' && (
                        <div className="bg-brand-dark/40 border border-white/5 rounded-2xl p-4 space-y-4 flex-grow flex flex-col justify-between">
                          
                          <div className="space-y-3">
                            <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-widest font-mono">Ingresar Efectivo Recibido</label>
                            
                            <div className="relative">
                              <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-500 font-black text-sm">$</span>
                              <input
                                type="number"
                                step="any"
                                value={cashReceivedInput}
                                onChange={(e) => setCashReceivedInput(e.target.value)}
                                placeholder="Monto entregado por el cliente"
                                className="w-full bg-brand-card border border-white/10 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-none focus:border-brand-primary font-black font-mono text-white text-lg"
                              />
                            </div>

                            {/* Bill Shortcuts */}
                            <div className="grid grid-cols-5 gap-2 pt-1">
                              {[50, 100, 200, 500, 1000].map(bill => (
                                <button
                                  key={bill}
                                  type="button"
                                  onClick={() => setCashReceivedInput(bill.toString())}
                                  className="bg-white/5 hover:bg-white/10 border border-white/5 py-2 rounded-xl text-xs font-bold font-mono text-white hover:border-brand-primary/30 transition cursor-pointer"
                                >
                                  ${bill}
                                </button>
                              ))}
                            </div>
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => setCashReceivedInput(cartTotal.toString())}
                                className="w-full bg-brand-primary/10 hover:bg-brand-primary border border-brand-primary/20 hover:text-brand-dark text-brand-primary py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
                              >
                                Monto Exacto (${cartTotal})
                              </button>
                            </div>
                          </div>

                          {/* Live Calculations Display */}
                          <div className="border-t border-white/5 pt-3 mt-2 grid grid-cols-2 gap-4">
                            <div className="p-3 bg-brand-card border border-white/5 rounded-xl">
                              <span className="text-[9px] text-gray-500 uppercase tracking-wider block font-bold font-mono">Cobro Total</span>
                              <span className="text-lg font-black font-mono text-white mt-0.5 block">{formatMoney(cartTotal)}</span>
                            </div>
                            
                            {parseFloat(cashReceivedInput) >= cartTotal ? (
                              <div className="p-3 bg-green-500/5 border border-green-500/20 rounded-xl">
                                <span className="text-[9px] text-green-400 uppercase tracking-wider block font-bold font-mono">Cambio a Entregar</span>
                                <span className="text-lg font-black font-mono text-green-400 mt-0.5 block">{formatMoney(getCashChange())}</span>
                              </div>
                            ) : (
                              <div className="p-3 bg-amber-500/5 border border-amber-500/20 rounded-xl">
                                <span className="text-[9px] text-amber-400 uppercase tracking-wider block font-bold font-mono">Monto Faltante</span>
                                <span className="text-lg font-black font-mono text-amber-400 mt-0.5 block">
                                  {formatMoney(Math.max(0, cartTotal - (parseFloat(cashReceivedInput) || 0)))}
                                </span>
                              </div>
                            )}
                          </div>

                        </div>
                      )}

                      {selectedPaymentMethod === 'transferencia' && (
                        <div className="bg-brand-dark/40 border border-white/5 rounded-2xl p-5 flex-grow flex flex-col justify-center items-center text-center space-y-3">
                          <Send size={28} className="text-blue-400" />
                          <div>
                            <h5 className="text-xs font-bold text-white uppercase">Cobro por Transferencia Bancaria / SPEI</h5>
                            <p className="text-[10px] text-gray-500 mt-1 max-w-xs mx-auto">Asegúrate de que el cliente haya realizado el envío a la cuenta del negocio y valida la captura de pantalla antes de confirmar la orden.</p>
                          </div>
                        </div>
                      )}

                      {selectedPaymentMethod === 'tarjeta' && (
                        <div className="bg-brand-dark/40 border border-white/5 rounded-2xl p-5 flex-grow flex flex-col justify-center items-center text-center space-y-3">
                          <CreditCard size={28} className="text-purple-400 animate-pulse" />
                          <div>
                            <h5 className="text-xs font-bold text-white uppercase">Cobro con Terminal Bancaria</h5>
                            <p className="text-[10px] text-gray-500 mt-1 max-w-xs mx-auto">Introduce el monto exacto de <strong className="text-white font-mono">{formatMoney(cartTotal)}</strong> en tu terminal física. Desliza o inserta la tarjeta del cliente y confirma la aprobación.</p>
                          </div>
                        </div>
                      )}

                      {/* Complete Action Button */}
                      <div className="pt-6 mt-auto">
                        <button
                          type="button"
                          onClick={handleRegisterSale}
                          disabled={isProcessingSale || (selectedPaymentMethod === 'efectivo' && !isCashSufficient())}
                          className="w-full bg-brand-primary text-brand-dark font-black py-4 rounded-2xl text-xs uppercase tracking-widest transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99] disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          {isProcessingSale ? (
                            <>
                              <RefreshCw size={16} className="animate-spin" /> PROCESANDO VENTA...
                            </>
                          ) : (
                            <>
                              <CheckCircle2 size={16} /> REGISTRAR COBRO Y FINALIZAR VENTA ({formatMoney(cartTotal)})
                            </>
                          )}
                        </button>
                      </div>

                    </div>

                  </div>

                </div>
              </div>
            )}

            {/* ============================================================= */}
            {/* 🧾 LAST ORDER SUCCESS RECEIPT TICKET (MODAL OVERLAY) */}
            {lastSuccessOrder && (
              <div className="fixed inset-0 bg-brand-dark/95 z-[60] flex items-center justify-center p-4 backdrop-blur-sm print-modal-overlay">
                
                {/* Print Stylesheet Injection */}
                <style dangerouslySetInnerHTML={{ __html: `
                  @media print {
                    @page {
                      margin: 0;
                      size: auto;
                    }
                    html, body {
                      background: white !important;
                      color: black !important;
                      margin: 0 !important;
                      padding: 0 !important;
                      width: 100% !important;
                      height: auto !important;
                      font-family: 'Courier New', Courier, monospace !important;
                    }
                    /* Hide everything by default */
                    body {
                      visibility: hidden !important;
                    }
                    /* Show only the thermal ticket */
                    .thermal-ticket, .thermal-ticket * {
                      visibility: visible !important;
                    }
                    /* Fit and format thermal ticket for absolute page printing */
                    .thermal-ticket {
                      position: absolute !important;
                      left: 0 !important;
                      top: 0 !important;
                      width: 100% !important;
                      max-width: 100% !important;
                      max-height: none !important;
                      overflow: visible !important;
                      border: none !important;
                      box-shadow: none !important;
                      padding: 8px !important;
                      margin: 0 !important;
                      background: white !important;
                      color: black !important;
                      font-size: 11px !important;
                      line-height: 1.2 !important;
                    }
                    /* Ensure elements marked with no-print are strictly hidden */
                    .no-print, .no-print * {
                      display: none !important;
                      visibility: hidden !important;
                    }
                  }
                `}} />

                <div className="w-full max-w-md bg-brand-card border border-white/10 rounded-[2.5rem] shadow-2xl overflow-hidden p-6 text-center space-y-6 print-modal-card">
                  
                  {/* Icon Success */}
                  <div className="w-16 h-16 bg-green-500/10 text-green-500 border border-green-500/20 rounded-full flex items-center justify-center mx-auto text-xl animate-bounce no-print">
                     ✓
                  </div>

                  <div className="space-y-1 no-print">
                    <h3 className="text-lg font-black text-white uppercase">¡VENTA COBRADA CON ÉXITO!</h3>
                    <p className="text-xs text-gray-400 font-mono">ID Venta: #{lastSuccessOrder.id.slice(-8).toUpperCase()}</p>
                  </div>

                  {/* Width Selection */}
                  <div className="flex items-center justify-between bg-white/5 p-2 rounded-xl border border-white/5 mb-2 no-print">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider font-mono">Ancho de Ticket:</span>
                    <div className="flex gap-1.5">
                      {(['58mm', '80mm', 'full'] as const).map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setTicketWidth(w)}
                          className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                            ticketWidth === w
                              ? 'bg-brand-primary text-brand-dark'
                              : 'bg-white/5 text-gray-400 hover:text-white'
                          }`}
                        >
                          {w === 'full' ? 'Carta' : w}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* ticket simulation */}
                  <div 
                    className="bg-white text-black p-5 rounded-2xl text-left border border-black/10 font-mono text-[11px] space-y-4 max-h-80 overflow-y-auto no-scrollbar mx-auto shadow-inner thermal-ticket transition-all duration-300"
                    style={{ 
                      width: ticketWidth === '58mm' ? '240px' : ticketWidth === '80mm' ? '320px' : '100%',
                      maxWidth: '100%'
                    }}
                  >
                    {/* Header */}
                    <div className="text-center border-b border-black/10 border-dashed pb-3 space-y-1">
                      {settings?.logos?.logoHeader || settings?.logos?.logoUrl ? (
                        <div className="flex justify-center mb-1">
                          <img 
                            src={settings.logos.logoHeader || settings.logos.logoUrl} 
                            alt="Logo del negocio" 
                            className="h-12 object-contain filter grayscale contrast-200"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      ) : (
                        <h4 className="font-black text-xs text-black uppercase tracking-wider leading-tight">
                          {settings?.business?.nombre || 'EL REY DE LOS SNACKS'}
                        </h4>
                      )}
                      <p className="text-[9px] text-gray-500 uppercase tracking-wider">Ticket de Venta TPV</p>
                      <p className="text-[10px] text-black font-bold">Folio: #{lastSuccessOrder.id.slice(-12).toUpperCase()}</p>
                      <p className="text-[9px] text-gray-500 mt-1">
                        {formatDateFriendly(lastSuccessOrder.date, lastSuccessOrder.time)}
                      </p>
                      <p className="text-[9.5px] text-black font-black uppercase tracking-wider mt-1 border border-black/15 py-1 rounded">
                        {lastSuccessOrder.orderType === 'comer_aqui' 
                          ? `Mesa: ${lastSuccessOrder.tableName || 'S/N'}` 
                          : lastSuccessOrder.orderType === 'domicilio' 
                            ? '📍 A Domicilio' 
                            : 'Para Llevar'}
                      </p>
                    </div>

                    {/* Itemized List */}
                    <div className="space-y-3 pt-1">
                      {lastSuccessOrder.items.map((item, idx) => (
                        <div key={idx} className="space-y-0.5 border-b border-black/5 pb-2 last:border-0 last:pb-0">
                          <div className="flex justify-between items-start text-[11px] font-bold text-black leading-tight">
                            <span className="text-left max-w-[70%]">{item.qty}x {item.name}</span>
                            <span className="text-right whitespace-nowrap">{formatMoney(item.total)}</span>
                          </div>
                          
                          {item.selectedVariant && (
                            <p className="text-[9px] text-gray-600 pl-3">
                              • Tamaño: {item.selectedVariant.name} ({formatMoney(item.selectedVariant.price)})
                            </p>
                          )}
                          
                          {item.selectedExtras && item.selectedExtras.length > 0 && (
                            <div className="pl-3 space-y-0.5">
                              {item.selectedExtras.map((e, eIdx) => (
                                <p key={eIdx} className="text-[9px] text-gray-600">
                                  • Extra: {e.name} (+{formatMoney(e.price)})
                                </p>
                              ))}
                            </div>
                          )}
                          
                          <p className="text-[8.5px] text-gray-400 pl-3">
                            Precio Unitario: {formatMoney(item.price)}
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Financial Summary */}
                    <div className="border-t border-black/10 border-dashed pt-3 space-y-1.5">
                      <div className="flex justify-between text-[11px]">
                        <span>Método de Pago:</span>
                        <span className="font-bold uppercase">{lastSuccessOrder.paymentMethod}</span>
                      </div>
                      <div className="flex justify-between text-xs font-black text-black pt-1 border-t border-black/5">
                        <span>TOTAL NETO:</span>
                        <span>{formatMoney(lastSuccessOrder.totalPrice)}</span>
                      </div>
                    </div>

                    {/* Footer note */}
                    <div className="text-center pt-2 border-t border-black/10 border-dashed space-y-0.5">
                      <p className="text-[9px] font-bold uppercase tracking-wider text-black">¡Muchas Gracias por tu Preferencia!</p>
                      <p className="text-[8px] text-gray-500 font-bold uppercase">Sabor Premium en cada mordida 🍿</p>
                    </div>

                  </div>

                  {/* Actions */}
                  <div className="flex flex-col gap-2.5 pt-2 no-print">
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => {
                          handlePrintTicket();
                        }}
                        className="bg-brand-primary text-brand-dark hover:brightness-110 font-bold py-3.5 rounded-xl text-xs uppercase tracking-wider border border-brand-primary/10 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
                      >
                        <Printer size={14} /> Imprimir Ticket
                      </button>
                      <button
                        onClick={() => {
                          setLastSuccessOrder(null);
                          // Clear cart and prepare for a brand new sale immediately!
                          setCart([]);
                          setOrderType(null);
                          setSelectedTable('');
                          setActiveTabId(null);
                          setCustomTableInput('');
                          setIsCreatingOrder(true);
                          setIsOrderTypeModalOpen(true);
                        }}
                        className="bg-white/5 hover:bg-white/10 text-white font-black py-3.5 rounded-xl text-xs uppercase tracking-wider border border-white/10 transition cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <PlusCircle size={14} /> Nueva Venta
                      </button>
                    </div>

                    <button
                      onClick={() => {
                        setLastSuccessOrder(null);
                        setIsCreatingOrder(false);
                      }}
                      className="w-full bg-white/5 hover:bg-white/10 text-gray-300 font-bold py-3 rounded-xl text-xs uppercase tracking-wider transition cursor-pointer"
                    >
                      Cerrar y Volver al Inicio
                    </button>

                    <p className="text-[10px] text-gray-400 italic bg-brand-dark/50 p-2.5 rounded-xl border border-white/5 font-sans leading-relaxed">
                      💡 <strong>Tip de Impresión:</strong> Para un resultado perfecto en tu tiquetera térmica, asegúrate de desactivar los "Encabezados y pies de página" en los ajustes de impresión del navegador. Si estás usando la vista de edición en AI Studio, abre la app en una pestaña nueva desde la esquina superior para imprimir de forma óptima.
                    </p>
                  </div>

                </div>
              </div>
            )}

          </motion.div>
        )}

        {/* ============================================================= */}
        {/* TAB 2: VENTAS DEL DÍA (HISTORIAL EDITABLE/CANCELABLE) */}
        {activePOSTab === 'historial' && (
          <motion.div 
            key="historial"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-grow flex flex-col md:flex-row gap-6 overflow-hidden min-h-0"
          >
            {/* Sales List */}
            <div className={`flex-grow md:w-2/3 bg-brand-card/30 border border-white/5 rounded-[2rem] p-5 flex flex-col overflow-hidden min-h-0 ${selectedOrderForDetail ? 'hidden md:flex' : 'flex'}`}>
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-white/10 pb-4 flex-shrink-0">
                <div className="flex items-center gap-3">
                  <h3 className="text-base font-black uppercase tracking-wider text-white">Listado de Ventas</h3>
                  {posOrders.length > 0 && isAdmin && (
                    <button
                      onClick={handleClearAllPOSOrders}
                      className="bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white px-2.5 py-1 rounded-lg text-[10px] uppercase font-bold tracking-wider transition flex items-center gap-1 cursor-pointer border border-red-500/20"
                    >
                      <Trash2 size={12} /> Borrar Todo
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {/* Buscador de pedidos */}
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-2.5 flex items-center pointer-events-none text-gray-500">
                      <Search size={12} />
                    </span>
                    <input
                      type="text"
                      placeholder="Buscar por ID, mesa, cajero..."
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      className="bg-brand-dark border border-white/10 rounded-xl pl-7 pr-3 py-1.5 text-xs text-white focus:outline-none focus:border-brand-primary w-44"
                    />
                  </div>

                  {/* Filtro por método de pago */}
                  <select
                    value={historyPaymentMethod}
                    onChange={(e: any) => setHistoryPaymentMethod(e.target.value)}
                    className="bg-brand-dark border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-brand-primary"
                  >
                    <option value="Todos">Método: Todos</option>
                    <option value="efectivo">Efectivo</option>
                    <option value="transferencia">Transferencia</option>
                    <option value="tarjeta">Tarjeta</option>
                  </select>

                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400">Fecha:</span>
                    <input
                      type="date"
                      value={orderDateFilter}
                      onChange={(e) => setOrderDateFilter(e.target.value)}
                      className="bg-brand-dark border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-brand-primary font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Table / List scrollable */}
              <div className="flex-grow overflow-y-auto no-scrollbar py-4 space-y-3">
                {posOrders
                  .filter(o => {
                    const matchesDate = o.date === orderDateFilter;
                    const matchesSearch = historySearch === '' || 
                      o.id.toLowerCase().includes(historySearch.toLowerCase()) ||
                      (o.operatorName && o.operatorName.toLowerCase().includes(historySearch.toLowerCase())) ||
                      (o.tableName && o.tableName.toLowerCase().includes(historySearch.toLowerCase())) ||
                      o.items.some(item => item.name.toLowerCase().includes(historySearch.toLowerCase()));
                    const matchesPayment = historyPaymentMethod === 'Todos' || o.paymentMethod === historyPaymentMethod;
                    return matchesDate && matchesSearch && matchesPayment;
                  })
                  .map(order => (
                    <div 
                      key={order.id} 
                      onClick={() => setSelectedOrderForDetail(order)}
                      className={`p-4 rounded-2xl border transition cursor-pointer ${
                        selectedOrderForDetail?.id === order.id 
                          ? 'bg-brand-primary/10 border-brand-primary' 
                          : 'bg-brand-card border-white/5 hover:border-white/10'
                      }`}
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-black font-mono text-white">#{order.id.slice(-6).toUpperCase()}</span>
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                              order.status === 'cancelado' ? 'bg-red-500/10 text-red-500' : 'bg-green-500/10 text-green-500'
                            }`}>
                              {order.status === 'cancelado' ? 'Cancelado' : 'Completado'}
                            </span>
                          </div>
                          <p className="text-xs text-gray-400 mt-1 font-mono flex items-center gap-1.5 flex-wrap">
                            <span>Hora: {order.time}</span>
                            <span>•</span>
                            <span>{order.items.reduce((sum, i) => sum + i.qty, 0)} items</span>
                            <span>•</span>
                            {order.orderType === 'comer_aqui' ? (
                              <span className="text-emerald-400 font-bold">Mesa: {order.tableName || 'Mesa'}</span>
                            ) : order.orderType === 'domicilio' ? (
                              <span className="text-blue-400 font-bold">📍 Domicilio</span>
                            ) : (
                              <span className="text-amber-400 font-bold font-semibold">Para Llevar</span>
                            )}
                            <span>•</span>
                            <span className="bg-brand-primary/10 text-brand-primary px-1.5 py-0.5 rounded text-[9px] font-bold">
                              👤 {order.operatorName || 'Administrador General'}
                            </span>
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="text-sm font-black text-white font-mono block">{formatMoney(order.totalPrice)}</span>
                          <span className="text-[10px] text-gray-400 uppercase font-mono tracking-wider">{order.paymentMethod}</span>
                        </div>
                      </div>
                    </div>
                  ))}

                {posOrders.filter(o => o.date === orderDateFilter).length === 0 && (
                  <div className="py-20 text-center text-gray-500">
                    <FileText className="mx-auto mb-3 opacity-30" size={40} />
                    <p className="text-sm font-bold">No se registraron ventas en esta fecha.</p>
                  </div>
                )}
              </div>
            </div>

            {/* Sale Details Panel */}
            <div className={`md:w-1/3 bg-brand-card border border-white/10 rounded-[2rem] p-5 flex flex-col overflow-hidden min-h-0 ${selectedOrderForDetail ? 'flex' : 'hidden md:flex'}`}>
              {selectedOrderForDetail ? (
                <div className="h-full flex flex-col justify-between overflow-hidden">
                  <div className="overflow-hidden flex flex-col">
                     <div className="border-b border-white/10 pb-4 mb-4 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderForDetail(null)}
                        className="md:hidden flex items-center gap-1 text-xs text-brand-primary font-bold mb-3 uppercase cursor-pointer"
                      >
                        ← Volver al Listado
                      </button>
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest font-mono">ID Venta</span>
                          <h3 className="text-lg font-black text-white font-mono">#{selectedOrderForDetail.id.slice(-12).toUpperCase()}</h3>
                        </div>
                        {selectedOrderForDetail.orderType === 'comer_aqui' ? (
                          <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black px-2.5 py-1 rounded-full uppercase">
                            Mesa: {selectedOrderForDetail.tableName || 'Mesa'}
                          </span>
                        ) : selectedOrderForDetail.orderType === 'domicilio' ? (
                          <span className="bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[9px] font-black px-2.5 py-1 rounded-full uppercase">
                            📍 Domicilio
                          </span>
                        ) : (
                          <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[9px] font-black px-2.5 py-1 rounded-full uppercase">
                            Para Llevar
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 mt-1 font-mono">Registrado: {selectedOrderForDetail.date} a las {selectedOrderForDetail.time}</p>
                      <p className="text-xs text-gray-400 mt-1 font-mono">Cajero/Operador: <span className="text-brand-primary font-bold">{selectedOrderForDetail.operatorName || 'Administrador General'}</span></p>
                    </div>

                    <div className="flex-grow overflow-y-auto no-scrollbar space-y-3">
                      <span className="block text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5 font-mono">Productos</span>
                      {selectedOrderForDetail.items.map((item, idx) => (
                        <div key={idx} className="flex justify-between items-center bg-brand-dark/30 p-2.5 rounded-xl border border-white/5">
                          <div className="overflow-hidden">
                            <p className="text-xs font-bold text-white truncate leading-tight">{item.name}</p>
                            <p className="text-[10px] text-gray-500 font-mono mt-0.5">{item.qty} x {formatMoney(item.price)}</p>
                          </div>
                          <span className="text-xs font-bold font-mono text-white flex-shrink-0 pl-2">{formatMoney(item.total)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="border-t border-white/10 pt-4 mt-4 flex-shrink-0 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-400 font-bold">Método de pago</span>
                        <span className="text-xs uppercase font-black font-mono text-white bg-white/5 px-2.5 py-1 rounded-md">{selectedOrderForDetail.paymentMethod}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-bold text-gray-400">Total cobrado</span>
                        <span className="text-xl font-black font-mono text-brand-primary">{formatMoney(selectedOrderForDetail.totalPrice)}</span>
                      </div>
                    </div>
                  </div>

                  {selectedOrderForDetail.status === 'completado' && isAdmin && (
                    <button
                      onClick={() => handleCancelOrder(selectedOrderForDetail.id)}
                      className="w-full bg-red-500/10 border border-red-500/20 hover:bg-red-500 text-red-500 hover:text-white py-3 font-bold rounded-xl text-xs sm:text-sm uppercase tracking-wide mt-4 transition cursor-pointer"
                    >
                      Cancelar Venta del Día
                    </button>
                  )}
                </div>
              ) : (
                <div className="h-full flex flex-col justify-center items-center text-center text-gray-500 py-16">
                  <Info className="opacity-30 mb-3 text-brand-primary" size={32} />
                  <p className="text-xs font-bold">Selecciona una venta</p>
                  <p className="text-[10px] mt-1 text-gray-600 max-w-[180px]">Haz clic en cualquiera de las ventas de la izquierda para ver su comanda y detalles completos.</p>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* ============================================================= */}
        {/* TAB 3: CONTROL DE CAJA CHICA */}
        {activePOSTab === 'caja' && (
          <motion.div 
            key="caja"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-grow overflow-y-auto no-scrollbar pb-10 flex flex-col"
          >
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Session Summary Card */}
            <div className="bg-brand-card border border-white/10 rounded-[2rem] p-6 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-base font-black uppercase tracking-wider text-white">Sesión Activa</h3>
                  <span className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase ${
                    currentSession ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                  }`}>
                    {currentSession ? 'Abierta' : 'Cerrada'}
                  </span>
                </div>

                {currentSession ? (
                  <div className="space-y-4 font-mono">
                    <div className="flex justify-between border-b border-white/5 pb-2.5">
                      <span className="text-xs text-gray-400">Fecha de apertura</span>
                      <span className="text-xs font-bold text-white">{currentSession.openedAt}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-2.5">
                      <span className="text-xs text-gray-400">Fondo inicial</span>
                      <span className="text-xs font-bold text-white">{formatMoney(currentSession.openingAmount)}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-2.5">
                      <span className="text-xs text-gray-400">Ventas en efectivo</span>
                      <span className="text-xs font-bold text-white">
                        {formatMoney(
                          posOrders
                            .filter(o => o.status === 'completado' && o.paymentMethod === 'efectivo' && o.date === currentSession.date)
                            .reduce((sum, o) => sum + o.totalPrice, 0)
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-2.5 text-blue-400">
                      <span className="text-xs text-gray-400">Ingresos extra</span>
                      <span className="text-xs font-bold font-black">+{formatMoney(currentSession.inflows.reduce((sum, m) => sum + m.amount, 0))}</span>
                    </div>
                    <div className="flex justify-between border-b border-white/5 pb-2.5 text-red-400">
                      <span className="text-xs text-gray-400">Retiros / Gastos</span>
                      <span className="text-xs font-bold font-black">-{formatMoney(currentSession.outflows.reduce((sum, m) => sum + m.amount, 0))}</span>
                    </div>
                    <div className="flex justify-between pt-4 text-green-400 font-sans">
                      <span className="text-sm font-bold">Efectivo esperado</span>
                      <span className="text-xl font-black font-mono">{formatMoney(getExpectedCash())}</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 text-gray-500">
                    <AlertCircle className="mx-auto mb-3 text-amber-500" size={32} />
                    <p className="text-sm font-bold">No hay caja abierta actualmente.</p>
                    <p className="text-xs mt-1 text-gray-600">Abre la caja chica con un fondo inicial para registrar movimientos y ventas.</p>
                  </div>
                )}
              </div>

              {currentSession ? (
                <button
                  onClick={() => {
                    setRealCashInput(getExpectedCash().toString());
                    setIsClosingModalOpen(true);
                  }}
                  className="w-full bg-red-500 hover:bg-red-600 text-white font-bold py-3.5 rounded-xl text-xs sm:text-sm uppercase tracking-wide mt-6 transition cursor-pointer"
                >
                  Realizar Corte / Cierre de Caja
                </button>
              ) : (
                <button
                  onClick={() => setIsOpeningModalOpen(true)}
                  className="w-full btn-premium font-bold py-3.5 rounded-xl text-xs sm:text-sm uppercase tracking-wide mt-6 transition cursor-pointer"
                >
                  Abrir Caja Chica
                </button>
              )}
            </div>

            {/* Inflows & Outflows Form */}
            <div className="bg-brand-card border border-white/10 rounded-[2rem] p-6">
              <h3 className="text-base font-black uppercase tracking-wider text-white mb-6">Registrar Movimiento de Efectivo</h3>
              
              {currentSession ? (
                <form onSubmit={handleRegisterMovement} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1.5">Tipo de Movimiento</label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setCashMovementType('ingreso')}
                        className={`py-3.5 rounded-xl text-xs font-bold uppercase border transition cursor-pointer ${
                          cashMovementType === 'ingreso' 
                            ? 'bg-blue-500/15 border-blue-500/30 text-blue-400' 
                            : 'bg-brand-dark/40 border-white/5 text-gray-400 hover:text-white'
                        }`}
                      >
                        <TrendingUp size={14} className="inline mr-1" /> Ingreso Extra
                      </button>
                      <button
                        type="button"
                        onClick={() => setCashMovementType('retiro')}
                        className={`py-3.5 rounded-xl text-xs font-bold uppercase border transition cursor-pointer ${
                          cashMovementType === 'retiro' 
                            ? 'bg-red-500/15 border-red-500/30 text-red-400' 
                            : 'bg-brand-dark/40 border-white/5 text-gray-400 hover:text-white'
                        }`}
                      >
                        <TrendingDown size={14} className="inline mr-1" /> Retiro / Gasto
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1.5">Monto (Efectivo)</label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-500 font-bold">$</span>
                      <input
                        type="number"
                        step="any"
                        required
                        value={cashMovementAmount}
                        onChange={(e) => setCashMovementAmount(e.target.value)}
                        placeholder="150"
                        className="w-full bg-brand-dark border border-white/10 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-none focus:border-brand-primary font-mono text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-1.5">Concepto / Motivo</label>
                    <input
                      type="text"
                      required
                      value={cashMovementConcept}
                      onChange={(e) => setCashMovementConcept(e.target.value)}
                      placeholder="Ej: Cambio de monedas, Pago panadería, etc."
                      className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-brand-primary text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-brand-primary text-brand-dark font-bold py-3.5 rounded-xl text-xs sm:text-sm uppercase tracking-wide mt-2 transition cursor-pointer hover:scale-[1.01]"
                  >
                    Registrar Movimiento
                  </button>
                </form>
              ) : (
                <div className="text-center py-12 text-gray-500">
                  <Info className="mx-auto mb-3 opacity-30" size={32} />
                  <p className="text-sm font-bold">Abre la caja primero.</p>
                  <p className="text-xs mt-1 text-gray-600">No se pueden registrar ingresos o retiros de caja chica si la sesión está cerrada.</p>
                </div>
              )}
            </div>

            {/* List of Today's cash movements */}
            <div className="bg-brand-card border border-white/10 rounded-[2rem] p-6 flex flex-col overflow-hidden h-[450px]">
              <h3 className="text-base font-black uppercase tracking-wider text-white mb-4">Movimientos Registrados</h3>
              
              <div className="flex-grow overflow-y-auto no-scrollbar space-y-3 pr-1">
                {currentSession && [...currentSession.inflows, ...currentSession.outflows]
                  .sort((a, b) => b.id.localeCompare(a.id))
                  .map((mov) => (
                    <div key={mov.id} className="bg-brand-dark/40 p-3 rounded-xl border border-white/5 flex justify-between items-center">
                      <div className="overflow-hidden mr-2">
                        <p className="text-xs font-bold text-white truncate leading-tight">{mov.concept}</p>
                        <span className="text-[10px] text-gray-500 font-mono">Hora: {mov.time}</span>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <span className={`text-xs font-black font-mono block ${
                          mov.type === 'ingreso' ? 'text-blue-400' : 'text-red-400'
                        }`}>
                          {mov.type === 'ingreso' ? '+' : '-'}{formatMoney(mov.amount)}
                        </span>
                        <span className="text-[9px] uppercase font-bold text-gray-500 font-mono tracking-wider">{mov.type}</span>
                      </div>
                    </div>
                  ))}

                {(!currentSession || (currentSession.inflows.length === 0 && currentSession.outflows.length === 0)) && (
                  <div className="h-full flex flex-col justify-center items-center text-center text-gray-500 py-10">
                    <Archive className="opacity-35 mb-2.5" size={32} />
                    <p className="text-xs font-bold">Sin movimientos registrados</p>
                  </div>
                )}
              </div>
            </div>

            </div>

            {/* Historial de Turnos y Cortes */}
            <div className="bg-brand-card border border-white/10 rounded-[2rem] p-6 mt-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4 mb-4">
                <div>
                  <h3 className="text-base font-black uppercase tracking-wider text-white">Historial de Turnos y Cortes de Caja</h3>
                  <p className="text-xs text-gray-400 mt-1">Control diario y por turnos de los arqueos de efectivo registrados.</p>
                </div>
                <div className="bg-brand-dark/40 px-3.5 py-1.5 rounded-xl border border-white/5 text-xs text-gray-300 font-mono">
                  Total Cortes: <span className="text-brand-primary font-bold">{allSessions.filter(s => s.status === 'cerrada').length}</span>
                </div>
              </div>

              <div className="overflow-x-auto no-scrollbar">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="border-b border-white/5 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      <th className="pb-3 pr-2">Apertura</th>
                      <th className="pb-3 px-2">Cierre</th>
                      <th className="pb-3 px-2">Fondo Inicial</th>
                      <th className="pb-3 px-2">Efectivo Esperado</th>
                      <th className="pb-3 px-2">Efectivo Real</th>
                      <th className="pb-3 px-2">Diferencia</th>
                      <th className="pb-3 px-2">Operador</th>
                      <th className="pb-3 pl-2 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs font-mono">
                    {allSessions
                      .sort((a, b) => b.id.localeCompare(a.id))
                      .map((sess) => {
                        const expected = sess.closingAmountExpected;
                        const real = sess.closingAmountReal ?? 0;
                        const diff = sess.status === 'cerrada' ? real - expected : 0;
                        return (
                          <tr key={sess.id} className="hover:bg-white/[2%] transition-colors">
                            <td className="py-3.5 pr-2">
                              <div className="font-sans text-white font-bold">{sess.openedAt ? sess.openedAt.split(' ')[0] : ''}</div>
                              <div className="text-[10px] text-gray-500">{sess.openedAt ? sess.openedAt.split(' ')[1] : ''}</div>
                              {sess.openedBy && (
                                <div className="text-[9px] text-brand-primary/80 mt-0.5">👤 {sess.openedBy}</div>
                              )}
                            </td>
                            <td className="py-3.5 px-2">
                              {sess.closedAt ? (
                                <>
                                  <div className="font-sans text-white font-bold">{sess.closedAt.split(' ')[0]}</div>
                                  <div className="text-[10px] text-gray-500">{sess.closedAt.split(' ')[1]}</div>
                                  {sess.closedBy && (
                                    <div className="text-[9px] text-gray-400 mt-0.5">👤 {sess.closedBy}</div>
                                  )}
                                </>
                              ) : (
                                <span className="text-gray-500">—</span>
                              )}
                            </td>
                            <td className="py-3.5 px-2 text-white font-bold">{formatMoney(sess.openingAmount)}</td>
                            <td className="py-3.5 px-2 text-white font-bold">{formatMoney(expected)}</td>
                            <td className="py-3.5 px-2 text-white font-bold">
                              {sess.status === 'cerrada' ? formatMoney(real) : <span className="text-gray-500">—</span>}
                            </td>
                            <td className="py-3.5 px-2 font-bold">
                              {sess.status === 'cerrada' ? (
                                diff === 0 ? (
                                  <span className="text-green-400">Cuadrada ($0)</span>
                                ) : diff > 0 ? (
                                  <span className="text-blue-400">Sobrante (+{formatMoney(diff)})</span>
                                ) : (
                                  <span className="text-red-400">Faltante ({formatMoney(diff)})</span>
                                )
                              ) : (
                                <span className="text-gray-500">—</span>
                              )}
                            </td>
                            <td className="py-3.5 px-2 text-gray-300 font-sans">
                              {sess.openedBy || '—'}
                            </td>
                            <td className="py-3.5 pl-2 text-right">
                              <span className={`px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider inline-block ${
                                sess.status === 'abierta' ? 'bg-green-500/10 text-green-500 border border-green-500/20' : 'bg-gray-500/10 text-gray-400 border border-white/5'
                              }`}>
                                {sess.status}
                              </span>
                            </td>
                          </tr>
                        );
                      })}

                    {allSessions.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-gray-500 font-sans">
                          No hay registros de cortes de caja disponibles.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {/* ============================================================= */}
        {/* TAB 4: REPORTES */}
        {activePOSTab === 'reportes' && (
          <motion.div 
            key="reportes"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-grow overflow-y-auto no-scrollbar pb-10 space-y-6"
          >
            {/* Filter buttons */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-white/5 pb-4">
              <div className="flex flex-wrap gap-2">
                {['diario', 'semanal', 'mensual', 'personalizado'].map((p) => (
                  <button
                    key={p}
                    onClick={() => setReportPeriod(p as any)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                      reportPeriod === p ? 'bg-brand-primary text-brand-dark' : 'bg-brand-card text-gray-400 hover:text-white border border-white/5'
                    }`}
                  >
                    {p === 'diario' ? 'Hoy 🗓️' : p === 'semanal' ? 'Últimos 7 Días 📅' : p === 'mensual' ? 'Últimos 30 Días 📊' : 'Personalizado ⚙️'}
                  </button>
                ))}
              </div>

              {/* PDF / Print Button */}
              <button
                type="button"
                onClick={handlePrintFullReport}
                className="bg-brand-primary/10 hover:bg-brand-primary hover:text-brand-dark text-brand-primary border border-brand-primary/20 px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(245,158,11,0.15)] hover:scale-[1.01] active:scale-[0.98]"
              >
                <FileText size={14} /> Exportar Reporte a PDF / Imprimir
              </button>
            </div>

            {/* Custom Range Picker */}
            {reportPeriod === 'personalizado' && (
              <div className="bg-brand-card/50 border border-white/10 rounded-[1.5rem] p-5 flex flex-col sm:flex-row items-end gap-4 animate-fadeIn">
                <div className="flex-1 w-full space-y-1.5">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider font-mono block">Fecha Inicio:</span>
                  <input
                    type="date"
                    value={reportStartDate}
                    onChange={(e) => setReportStartDate(e.target.value)}
                    className="w-full bg-brand-dark/50 border border-white/15 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-brand-primary font-mono"
                  />
                </div>
                <div className="flex-1 w-full space-y-1.5">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider font-mono block">Fecha Fin:</span>
                  <input
                    type="date"
                    value={reportEndDate}
                    onChange={(e) => setReportEndDate(e.target.value)}
                    className="w-full bg-brand-dark/50 border border-white/15 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-brand-primary font-mono"
                  />
                </div>
              </div>
            )}

            {/* KPI Totales Dashboard */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-brand-card border border-white/10 rounded-[1.5rem] p-5">
                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Ventas Netas del Periodo</span>
                <p className="text-2xl font-black font-mono text-white mt-1">{formatMoney(reports.totalSales)}</p>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-brand-primary">
                  <TrendingUp size={14} />
                  <span>{reports.count} Ventas registradas</span>
                </div>
              </div>
              <div className="bg-brand-card border border-white/10 rounded-[1.5rem] p-5">
                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Efectivo Recaudado</span>
                <p className="text-2xl font-black font-mono text-green-400 mt-1">{formatMoney(reports.cash)}</p>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-gray-400 font-mono">
                  <span>{((reports.cash / (reports.totalSales || 1)) * 100).toFixed(0)}% del total</span>
                </div>
              </div>
              <div className="bg-brand-card border border-white/10 rounded-[1.5rem] p-5">
                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Transferencias Bancarias</span>
                <p className="text-2xl font-black font-mono text-blue-400 mt-1">{formatMoney(reports.transfer)}</p>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-gray-400 font-mono">
                  <span>{((reports.transfer / (reports.totalSales || 1)) * 100).toFixed(0)}% del total</span>
                </div>
              </div>
              <div className="bg-brand-card border border-white/10 rounded-[1.5rem] p-5">
                <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Tarjetas Cobradas</span>
                <p className="text-2xl font-black font-mono text-purple-400 mt-1">{formatMoney(reports.card)}</p>
                <div className="flex items-center gap-1.5 mt-2 text-xs text-gray-400 font-mono">
                  <span>{((reports.card / (reports.totalSales || 1)) * 100).toFixed(0)}% del total</span>
                </div>
              </div>
            </div>

            {/* Custom SVG Line Chart & Top Products Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* custom SVG bar chart */}
              <div className="bg-brand-card border border-white/10 rounded-[2rem] p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-white mb-6">
                    {reportPeriod === 'diario' || reportPeriod === 'semanal' 
                      ? 'Tendencia de Ventas (Últimos 7 Días)' 
                      : reportPeriod === 'mensual' 
                        ? 'Tendencia de Ventas (Últimos 15 Días)' 
                        : 'Tendencia de Ventas (Rango Seleccionado)'}
                  </h3>
                  
                  {/* SVG Drawing area */}
                  <div className="w-full h-64 flex items-end gap-2 px-2 border-b border-l border-white/10 relative">
                    {/* Horizontal background grids */}
                    <div className="absolute inset-x-0 top-[25%] border-t border-white/5 border-dashed" />
                    <div className="absolute inset-x-0 top-[50%] border-t border-white/5 border-dashed" />
                    <div className="absolute inset-x-0 top-[75%] border-t border-white/5 border-dashed" />

                    {reports.chartData.map((day, idx) => {
                      const maxVal = Math.max(...reports.chartData.map(d => d.value), 1000);
                      const barHeightPercent = (day.value / maxVal) * 85; // leave 15% padding at top
                      return (
                        <div key={idx} className="flex-grow flex flex-col items-center justify-end h-full relative group">
                          {/* tooltip */}
                          <div className="absolute bottom-full mb-2 bg-brand-primary text-brand-dark font-mono font-black text-[10px] px-2 py-1 rounded shadow-lg opacity-0 group-hover:opacity-100 transition duration-150 whitespace-nowrap pointer-events-none z-10">
                            {formatMoney(day.value)}
                          </div>
                          
                          {/* Bar */}
                          <div 
                            style={{ height: `${barHeightPercent}%` }}
                            className="w-full bg-gradient-to-t from-brand-primary to-amber-400 rounded-t-lg group-hover:brightness-110 transition-all shadow-[0_0_12px_rgba(245,158,11,0.2)]"
                          />
                          
                          {/* Label below bar */}
                          <span className="text-[9px] font-mono font-bold text-gray-500 mt-2 truncate max-w-[45px] rotate-12 sm:rotate-0">
                            {day.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Top Selling Products List */}
              <div className="bg-brand-card border border-white/10 rounded-[2rem] p-6">
                <h3 className="text-sm font-black uppercase tracking-wider text-white mb-4">Top 5 Productos Más Vendidos</h3>
                
                <div className="space-y-3.5">
                  {reports.topProducts.map((prod, idx) => (
                    <div key={idx} className="bg-brand-dark/30 p-3.5 rounded-2xl border border-white/5 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-brand-primary/10 text-brand-primary border border-brand-primary/20 font-mono font-black flex items-center justify-center text-sm">
                          #{idx + 1}
                        </div>
                        <div>
                          <p className="text-xs font-black text-white">{prod.name}</p>
                          <span className="text-[10px] text-gray-500 font-mono">Unidades despachadas: {prod.qty}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-xs font-black font-mono text-brand-primary">{formatMoney(prod.sales)}</span>
                        <span className="block text-[9px] text-gray-500 font-bold uppercase mt-0.5">Ventas</span>
                      </div>
                    </div>
                  ))}

                  {reports.topProducts.length === 0 && (
                    <div className="py-16 text-center text-gray-500">
                      <BarChart3 className="mx-auto mb-3 opacity-30" size={32} />
                      <p className="text-xs font-bold">Aún no hay suficientes ventas para generar reportes.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Payment Method Distribution Visualizer */}
            <div className="bg-brand-card border border-white/10 rounded-[2rem] p-6 space-y-6">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-white">Distribución de Métodos de Pago</h3>
                <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-0.5">Participación de cada método de cobro en el periodo seleccionado</p>
              </div>

              {reports.totalSales > 0 ? (
                <div className="space-y-4">
                  {/* Segmented bar */}
                  <div className="h-4 w-full bg-white/5 rounded-full overflow-hidden flex">
                    <div 
                      style={{ width: `${((reports.cash / reports.totalSales) * 100)}%` }} 
                      className="bg-green-500 h-full transition-all" 
                      title={`Efectivo: ${((reports.cash / reports.totalSales) * 100).toFixed(1)}%`}
                    />
                    <div 
                      style={{ width: `${((reports.transfer / reports.totalSales) * 100)}%` }} 
                      className="bg-blue-500 h-full transition-all" 
                      title={`Transferencia: ${((reports.transfer / reports.totalSales) * 100).toFixed(1)}%`}
                    />
                    <div 
                      style={{ width: `${((reports.card / reports.totalSales) * 100)}%` }} 
                      className="bg-purple-500 h-full transition-all" 
                      title={`Tarjeta: ${((reports.card / reports.totalSales) * 100).toFixed(1)}%`}
                    />
                  </div>

                  {/* Segment labels breakdown list */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-brand-dark/20 border border-white/5 p-4 rounded-2xl flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-full bg-green-500" />
                      <div>
                        <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider block">Efectivo 💵</span>
                        <span className="text-sm font-black text-white font-mono">{formatMoney(reports.cash)}</span>
                        <span className="text-[10px] text-green-400 font-mono block">({((reports.cash / reports.totalSales) * 100).toFixed(1)}%)</span>
                      </div>
                    </div>
                    <div className="bg-brand-dark/20 border border-white/5 p-4 rounded-2xl flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                      <div>
                        <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider block">Transferencia 📲</span>
                        <span className="text-sm font-black text-white font-mono">{formatMoney(reports.transfer)}</span>
                        <span className="text-[10px] text-blue-400 font-mono block">({((reports.transfer / reports.totalSales) * 100).toFixed(1)}%)</span>
                      </div>
                    </div>
                    <div className="bg-brand-dark/20 border border-white/5 p-4 rounded-2xl flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                      <div>
                        <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider block">Tarjeta 💳</span>
                        <span className="text-sm font-black text-white font-mono">{formatMoney(reports.card)}</span>
                        <span className="text-[10px] text-purple-400 font-mono block">({((reports.card / reports.totalSales) * 100).toFixed(1)}%)</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs font-bold text-gray-500 text-center py-6">Registra ventas para ver la distribución de métodos de pago.</p>
              )}
            </div>

          </motion.div>
        )}

        {/* ============================================================= */}
        {/* TAB 5: CATÁLOGO RÁPIDO (FAST POS CRUD OVERRIDE) */}
        {activePOSTab === 'productos' && (
          <motion.div 
            key="productos"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="flex-grow flex flex-col md:flex-row gap-6 overflow-hidden min-h-0"
          >
            {/* Left Column: Products Listing and Fast Actions */}
            <div className={`flex-grow md:w-2/3 bg-brand-card/30 border border-white/5 rounded-[2rem] p-5 flex flex-col overflow-hidden min-h-0 ${editingProduct ? 'hidden md:flex' : 'flex'}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4 flex-shrink-0">
                <div>
                  <h3 className="text-base font-black uppercase tracking-wider text-white">Catálogo de Productos</h3>
                  <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-0.5">Gestión rápida directa con sincronización a Firestore</p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Filtrar por nombre..."
                    value={productFilterSearch}
                    onChange={(e) => setProductFilterSearch(e.target.value)}
                    className="bg-brand-dark border border-white/10 rounded-xl px-3.5 py-1.5 text-xs text-white focus:outline-none focus:border-brand-primary"
                  />
                  <button
                    onClick={startCreateProduct}
                    className="bg-brand-primary text-brand-dark px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer flex items-center gap-1 hover:brightness-110"
                  >
                    <Plus size={14} /> Nuevo
                  </button>
                </div>
              </div>

              {/* Items List scrollable */}
              <div className="flex-grow overflow-y-auto no-scrollbar py-4 space-y-2.5">
                {products
                  .filter(p => p.name.toLowerCase().includes(productFilterSearch.toLowerCase()))
                  .map(prod => (
                    <div 
                      key={prod.id} 
                      className={`p-3.5 rounded-2xl border flex items-center justify-between transition ${
                        editingProduct?.id === prod.id ? 'bg-brand-primary/10 border-brand-primary' : 'bg-brand-card/75 border-white/5 hover:border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 overflow-hidden">
                        <img 
                          src={prod.img || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?ixlib=rb-1.2.1&auto=format&fit=crop&w=100&q=80'} 
                          className="w-10 h-10 rounded-xl object-cover bg-brand-dark border border-white/5" 
                          alt={prod.name} 
                        />
                        <div className="overflow-hidden">
                          <p className="text-xs font-black text-white truncate leading-tight">{prod.name}</p>
                          <span className="text-[10px] text-gray-500 font-mono mt-1 block">Cat: {categories.find(c => c.id === prod.categoryId)?.name || 'Sin Categoría'} • Orden: {prod.order}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 flex-shrink-0 pl-2">
                        <div className="text-right">
                          <span className="text-xs font-black font-mono text-brand-primary block">{formatMoney(prod.price)}</span>
                          {prod.offerPrice !== undefined && prod.offerPrice > 0 && (
                            <span className="text-[9px] font-bold text-red-400 font-mono">Oferta: {formatMoney(prod.offerPrice)}</span>
                          )}
                        </div>

                        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-lg border border-white/5">
                          <button
                            onClick={() => startEditProduct(prod)}
                            className="p-1.5 text-gray-400 hover:text-white transition cursor-pointer"
                            title="Editar"
                          >
                            <Edit size={13} />
                          </button>
                          <button
                            onClick={() => handleDeleteProductFromPOS(prod.id)}
                            className="p-1.5 text-gray-400 hover:text-red-500 transition cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Right Column: Edit/Create Panel */}
            <div className={`md:w-1/3 bg-brand-card border border-white/10 rounded-[2rem] p-5 flex flex-col overflow-hidden min-h-0 ${editingProduct ? 'flex' : 'hidden md:flex'}`}>
              {editingProduct ? (
                <form onSubmit={handleSaveProductFromPOS} className="h-full flex flex-col justify-between overflow-hidden">
                  <div className="overflow-hidden flex flex-col space-y-4">
                    <div className="border-b border-white/10 pb-3 flex-shrink-0">
                      <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest font-mono">Formulario Catálogo</span>
                      <h3 className="text-base font-black text-white uppercase mt-0.5">{editingProduct.name ? 'Editar Producto' : 'Crear Producto'}</h3>
                    </div>

                    <div className="flex-grow overflow-y-auto no-scrollbar space-y-4 pr-1">
                      {/* Name */}
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Nombre</label>
                        <input
                          type="text"
                          required
                          value={editingProduct.name || ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                          placeholder="Ej: Snacks Gigantes, Papas locas"
                          className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-primary text-white font-bold"
                        />
                      </div>

                      {/* Category */}
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Categoría</label>
                        <select
                          value={editingProduct.categoryId || ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: e.target.value })}
                          className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2.5 text-xs focus:outline-none focus:border-brand-primary text-white cursor-pointer"
                        >
                          {categories.map(c => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>

                      {/* Prices Grid */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Precio ($)</label>
                          <input
                            type="number"
                            step="any"
                            required
                            value={editingProduct.price || ''}
                            onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                            placeholder="65"
                            className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-primary text-white font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Oferta ($)</label>
                          <input
                            type="number"
                            step="any"
                            value={editingProduct.offerPrice || ''}
                            onChange={(e) => setEditingProduct({ ...editingProduct, offerPrice: e.target.value ? Number(e.target.value) : undefined })}
                            placeholder="En blanco si no"
                            className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-primary text-white font-mono"
                          />
                        </div>
                      </div>

                      {/* Description */}
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Descripción</label>
                        <textarea
                          rows={2}
                          value={editingProduct.desc || ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, desc: e.target.value })}
                          placeholder="Descripción breve..."
                          className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-primary text-white"
                        />
                      </div>

                      {/* Image URL & Local Upload */}
                      <div className="space-y-2">
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider">Imagen del Producto</label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={editingProduct.img || ''}
                            onChange={(e) => setEditingProduct({ ...editingProduct, img: e.target.value })}
                            placeholder="Pegar URL de la imagen o subir..."
                            className="flex-grow bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-primary text-white"
                          />
                          <label className="bg-brand-primary/10 hover:bg-brand-primary hover:text-brand-dark text-brand-primary px-3 py-2 rounded-xl text-[10px] font-bold border border-brand-primary/20 transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap">
                            <span>Subir Local</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  try {
                                    const compressed = await compressImage(file, 400, 400, 0.7);
                                    setEditingProduct({ ...editingProduct, img: compressed });
                                  } catch (err) {
                                    console.error('Error compressing image:', err);
                                    const reader = new FileReader();
                                    reader.onload = () => {
                                      if (typeof reader.result === 'string') {
                                        setEditingProduct({ ...editingProduct, img: reader.result });
                                      }
                                    };
                                    reader.readAsDataURL(file);
                                  }
                                }
                              }}
                            />
                          </label>
                        </div>
                        {editingProduct.img && editingProduct.img.startsWith('data:') && (
                          <div className="flex justify-between items-center text-[10px] text-green-400 bg-green-500/10 px-2.5 py-1 rounded-lg border border-green-500/15">
                            <span>✓ Imagen comprimida localmente</span>
                            <button 
                              type="button" 
                              onClick={() => setEditingProduct({ ...editingProduct, img: '' })} 
                              className="text-red-400 hover:text-red-500 font-bold ml-1 cursor-pointer"
                            >
                              Eliminar
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Ordering order */}
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Orden de Visualización</label>
                        <input
                          type="number"
                          value={editingProduct.order || ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, order: Number(e.target.value) })}
                          placeholder="1"
                          className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-primary text-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pt-3 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingProduct(null)}
                        className="flex-1 bg-white/5 hover:bg-white/10 text-gray-300 py-3 rounded-xl text-xs uppercase font-black transition"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="flex-1 bg-brand-primary text-brand-dark py-3 rounded-xl text-xs uppercase font-black transition hover:brightness-110"
                      >
                        Sincronizar DB
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <div className="h-full flex flex-col justify-center items-center text-center text-gray-500 py-16">
                  <Layers className="opacity-30 mb-3 text-brand-primary animate-pulse" size={32} />
                  <p className="text-xs font-bold">Gestor de Catálogo</p>
                  <p className="text-[10px] mt-1 text-gray-600 max-w-[180px]">Haz clic en crear nuevo o en editar en el listado para modificar las fichas técnicas en Firestore.</p>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* ============================================================= */}
        {/* TAB 6: CONFIGURACIÓN DE IMPRESORA TÉRMICA */}
        {activePOSTab === 'impresora' && (
          <motion.div
            key="impresora"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="flex-grow flex flex-col space-y-6 overflow-y-auto pr-1 no-scrollbar max-w-4xl mx-auto w-full"
          >
            <div className="bg-brand-card border border-white/10 rounded-[2rem] p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-brand-primary/10 rounded-2xl flex items-center justify-center text-brand-primary border border-brand-primary/20">
                    <Printer size={24} />
                  </div>
                  <div>
                    <h2 className="text-lg font-black text-white uppercase tracking-wide">Configuración de Impresora Térmica</h2>
                    <p className="text-xs text-gray-400">Selecciona y vincula tu impresora POS (80mm o 58mm) vía USB, Bluetooth o Impresión del Navegador.</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`w-3 h-3 rounded-full ${printerConfig.connectionType !== 'browser' ? 'bg-green-500 animate-pulse' : 'bg-amber-500'}`} />
                  <span className="text-xs font-mono font-bold text-gray-300 uppercase">
                    {printerConfig.connectionType === 'webusb' ? 'USB Conectado' : printerConfig.connectionType === 'webbluetooth' ? 'Bluetooth Activo' : 'Modo Navegador'}
                  </span>
                </div>
              </div>

              {/* Connection Types */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">Método de Conexión</label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Browser */}
                  <div
                    onClick={() => {
                      const updated = { ...printerConfig, connectionType: 'browser' as const };
                      setPrinterConfig(updated);
                      savePrinterConfig(updated);
                      showToast('Modo de impresión cambiado a Navegador HTML', 'success');
                    }}
                    className={`p-4 rounded-2xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
                      printerConfig.connectionType === 'browser'
                        ? 'bg-brand-primary/15 border-brand-primary text-white'
                        : 'bg-brand-dark/60 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Globe size={20} className={printerConfig.connectionType === 'browser' ? 'text-brand-primary' : 'text-gray-400'} />
                      {printerConfig.connectionType === 'browser' && (
                        <span className="bg-brand-primary text-brand-dark text-[9px] font-black px-2 py-0.5 rounded-full uppercase">Activo</span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-white">Navegador / PDF</h3>
                      <p className="text-[11px] text-gray-400 mt-1">Usa la ventana de impresión del sistema (iframe + window.print).</p>
                    </div>
                  </div>

                  {/* WebUSB */}
                  <div
                    onClick={() => {
                      const updated = { ...printerConfig, connectionType: 'webusb' as const };
                      setPrinterConfig(updated);
                      savePrinterConfig(updated);
                      showToast('Modo de impresión cambiado a WebUSB', 'success');
                    }}
                    className={`p-4 rounded-2xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
                      printerConfig.connectionType === 'webusb'
                        ? 'bg-brand-primary/15 border-brand-primary text-white'
                        : 'bg-brand-dark/60 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Usb size={20} className={printerConfig.connectionType === 'webusb' ? 'text-brand-primary' : 'text-gray-400'} />
                      {printerConfig.connectionType === 'webusb' && (
                        <span className="bg-brand-primary text-brand-dark text-[9px] font-black px-2 py-0.5 rounded-full uppercase">Activo</span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-white">USB Directo (WebUSB)</h3>
                      <p className="text-[11px] text-gray-400 mt-1">Impresión silenciosa directa a impresoras térmicas USB por comandos ESC/POS.</p>
                    </div>
                  </div>

                  {/* WebBluetooth */}
                  <div
                    onClick={() => {
                      const updated = { ...printerConfig, connectionType: 'webbluetooth' as const };
                      setPrinterConfig(updated);
                      savePrinterConfig(updated);
                      showToast('Modo de impresión cambiado a WebBluetooth', 'success');
                    }}
                    className={`p-4 rounded-2xl border cursor-pointer transition flex flex-col justify-between space-y-3 ${
                      printerConfig.connectionType === 'webbluetooth'
                        ? 'bg-brand-primary/15 border-brand-primary text-white'
                        : 'bg-brand-dark/60 border-white/10 text-gray-400 hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Bluetooth size={20} className={printerConfig.connectionType === 'webbluetooth' ? 'text-brand-primary' : 'text-gray-400'} />
                      {printerConfig.connectionType === 'webbluetooth' && (
                        <span className="bg-brand-primary text-brand-dark text-[9px] font-black px-2 py-0.5 rounded-full uppercase">Activo</span>
                      )}
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-white">Bluetooth Directo</h3>
                      <p className="text-[11px] text-gray-400 mt-1">Vinculación inalámbrica directa para tiqueteras portátiles térmicas.</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Hardware Pairing Controls */}
              {printerConfig.connectionType === 'webusb' && (
                <div className="bg-brand-dark/80 p-5 rounded-2xl border border-white/10 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-sm text-white">Vincular Dispositivo USB</h4>
                      <p className="text-xs text-gray-400">Presiona para solicitar permiso del navegador y seleccionar tu tiquetera USB.</p>
                    </div>
                    <button
                      onClick={async () => {
                        const success = await connectUSBPrinter();
                        if (success) {
                          const conf = getPrinterConfig();
                          setPrinterConfig(conf);
                          showToast('✓ Impresora USB vinculada con éxito', 'success');
                        } else {
                          showToast('No se pudo conectar la impresora USB o se canceló el permiso.', 'error');
                        }
                      }}
                      className="bg-brand-primary hover:bg-brand-primary/90 text-brand-dark font-black px-4 py-2.5 rounded-xl text-xs uppercase flex items-center gap-2 cursor-pointer transition shadow-lg"
                    >
                      <Usb size={16} /> Conectar Impresora USB
                    </button>
                  </div>
                  {printerConfig.usbVendorId && (
                    <div className="text-xs font-mono text-green-400 bg-green-500/10 p-2.5 rounded-xl border border-green-500/20">
                      ✓ Dispositivo guardado: VendorId 0x{printerConfig.usbVendorId.toString(16)} | ProductId 0x{printerConfig.usbProductId?.toString(16)}
                    </div>
                  )}
                </div>
              )}

              {printerConfig.connectionType === 'webbluetooth' && (
                <div className="bg-brand-dark/80 p-5 rounded-2xl border border-white/10 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-bold text-sm text-white">Vincular Dispositivo Bluetooth</h4>
                      <p className="text-xs text-gray-400">Busca y vincula tu impresora térmica Bluetooth cercana.</p>
                    </div>
                    <button
                      onClick={async () => {
                        const success = await connectBluetoothPrinter();
                        if (success) {
                          const conf = getPrinterConfig();
                          setPrinterConfig(conf);
                          showToast('✓ Impresora Bluetooth vinculada con éxito', 'success');
                        } else {
                          showToast('No se pudo vincular la impresora Bluetooth o el navegador no es compatible.', 'error');
                        }
                      }}
                      className="bg-brand-primary hover:bg-brand-primary/90 text-brand-dark font-black px-4 py-2.5 rounded-xl text-xs uppercase flex items-center gap-2 cursor-pointer transition shadow-lg"
                    >
                      <Bluetooth size={16} /> Conectar Bluetooth
                    </button>
                  </div>
                  {printerConfig.bluetoothDeviceName && (
                    <div className="text-xs font-mono text-green-400 bg-green-500/10 p-2.5 rounded-xl border border-green-500/20">
                      ✓ Dispositivo guardado: {printerConfig.bluetoothDeviceName}
                    </div>
                  )}
                </div>
              )}

              {/* Ticket Width Selector */}
              <div className="space-y-3">
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">Ancho del Papel Térmico</label>
                <div className="flex gap-4">
                  <button
                    onClick={() => {
                      const updated = { ...printerConfig, paperWidth: '80mm' as const };
                      setPrinterConfig(updated);
                      savePrinterConfig(updated);
                    }}
                    className={`flex-1 py-3 px-4 rounded-xl font-bold text-xs border uppercase transition ${
                      printerConfig.paperWidth === '80mm'
                        ? 'bg-brand-primary text-brand-dark border-brand-primary'
                        : 'bg-brand-dark/60 text-gray-400 border-white/10 hover:border-white/20'
                    }`}
                  >
                    Papel 80mm (Estándar POS)
                  </button>
                  <button
                    onClick={() => {
                      const updated = { ...printerConfig, paperWidth: '58mm' as const };
                      setPrinterConfig(updated);
                      savePrinterConfig(updated);
                    }}
                    className={`flex-1 py-3 px-4 rounded-xl font-bold text-xs border uppercase transition ${
                      printerConfig.paperWidth === '58mm'
                        ? 'bg-brand-primary text-brand-dark border-brand-primary'
                        : 'bg-brand-dark/60 text-gray-400 border-white/10 hover:border-white/20'
                    }`}
                  >
                    Papel 58mm (Portátil / Estrecho)
                  </button>
                </div>
              </div>

              {/* Test Ticket & Instructions */}
              <div className="pt-4 border-t border-white/10 flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="text-xs text-gray-400 space-y-1">
                  <p className="font-bold text-white">💡 Tip para Impresión Silenciosa Automática en Navegador:</p>
                  <p>Inicia tu navegador Chrome/Edge con la bandera <code className="bg-white/10 px-1.5 py-0.5 rounded text-brand-primary font-mono">--kiosk-printing</code> para imprimir tickets al instante sin abrir la ventana emergente del sistema.</p>
                </div>
                <button
                  onClick={async () => {
                    const testReceiptData = {
                      businessName: settings?.business?.nombre || 'ANTIGRAVITY POS',
                      businessAddress: settings?.business?.direccion || 'Calle Cama de Piedra 34, Nezahualcóyotl',
                      businessPhone: settings?.business?.whatsapp || '55 1234 5678',
                      id: 'TEST-001',
                      orderId: 'TEST-001',
                      date: getLocalDateString(),
                      time: getLocalTimeString(),
                      items: [
                        { name: 'Prueba Tiquetera 80mm', qty: 1, price: 150, total: 150 },
                        { name: 'Snack de Muestra Extra', qty: 2, price: 25, total: 50 }
                      ],
                      totalPrice: 200,
                      cashReceived: 200,
                      cashChange: 0,
                      paymentMethod: 'EFECTIVO',
                      cajero: currentEmployee ? currentEmployee.nombre : 'Cajero TPV'
                    };
                    showToast('Enviando ticket de prueba a la impresora...', 'success');
                    try {
                      await printReceipt(testReceiptData);
                      showToast('✓ Ticket de prueba enviado exitosamente', 'success');
                    } catch (err) {
                      console.error('Error printing test receipt:', err);
                      showToast('No se pudo imprimir el ticket. Revisa la conexión con tu impresora.', 'error');
                    }
                  }}
                  className="w-full md:w-auto bg-green-500/20 hover:bg-green-500 hover:text-brand-dark text-green-400 font-black px-6 py-3 rounded-xl border border-green-500/30 text-xs uppercase transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Printer size={16} /> Imprimir Ticket de Prueba
                </button>
              </div>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {/* ============================================================= */}
      {/* 🪙 POPUP MODAL: CAJA CHICA OPENING SESSION */}
      {isOpeningModalOpen && (
        <div className="fixed inset-0 bg-brand-dark/95 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-brand-card border border-white/10 rounded-[2rem] p-6 text-center space-y-5 shadow-2xl">
            <div className="w-12 h-12 bg-brand-primary/10 rounded-full flex items-center justify-center mx-auto text-brand-primary border border-brand-primary/20">
              <DollarSign size={20} />
            </div>
            
            <div className="space-y-1">
              <h3 className="text-base font-black text-white uppercase tracking-wider">Apertura de Caja Chica</h3>
              <p className="text-xs text-gray-400">Ingresa el fondo de efectivo inicial en caja chica para dar inicio a la jornada de ventas.</p>
            </div>

            <div className="space-y-4">
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-500 font-bold">$</span>
                <input
                  type="number"
                  value={openingAmountInput}
                  onChange={(e) => setOpeningAmountInput(e.target.value)}
                  placeholder="500"
                  className="w-full bg-brand-dark border border-white/10 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-none focus:border-brand-primary font-mono text-white text-center font-black"
                />
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setIsOpeningModalOpen(false)}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-gray-400 py-3 rounded-xl text-xs font-black uppercase transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleOpenCashSession}
                  className="flex-1 bg-brand-primary text-brand-dark py-3 rounded-xl text-xs font-black uppercase transition cursor-pointer hover:brightness-110"
                >
                  Iniciar Turno
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🪙 POPUP MODAL: CAJA CHICA CLOSING CORTE SESSION */}
      {isClosingModalOpen && (
        <div className="fixed inset-0 bg-brand-dark/95 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-brand-card border border-white/10 rounded-[2rem] p-6 text-center space-y-5 shadow-2xl">
            <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center mx-auto text-red-500 border border-red-500/20 animate-pulse">
              <Lock size={20} />
            </div>
            
            <div className="space-y-1">
              <h3 className="text-base font-black text-white uppercase tracking-wider">Corte / Arqueo de Caja</h3>
              <p className="text-xs text-gray-400">Introduce el monto real de efectivo que físicamente tienes en caja chica para el cierre del turno.</p>
            </div>

            <div className="space-y-4 font-mono text-xs">
              <div className="bg-brand-dark p-3.5 rounded-xl border border-white/5 space-y-1.5 text-left">
                <div className="flex justify-between">
                  <span className="text-gray-500">Efectivo Teórico Esperado:</span>
                  <span className="font-bold text-white">{formatMoney(getExpectedCash())}</span>
                </div>
              </div>

              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-gray-500 font-bold">$</span>
                <input
                  type="number"
                  value={realCashInput}
                  onChange={(e) => setRealCashInput(e.target.value)}
                  placeholder="Introduce monto real"
                  className="w-full bg-brand-dark border border-white/10 rounded-xl pl-8 pr-4 py-3 text-sm focus:outline-none focus:border-brand-primary font-mono text-white text-center font-black"
                />
              </div>

              {/* Difference warning */}
              {realCashInput && (
                <div className="text-left p-3 rounded-xl text-[11px] leading-relaxed border bg-white/5 border-white/5">
                  {parseFloat(realCashInput) === getExpectedCash() ? (
                    <span className="text-green-400 font-bold">✓ Caja cuadrada a la perfección.</span>
                  ) : parseFloat(realCashInput) > getExpectedCash() ? (
                    <span className="text-blue-400 font-bold">ℹ Sobrante detectado de: {formatMoney(parseFloat(realCashInput) - getExpectedCash())}</span>
                  ) : (
                    <span className="text-red-400 font-bold">⚠ Faltante detectado de: {formatMoney(getExpectedCash() - parseFloat(realCashInput))}</span>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setIsClosingModalOpen(false)}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-gray-400 py-3 rounded-xl text-xs font-black uppercase transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleCloseCashSession}
                  className="flex-1 bg-red-500 hover:bg-red-600 text-white py-3 rounded-xl text-xs font-black uppercase transition cursor-pointer"
                >
                  Cerrar Turno
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🍿 POPUP MODAL: ADD CUSTOM QUICK PRODUCT */}
      {showCustomItemModal && (
        <div className="fixed inset-0 bg-brand-dark/95 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-brand-card border border-white/10 rounded-[2rem] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 border-b border-white/10 pb-3">
              <PlusCircle size={20} className="text-brand-primary" />
              <h3 className="text-sm font-black text-white uppercase tracking-wider">Agregar Item Rápido</h3>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Nombre del producto</label>
                <input
                  type="text"
                  value={customItemName}
                  onChange={(e) => setCustomItemName(e.target.value)}
                  placeholder="Ej: Snack Extra Grande"
                  className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-primary font-bold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">Precio Cobro ($)</label>
                <input
                  type="number"
                  value={customItemPrice}
                  onChange={(e) => setCustomItemPrice(e.target.value)}
                  placeholder="50"
                  className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-primary font-mono font-bold"
                />
              </div>

              <div className="flex items-center gap-2.5 pt-2">
                <button
                  onClick={() => {
                    setCustomItemName('');
                    setCustomItemPrice('');
                    setShowCustomItemModal(false);
                  }}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-gray-400 py-3 rounded-xl text-xs font-black uppercase transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  onClick={addCustomItem}
                  className="flex-1 bg-brand-primary text-brand-dark py-3 rounded-xl text-xs font-black uppercase transition cursor-pointer hover:brightness-110"
                >
                  Agregar a Venta
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 🛠️ MODAL: SELECCIÓN DE VARIANTES Y EXTRAS (EJ. SALSAS, TAMAÑOS) */}
      {optionsModalProduct && (
        <div className="fixed inset-0 bg-brand-dark/95 z-50 flex items-center justify-center p-4 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg bg-brand-card border border-white/10 rounded-[2rem] p-6 space-y-6 shadow-2xl relative my-8">
            
            {/* Header */}
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-brand-primary uppercase tracking-widest font-mono">Personalizar Snack</span>
                <h3 className="text-lg font-black text-white uppercase tracking-wide leading-tight">{optionsModalProduct.name}</h3>
                <p className="text-xs text-gray-400">{optionsModalProduct.desc || 'Selecciona tus preferencias'}</p>
              </div>
              <button
                onClick={() => setOptionsModalProduct(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/5 transition"
              >
                <X size={20} />
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="space-y-6 max-h-[60vh] overflow-y-auto no-scrollbar pr-1">
              {/* Variants Section */}
              {optionsModalProduct.variants && optionsModalProduct.variants.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                    📏 Variante / Tamaño:
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    {optionsModalProduct.variants.map((v) => {
                      const isSelected = selectedVariant?.name === v.name;
                      return (
                        <button
                          key={v.name}
                          type="button"
                          onClick={() => setSelectedVariant(v)}
                          className={`p-3.5 rounded-2xl border text-left flex flex-col justify-between transition-all cursor-pointer ${
                            isSelected
                              ? 'border-brand-primary bg-brand-primary/10 text-brand-primary shadow-[0_0_15px_rgba(245,158,11,0.1)]'
                              : 'border-white/5 bg-white/5 text-gray-300 hover:border-white/10 hover:bg-white/10'
                          }`}
                        >
                          <span className="text-xs font-black uppercase tracking-wide">{v.name}</span>
                          <span className="text-sm font-mono font-black mt-2">{formatMoney(v.price)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Extras Section */}
              {optionsModalProduct.extras && optionsModalProduct.extras.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                    ✨ Extras / Salsas / Aderezos:
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {optionsModalProduct.extras.map((e) => {
                      const isSelected = selectedExtras.some((item) => item.name === e.name);
                      return (
                        <button
                          key={e.name}
                          type="button"
                          onClick={() => {
                            if (isSelected) {
                              setSelectedExtras(selectedExtras.filter((item) => item.name !== e.name));
                            } else {
                              setSelectedExtras([...selectedExtras, e]);
                            }
                          }}
                          className={`p-3.5 rounded-2xl border text-left flex justify-between items-center transition-all cursor-pointer ${
                            isSelected
                              ? 'border-brand-primary bg-brand-primary/10 text-brand-primary shadow-[0_0_15px_rgba(245,158,11,0.1)]'
                              : 'border-white/5 bg-white/5 text-gray-300 hover:border-white/10'
                          }`}
                        >
                          <span className="text-xs font-bold uppercase flex items-center gap-2.5">
                            <span className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${
                              isSelected 
                                ? 'bg-brand-primary border-brand-primary text-brand-dark' 
                                : 'border-white/20'
                            }`}>
                              {isSelected && <Plus size={10} strokeWidth={4} />}
                            </span>
                            {e.name}
                          </span>
                          <span className="text-xs font-mono font-bold text-gray-400">
                            +{formatMoney(e.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Footer with subtotal and Add Button */}
            <div className="border-t border-white/10 pt-4 space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-gray-400 uppercase font-mono">Subtotal de este artículo:</span>
                <span className="text-xl font-black text-brand-primary font-mono">
                  {formatMoney(getModalProductUnitPrice())}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setOptionsModalProduct(null)}
                  className="flex-1 bg-white/5 hover:bg-white/10 text-gray-300 py-3 rounded-2xl text-xs uppercase font-black transition cursor-pointer text-center"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    addToCart(optionsModalProduct, selectedVariant, selectedExtras);
                    setOptionsModalProduct(null);
                  }}
                  className="flex-1 bg-brand-primary text-brand-dark py-3 rounded-2xl text-xs uppercase font-black transition cursor-pointer text-center hover:brightness-110 shadow-lg font-mono font-bold"
                >
                  Agregar a la Orden
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 🛎️ MODAL: SAVE TO TABLE / DEJAR ABIERTO */}
      {showSaveToTableModal && (
        <div className="fixed inset-0 bg-brand-dark/95 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-md bg-brand-card border border-white/10 rounded-[2rem] p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-3">
                <Utensils size={20} className="text-brand-primary" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">Dejar Pedido Abierto en Mesa</h3>
              </div>
              <button
                onClick={() => setShowSaveToTableModal(false)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/5 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-6">
              <div className="space-y-4">
                <div>
                  <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Selecciona una Mesa:</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(settings?.tables || ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6']).map((mesaName) => {
                      const isSelected = selectedTable === mesaName && !customTableInput;
                      return (
                        <button
                          key={mesaName}
                          type="button"
                          onClick={() => {
                            setSelectedTable(mesaName);
                            setCustomTableInput('');
                          }}
                          className={`py-2 px-3 rounded-xl text-xs font-bold uppercase transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-brand-primary text-brand-dark shadow-[0_0_15px_rgba(245,158,11,0.3)]'
                              : 'bg-white/5 text-gray-300 hover:bg-white/10'
                          }`}
                        >
                          {mesaName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1.5">
                    O escribe una mesa personalizada:
                  </label>
                  <input
                    type="text"
                    value={customTableInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomTableInput(val);
                      setSelectedTable(val);
                    }}
                    placeholder="Ej: Terraza 2, Barra, VIP..."
                    className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-brand-primary font-bold"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    disabled={!selectedTable.trim()}
                    onClick={() => {
                      if (!selectedTable.trim()) return;
                      handleChooseTableAndSave(selectedTable);
                    }}
                    className={`w-full py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                      selectedTable.trim()
                        ? 'bg-brand-primary text-brand-dark hover:brightness-110 cursor-pointer'
                        : 'bg-white/5 text-gray-500 cursor-not-allowed'
                    }`}
                  >
                    Confirmar y Guardar Abierta
                  </button>
                </div>
              </div>

              {/* Cancel Button */}
              <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setShowSaveToTableModal(false)}
                  className="w-full bg-white/5 hover:bg-white/10 text-gray-400 py-2.5 rounded-xl text-xs font-black uppercase transition cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* REAL-TIME NEW ONLINE ORDER NOTIFICATION BANNER */}
      {/* ========================================== */}
      <AnimatePresence>
        {newOrderNotification && (
          <motion.div
            initial={{ opacity: 0, y: -60, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -60, scale: 0.95 }}
            className="fixed top-4 left-1/2 transform -translate-x-1/2 z-[1000] w-11/12 max-w-lg bg-gradient-to-r from-amber-600 via-brand-primary to-orange-600 text-brand-dark p-4 sm:p-5 rounded-3xl shadow-[0_20px_50px_rgba(242,125,38,0.5)] border-2 border-white/30"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-white text-brand-dark flex items-center justify-center font-black text-xl animate-bounce shadow">
                  🔔
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="bg-black/25 text-white font-black text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-md">
                      ¡NUEVO PEDIDO ONLINE!
                    </span>
                    <span className="text-white font-mono text-xs font-bold">
                      ${newOrderNotification.totalPrice.toFixed(2)}
                    </span>
                  </div>
                  <h4 className="font-black text-white text-base leading-tight mt-1">
                    {newOrderNotification.customerName}
                  </h4>
                  <p className="text-xs text-white/90 font-medium mt-0.5">
                    Tipo: <strong>{newOrderNotification.deliveryType}</strong> • {newOrderNotification.itemsCount} producto(s)
                  </p>
                </div>
              </div>

              <button
                onClick={() => setNewOrderNotification(null)}
                className="text-white/80 hover:text-white p-1.5 rounded-xl hover:bg-black/10 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex gap-2 mt-3 pt-2.5 border-t border-white/20">
              <button
                onClick={() => {
                  setShowOnlineOrdersModal(true);
                  setNewOrderNotification(null);
                }}
                className="flex-1 bg-white text-brand-dark font-black text-xs py-2.5 px-3 rounded-xl hover:bg-amber-100 transition shadow cursor-pointer flex items-center justify-center gap-1.5 uppercase tracking-wide"
              >
                <ShoppingBag size={15} /> Ver Pedidos Online
              </button>
              <button
                onClick={() => setNewOrderNotification(null)}
                className="bg-black/20 text-white font-bold text-xs py-2.5 px-4 rounded-xl hover:bg-black/30 transition cursor-pointer uppercase tracking-wide"
              >
                Entendido
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================== */}
      {/* ONLINE ORDERS MODAL / DRAWER FOR POS */}
      {/* ========================================== */}
      <AnimatePresence>
        {showOnlineOrdersModal && (
          <div className="fixed inset-0 z-[980] flex justify-center items-center p-3 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowOnlineOrdersModal(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-brand-card w-full max-w-4xl h-[85vh] rounded-[2.5rem] border border-white/10 shadow-2xl relative z-10 flex flex-col overflow-hidden"
            >
              {/* Header */}
              <div className="p-5 sm:p-6 border-b border-white/10 flex items-center justify-between flex-shrink-0 bg-brand-dark/40">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-brand-primary/20 text-brand-primary flex items-center justify-center font-bold border border-brand-primary/30">
                    <ShoppingBag size={20} />
                  </div>
                  <div>
                    <h3 className="text-lg font-black text-white uppercase tracking-wider">Pedidos Online Tienda Pública</h3>
                    <p className="text-xs text-gray-400">Escuchando en tiempo real desde Firestore</p>
                  </div>
                </div>

                <button
                  onClick={() => setShowOnlineOrdersModal(false)}
                  className="p-2 text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl transition cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Status Filter */}
              <div className="p-4 bg-brand-dark/20 border-b border-white/5 flex gap-2 flex-wrap flex-shrink-0">
                {['todos', 'nuevo', 'recibido', 'preparando', 'en_camino', 'entregado', 'cancelado'].map(st => (
                  <button
                    key={st}
                    onClick={() => setOnlineOrderFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase transition cursor-pointer ${
                      onlineOrderFilter === st ? 'bg-brand-primary text-brand-dark shadow' : 'bg-white/5 text-gray-400 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {/* Orders List */}
              <div className="flex-grow overflow-y-auto p-4 sm:p-6 space-y-4 no-scrollbar">
                {onlineOrders.filter(o => onlineOrderFilter === 'todos' ? true : o.status === onlineOrderFilter).length === 0 ? (
                  <div className="py-20 text-center text-gray-500">
                    <ShoppingBag size={40} className="mx-auto mb-2 opacity-30" />
                    <p className="text-sm font-bold">No hay pedidos online con el filtro seleccionado</p>
                  </div>
                ) : (
                  onlineOrders
                    .filter(o => onlineOrderFilter === 'todos' ? true : o.status === onlineOrderFilter)
                    .map(order => (
                      <div key={order.id} className="bg-brand-dark/60 border border-white/10 rounded-2xl p-4 sm:p-5 hover:border-brand-primary/30 transition space-y-3">
                        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 pb-3 border-b border-white/5">
                          <div className="flex items-center gap-2">
                            <span className="text-white font-black text-base font-mono">#{order.id.slice(-6).toUpperCase()}</span>
                            <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-md ${
                              order.status === 'nuevo' ? 'bg-red-500/20 text-red-400 border border-red-500/30 animate-pulse' :
                              order.status === 'entregado' ? 'bg-green-500/20 text-green-400 border border-green-500/30' :
                              'bg-brand-primary/20 text-brand-primary border border-brand-primary/30'
                            }`}>
                              {order.status}
                            </span>
                            <span className="text-xs text-gray-400 font-mono">
                              • {order.deliveryType === 'domicilio' ? '🛵 Domicilio' : '🛍️ Recoger'}
                            </span>
                          </div>

                          <div className="flex gap-1.5 flex-wrap">
                            {order.status !== 'entregado' && order.status !== 'cancelado' && (
                              <>
                                <button
                                  onClick={() => updateOrderStatus(order.id, 'recibido')}
                                  className="bg-brand-primary/20 hover:bg-brand-primary text-brand-primary hover:text-brand-dark px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer"
                                >
                                  Recibir
                                </button>
                                <button
                                  onClick={() => updateOrderStatus(order.id, 'en_camino')}
                                  className="bg-blue-500/20 hover:bg-blue-500 text-blue-400 hover:text-white px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer"
                                >
                                  En Camino
                                </button>
                                <button
                                  onClick={() => updateOrderStatus(order.id, 'entregado')}
                                  className="bg-green-500/20 hover:bg-green-500 text-green-400 hover:text-white px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer"
                                >
                                  Entregado
                                </button>
                              </>
                            )}
                            <button
                              onClick={() => updateOrderStatus(order.id, 'cancelado')}
                              className="bg-red-500/20 hover:bg-red-500 text-red-400 hover:text-white px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                          <div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Cliente</span>
                            <p className="font-bold text-white text-sm">{order.customerName}</p>
                            <p className="text-brand-primary font-mono">{order.phone}</p>
                            {order.address && <p className="text-gray-400 text-[11px] mt-1">📍 {order.address}</p>}
                          </div>

                          <div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Detalles</span>
                            <p className="text-gray-300">Pago: <strong className="uppercase text-white">{order.paymentMethod}</strong></p>
                            <p className="text-gray-300">Hora: <span className="font-mono">{order.date} {order.time}</span></p>
                            {order.comments && <p className="text-amber-400 italic mt-1">"{order.comments}"</p>}
                          </div>

                          <div>
                            <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block">Productos</span>
                            <div className="space-y-1 mt-1 max-h-24 overflow-y-auto no-scrollbar">
                              {order.items?.map((it, idx) => (
                                <div key={idx} className="flex justify-between text-[11px]">
                                  <span className="text-gray-300">{it.qty}x {it.name} {it.variant ? `(${it.variant})` : ''}</span>
                                  <span className="font-mono text-white">${it.totalPrice}</span>
                                </div>
                              ))}
                            </div>
                            <div className="pt-2 border-t border-white/10 flex justify-between items-center mt-2">
                              <span className="font-bold text-gray-400">Total:</span>
                              <span className="font-black text-brand-primary text-base font-mono">${order.totalPrice?.toFixed(2)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================== */}
      {/* TOAST SYSTEM ACCESSIBLE OVERLAY */}
      {/* ========================================== */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-[999] flex items-center gap-3 bg-brand-card/90 backdrop-blur-md border border-white/10 shadow-2xl p-4 rounded-2xl max-w-sm"
          >
            <div className={`w-3 h-3 rounded-full ${toast.type === 'success' ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)] animate-pulse' : 'bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.6)] animate-pulse'}`} />
            <p className="text-sm font-bold text-white leading-tight">
              {toast.message}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ========================================== */}
      {/* CONFIRMATION SYSTEM MODAL OVERLAY */}
      {/* ========================================== */}
      <AnimatePresence>
        {confirmModal && (
          <div className="fixed inset-0 z-[990] flex justify-center items-center p-4">
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }} 
              onClick={() => setConfirmModal(null)} 
              className="fixed inset-0 bg-black/85 backdrop-blur-md" 
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }} 
              animate={{ scale: 1, opacity: 1 }} 
              exit={{ scale: 0.95, opacity: 0 }} 
              className="bg-brand-card w-full max-w-md rounded-[2.5rem] border border-white/10 shadow-2xl relative z-10 p-8 text-center"
            >
              <div className="w-16 h-16 bg-brand-primary/10 rounded-full flex items-center justify-center mx-auto mb-5 border border-brand-primary/20">
                <HelpCircle className="text-brand-primary animate-bounce" size={28} />
              </div>
              <h3 className="text-xl font-display font-black text-white uppercase tracking-wide mb-2">
                {confirmModal.title}
              </h3>
              <p className="text-sm text-gray-400 mb-6 leading-relaxed">
                {confirmModal.message}
              </p>
              <div className="flex gap-4 justify-center">
                <button 
                  type="button" 
                  onClick={() => setConfirmModal(null)} 
                  className="px-6 py-3 rounded-xl text-gray-400 hover:text-white font-bold transition hover:bg-white/5 cursor-pointer text-sm"
                >
                  Cancelar
                </button>
                <button 
                  type="button" 
                  onClick={() => {
                    confirmModal.onConfirm();
                    setConfirmModal(null);
                  }} 
                  className="bg-red-500 hover:bg-red-600 text-white font-black px-6 py-3 rounded-xl transition-all cursor-pointer text-sm shadow-lg shadow-red-500/20 active:translate-y-[2px]"
                >
                  Sí, Confirmar
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
