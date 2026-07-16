import React, { useState, useEffect } from 'react';
import { 
  Search, Plus, Minus, Trash2, DollarSign, TrendingUp, Calendar, CreditCard, 
  Send, Layers, Settings, AlertCircle, CheckCircle2, Calculator, TrendingDown, 
  RefreshCw, FileText, BarChart3, Edit, PlusCircle, User, Info, Archive,
  ArrowLeft, ShoppingBag, Printer, ChevronLeft, ChevronRight, X, Clock, HelpCircle,
  Lock, Utensils
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Category, Product, SiteSettings } from '../types';
import { 
  subscribeToPOSOrders, 
  savePOSOrder, 
  subscribeToPOSSessions, 
  savePOSSession, 
  subscribeToOpenTabs, 
  saveOpenTab, 
  deleteOpenTab 
} from '../lib/db-service';

interface POSModuleProps {
  categories: Category[];
  products: Product[];
  saveProduct: (prod: Product) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  onBackToAdmin?: () => void;
  settings?: SiteSettings;
}

// Interfaces specific to POS
export type OrderType = 'comer_aqui' | 'llevar';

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
  inflows: CashMovement[];
  outflows: CashMovement[];
  status: 'abierta' | 'cerrada';
  openedAt: string;
  closedAt?: string;
}

export default function POSModule({ categories, products, saveProduct, deleteProduct, onBackToAdmin, settings }: POSModuleProps) {
  // --- STATE ---
  const [activePOSTab, setActivePOSTab] = useState<'ventas' | 'historial' | 'caja' | 'reportes' | 'productos'>('ventas');
  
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
  const [customTableInput, setCustomTableInput] = useState<string>('');

  // Orders History State
  const [posOrders, setPosOrders] = useState<POSOrder[]>([]);
  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState<POSOrder | null>(null);
  const [orderDateFilter, setOrderDateFilter] = useState<string>(new Date().toISOString().split('T')[0]);

  // Product management specific to POS
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [productFilterSearch, setProductFilterSearch] = useState('');

  // Report state filters
  const [reportPeriod, setReportPeriod] = useState<'diario' | 'semanal' | 'mensual'>('diario');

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

  // --- REAL-TIME FIRESTORE SUBSCRIPTIONS ---
  useEffect(() => {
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

    return () => {
      unsubscribeOrders();
      unsubscribeTabs();
      unsubscribeSessions();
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
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(amount);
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
      alert('Por favor introduce un fondo inicial válido.');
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
      openedAt: `${getLocalDateString()} ${getLocalTimeString()}`
    };

    syncSessionToStorage(newSession);
    setIsOpeningModalOpen(false);
  };

  const handleRegisterMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentSession) return;

    const amount = parseFloat(cashMovementAmount);
    if (isNaN(amount) || amount <= 0) {
      alert('Monto inválido.');
      return;
    }

    if (!cashMovementConcept.trim()) {
      alert('Por favor indica un concepto.');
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
    alert('Movimiento registrado con éxito.');
  };

  const handleCloseCashSession = () => {
    if (!currentSession) return;
    const realCash = parseFloat(realCashInput);
    if (isNaN(realCash) || realCash < 0) {
      alert('Por favor introduce un monto de efectivo real en caja.');
      return;
    }

    const updatedSession: CashSession = {
      ...currentSession,
      closingAmountReal: realCash,
      status: 'cerrada',
      closedAt: `${getLocalDateString()} ${getLocalTimeString()}`
    };

    syncSessionToStorage(updatedSession);
    setCurrentSession(null);
    setRealCashInput('');
    setIsClosingModalOpen(false);
    alert('Caja cerrada con éxito. El reporte de corte ha sido guardado.');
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
      alert('Por favor ingresa un nombre y precio válidos para el producto personalizado.');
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
    setOrderType(null);
    setSelectedTable('');
    setCustomTableInput('');
    setActiveTabId(null);
    setIsOrderTypeModalOpen(true);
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
      alert('El carrito está vacío.');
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
      alert(`Mesa "${selectedTable}" actualizada con éxito.`);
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
      alert(`Mesa "${selectedTable}" guardada abierta.`);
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
    if (confirm(`¿Estás seguro de eliminar la mesa "${tableName}"? Se cancelará el pedido pendiente.`)) {
      const updated = openTabs.filter(t => t.id !== tabId);
      saveOpenTabsToLocalStorage(updated);
    }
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

  const handleRegisterSale = () => {
    if (cart.length === 0) {
      alert('El carrito está vacío.');
      return;
    }

    if (!currentSession) {
      alert('Debes tener una sesión de caja chica ABIERTA para registrar ventas.');
      setActivePOSTab('caja');
      setIsCheckoutDrawerOpen(false);
      setIsCreatingOrder(false);
      return;
    }

    if (selectedPaymentMethod === 'efectivo' && !isCashSufficient()) {
      alert('El efectivo recibido es insuficiente para cubrir el total.');
      return;
    }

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
      tableName: selectedTable || undefined
    };

    const updatedOrders = [newOrder, ...posOrders];
    saveOrdersToLocalStorage(updatedOrders);

    // Update Expected cash in current session if payment method is cash
    if (selectedPaymentMethod === 'efectivo') {
      const updatedSession = { ...currentSession };
      updatedSession.closingAmountExpected += cartTotal;
      syncSessionToStorage(updatedSession);
    }

    // If order comes from an open tab, remove it
    if (activeTabId) {
      const updatedTabs = openTabs.filter(t => t.id !== activeTabId);
      saveOpenTabsToLocalStorage(updatedTabs);
    }

    // Save for success dialog
    setLastSuccessOrder(newOrder);
    
    // Reset states
    setCart([]);
    setCashReceivedInput('');
    setOrderType(null);
    setSelectedTable('');
    setActiveTabId(null);
    setCustomTableInput('');
    setIsCheckoutDrawerOpen(false);
  };

  const handleCancelOrder = (orderId: string) => {
    if (!confirm('¿Estás seguro de cancelar esta venta del día? El monto será descontado de los totales.')) {
      return;
    }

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

    alert('Venta cancelada correctamente.');
    if (selectedOrderForDetail?.id === orderId) {
      setSelectedOrderForDetail(null);
    }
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
    } else {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(now.getDate() - 30);
      filtered = activeOrders.filter(o => new Date(o.date).getTime() >= thirtyDaysAgo.getTime());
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
    
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const dayStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      dailyDataMap[dayStr] = 0;
      labelList.push(dayStr);
    }

    filtered.forEach(o => {
      if (dailyDataMap[o.date] !== undefined) {
        dailyDataMap[o.date] += o.totalPrice;
      }
    });

    const chartData = labelList.map(dateStr => {
      const d = new Date(dateStr + 'T00:00:00');
      const label = d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric' });
      return { label, value: dailyDataMap[dateStr] || 0 };
    });

    return { cash, transfer, card, totalSales, topProducts, chartData, count: filtered.length };
  };

  const reports = getReportsData();

  // --- CRUD PRODUCT HANDLING ---
  const startCreateProduct = () => {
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
    setEditingProduct({ ...p });
  };

  const handleSaveProductFromPOS = async (e: React.FormEvent) => {
    e.preventDefault();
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
      alert('Producto guardado correctamente en Firestore.');
    } catch (err: any) {
      alert('Error guardando producto: ' + err.message);
    }
  };

  const handleDeleteProductFromPOS = async (id: string) => {
    if (confirm('¿Estás seguro de eliminar este producto? Se eliminará de la base de datos de Firestore.')) {
      try {
        await deleteProduct(id);
        alert('Producto eliminado.');
      } catch (err: any) {
        alert('Error eliminando producto: ' + err.message);
      }
    }
  };

  // Helper to get selected item qty in active cart
  const getProductQtyInCart = (productId: string) => {
    const item = cart.find(i => i.product.id === productId);
    return item ? item.qty : 0;
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden text-white bg-brand-dark font-sans select-none">
      
      {/* 👑 PREMIUM DEDICATED POS TERMINAL NAVIGATION BAR */}
      <header className="flex-shrink-0 bg-brand-card/95 border-b border-white/10 px-6 py-4 flex items-center justify-between shadow-lg relative z-20">
        <div className="flex items-center gap-4">
          {onBackToAdmin && (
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
              className="bg-white/5 hover:bg-brand-primary hover:text-brand-dark p-2.5 rounded-xl text-gray-300 transition-all flex items-center gap-2 cursor-pointer border border-white/5 font-bold text-xs"
            >
              <ChevronLeft size={16} /> Salir al Panel
            </button>
          )}
          <div className="flex items-center gap-2.5">
            <span className="text-xl">👑</span>
            <div>
              <h1 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-1.5">
                EL REY DE LOS SNACKS <span className="text-[10px] bg-brand-primary/10 text-brand-primary border border-brand-primary/20 px-2 py-0.5 rounded font-black tracking-widest font-mono">TPV TERMINAL</span>
              </h1>
              <p className="text-[9px] text-gray-500 font-bold uppercase tracking-widest mt-0.5 font-mono">Operador: Administrador Master</p>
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
              <div className="flex-grow flex flex-col justify-center items-center max-w-4xl mx-auto w-full py-10 space-y-8 overflow-y-auto no-scrollbar">
                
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
                                  Añadir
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
                <div className="flex-grow overflow-y-auto no-scrollbar pb-4">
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

                {/* 🛒 PANEL EN VIVO DE PRODUCTOS EN EL CARRITO */}
                {cart.length > 0 && (
                  <div className="flex-shrink-0 bg-brand-dark/40 border-t border-white/5 p-4 space-y-2 max-h-44 overflow-y-auto no-scrollbar">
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

                {/* 🛒 FLOATING STICKY ACTION BOTTOM BAR (Trigger Payment Methods "cuando elija") */}
                <div className="flex-shrink-0 bg-brand-card/95 border-t border-white/10 p-4 flex flex-col sm:flex-row items-center justify-between gap-4 z-10 backdrop-blur shadow-2xl">
                  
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
                          Añadir y Dejar Abierta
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
                      <button
                        onClick={() => setIsCheckoutDrawerOpen(true)}
                        disabled={cart.length === 0}
                        className="flex-grow sm:flex-grow-0 bg-brand-primary text-brand-dark px-8 py-3.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-[0_4px_16px_rgba(245,158,11,0.25)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]"
                      >
                        SELECCIONAR MÉTODO DE PAGO ({formatMoney(cartTotal)}) →
                      </button>
                    )}
                  </div>

                </div>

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
                          onClick={handleRegisterSale}
                          disabled={selectedPaymentMethod === 'efectivo' && !isCashSufficient()}
                          className="w-full bg-brand-primary text-brand-dark font-black py-4 rounded-2xl text-xs uppercase tracking-widest transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01] active:scale-[0.99] disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <CheckCircle2 size={16} /> REGISTRAR COBRO Y FINALIZAR VENTA ({formatMoney(cartTotal)})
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
                    #root, header, nav, footer, .no-print, button, .modal-backdrop {
                      display: none !important;
                    }
                    body {
                      background: white !important;
                      color: black !important;
                    }
                    .print-modal-overlay {
                      position: absolute !important;
                      background: white !important;
                      padding: 0 !important;
                      margin: 0 !important;
                      inset: 0 !important;
                      display: block !important;
                      z-index: auto !important;
                    }
                    .print-modal-card {
                      background: white !important;
                      box-shadow: none !important;
                      border: none !important;
                      max-width: 100% !important;
                      width: 100% !important;
                      padding: 0 !important;
                      margin: 0 !important;
                      border-radius: 0 !important;
                    }
                    .thermal-ticket {
                      width: 100% !important;
                      max-width: 100% !important;
                      border: none !important;
                      box-shadow: none !important;
                      padding: 10px !important;
                      margin: 0 !important;
                      background: white !important;
                      color: black !important;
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
                        {lastSuccessOrder.orderType === 'comer_aqui' ? `Mesa: ${lastSuccessOrder.tableName || 'S/N'}` : 'Para Llevar'}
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
                  <div className="grid grid-cols-2 gap-3 pt-2 no-print">
                    <button
                      onClick={() => {
                        window.print();
                      }}
                      className="bg-white/5 hover:bg-white/10 text-white font-bold py-3.5 rounded-xl text-xs uppercase tracking-wider border border-white/5 transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Printer size={14} /> Imprimir
                    </button>
                    <button
                      onClick={() => {
                        setLastSuccessOrder(null);
                        setIsCreatingOrder(false);
                      }}
                      className="bg-brand-primary text-brand-dark font-black py-3.5 rounded-xl text-xs uppercase tracking-wider transition hover:brightness-110 cursor-pointer"
                    >
                      Siguiente Venta
                    </button>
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
            <div className="flex-grow md:w-2/3 bg-brand-card/30 border border-white/5 rounded-[2rem] p-5 flex flex-col overflow-hidden min-h-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4 flex-shrink-0">
                <h3 className="text-base font-black uppercase tracking-wider text-white">Listado de Ventas</h3>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-400">Filtrar Fecha:</span>
                  <input
                    type="date"
                    value={orderDateFilter}
                    onChange={(e) => setOrderDateFilter(e.target.value)}
                    className="bg-brand-dark border border-white/10 rounded-xl px-3.5 py-1.5 text-xs text-white focus:outline-none focus:border-brand-primary font-mono"
                  />
                </div>
              </div>

              {/* Table / List scrollable */}
              <div className="flex-grow overflow-y-auto no-scrollbar py-4 space-y-3">
                {posOrders
                  .filter(o => o.date === orderDateFilter)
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
                          <p className="text-xs text-gray-500 mt-1 font-mono flex items-center gap-1.5 flex-wrap">
                            <span>Hora: {order.time}</span>
                            <span>•</span>
                            <span>{order.items.reduce((sum, i) => sum + i.qty, 0)} items</span>
                            <span>•</span>
                            {order.orderType === 'comer_aqui' ? (
                              <span className="text-emerald-400 font-bold">Mesa: {order.tableName || 'Mesa'}</span>
                            ) : (
                              <span className="text-amber-400 font-bold">Para Llevar</span>
                            )}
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
            <div className="md:w-1/3 bg-brand-card border border-white/10 rounded-[2rem] p-5 flex flex-col overflow-hidden min-h-0">
              {selectedOrderForDetail ? (
                <div className="h-full flex flex-col justify-between overflow-hidden">
                  <div className="overflow-hidden flex flex-col">
                     <div className="border-b border-white/10 pb-4 mb-4 flex-shrink-0">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest font-mono">ID Venta</span>
                          <h3 className="text-lg font-black text-white font-mono">#{selectedOrderForDetail.id.slice(-12).toUpperCase()}</h3>
                        </div>
                        {selectedOrderForDetail.orderType === 'comer_aqui' ? (
                          <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black px-2.5 py-1 rounded-full uppercase">
                            Mesa: {selectedOrderForDetail.tableName || 'Mesa'}
                          </span>
                        ) : (
                          <span className="bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[9px] font-black px-2.5 py-1 rounded-full uppercase">
                            Para Llevar
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 mt-1 font-mono">Registrado: {selectedOrderForDetail.date} a las {selectedOrderForDetail.time}</p>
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

                  {selectedOrderForDetail.status === 'completado' && (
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
            className="grid grid-cols-1 lg:grid-cols-3 gap-6 overflow-y-auto no-scrollbar pb-10"
          >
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
            <div className="flex gap-2 border-b border-white/5 pb-4">
              {['diario', 'semanal', 'mensual'].map((p) => (
                <button
                  key={p}
                  onClick={() => setReportPeriod(p as any)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition cursor-pointer ${
                    reportPeriod === p ? 'bg-brand-primary text-brand-dark' : 'bg-brand-card text-gray-400 hover:text-white border border-white/5'
                  }`}
                >
                  Periodo {p === 'diario' ? 'Hoy' : p === 'semanal' ? 'Últimos 7 Días' : 'Últimos 30 Días'}
                </button>
              ))}
            </div>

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
                  <h3 className="text-sm font-black uppercase tracking-wider text-white mb-6">Tendencia de Ventas (Últimos 7 Días)</h3>
                  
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
            <div className="flex-grow md:w-2/3 bg-brand-card/30 border border-white/5 rounded-[2rem] p-5 flex flex-col overflow-hidden min-h-0">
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
            <div className="md:w-1/3 bg-brand-card border border-white/10 rounded-[2rem] p-5 flex flex-col overflow-hidden min-h-0">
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

                      {/* Image URL */}
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">URL de Imagen</label>
                        <input
                          type="text"
                          value={editingProduct.img || ''}
                          onChange={(e) => setEditingProduct({ ...editingProduct, img: e.target.value })}
                          className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-primary text-white"
                        />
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

      {/* 🛎️ MODAL: CHOOSE ORDER TYPE (COMER AQUÍ VS PARA LLEVAR) */}
      {isOrderTypeModalOpen && (
        <div className="fixed inset-0 bg-brand-dark/95 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="w-full max-w-md bg-brand-card border border-white/10 rounded-[2rem] p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-3">
                <HelpCircle size={20} className="text-brand-primary" />
                <h3 className="text-sm font-black text-white uppercase tracking-wider">¿Cómo es el pedido?</h3>
              </div>
              <button
                onClick={() => setIsOrderTypeModalOpen(false)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/5 transition"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-6">
              {/* Main Order Type Options */}
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setOrderType('llevar');
                    setSelectedTable('');
                    setIsCreatingOrder(true);
                    setIsOrderTypeModalOpen(false);
                  }}
                  className={`py-5 px-4 rounded-2xl border flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer ${
                    orderType === 'llevar'
                      ? 'border-brand-primary bg-brand-primary/10 text-brand-primary shadow-[0_0_15px_rgba(245,158,11,0.1)]'
                      : 'border-white/5 bg-white/5 text-gray-300 hover:border-white/10 hover:bg-white/10'
                  }`}
                >
                  <ShoppingBag size={24} className={orderType === 'llevar' ? 'text-brand-primary' : 'text-gray-400'} />
                  <span className="text-xs font-black uppercase tracking-wider">Para Llevar</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOrderType('comer_aqui');
                    setSelectedTable('');
                    setCustomTableInput('');
                  }}
                  className={`py-5 px-4 rounded-2xl border flex flex-col items-center justify-center gap-2.5 transition-all cursor-pointer ${
                    orderType === 'comer_aqui'
                      ? 'border-brand-primary bg-brand-primary/10 text-brand-primary shadow-[0_0_15px_rgba(245,158,11,0.1)]'
                      : 'border-white/5 bg-white/5 text-gray-300 hover:border-white/10 hover:bg-white/10'
                  }`}
                >
                  <Utensils size={24} className={orderType === 'comer_aqui' ? 'text-brand-primary' : 'text-gray-400'} />
                  <span className="text-xs font-black uppercase tracking-wider">Comer Aquí</span>
                </button>
              </div>

              {/* Table Selector for Comer Aquí */}
              {orderType === 'comer_aqui' && (
                <div className="space-y-4 border-t border-white/5 pt-4">
                  <div>
                    <span className="block text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Selecciona una Mesa:</span>
                    <div className="grid grid-cols-3 gap-2">
                      {['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6'].map((mesaName) => {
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
                      O mesa personalizada:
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
                        setIsCreatingOrder(true);
                        setIsOrderTypeModalOpen(false);
                      }}
                      className={`w-full py-3 rounded-xl text-xs font-black uppercase tracking-widest transition-all ${
                        selectedTable.trim()
                          ? 'bg-brand-primary text-brand-dark hover:brightness-110 cursor-pointer'
                          : 'bg-white/5 text-gray-500 cursor-not-allowed'
                      }`}
                    >
                      Confirmar e Iniciar Pedido
                    </button>
                  </div>
                </div>
              )}

              {/* Back out / Cancel */}
              <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setIsOrderTypeModalOpen(false)}
                  className="w-full bg-white/5 hover:bg-white/10 text-gray-400 py-2.5 rounded-xl text-xs font-black uppercase transition cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
