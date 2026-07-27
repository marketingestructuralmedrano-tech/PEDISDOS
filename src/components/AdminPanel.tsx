import React, { useState, useEffect } from 'react';
import { 
  Lock, LogOut, Settings, ShoppingBag, Plus, Trash2, Edit2, Copy, EyeOff, Eye, 
  ChevronRight, BarChart3, Image as ImageIcon, MapPin, Phone, MessageSquare, 
  Layers, Volume2, Save, Calendar, CheckSquare, RefreshCw, X, ArrowUpRight, DollarSign, Upload,
  TrendingUp, Users, ShoppingCart, Percent, Menu, HelpCircle, Share2, Link as LinkIcon, Check, ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { DEFAULT_SETTINGS } from '../lib/firebase';
import { 
  Category, Product, Order, SiteSettings, Banner, Promotion, 
  ProductVariant, ProductExtra, Employee 
} from '../types';
import { 
  updateSettings, saveCategory, deleteCategory, saveProduct, 
  deleteProduct, saveBanner, deleteBanner, savePromotion, 
  deletePromotion, updateOrderStatus, deleteOrder,
  clearAllOrders, clearAllPOSOrders, formatErrorMessage
} from '../lib/db-service';
import {
  loginAdminSimple,
  logoutEmployee,
  createEmployeeAccount,
  updateEmployeeDoc,
  deleteEmployeeDoc,
  subscribeToEmployeesList,
  DEFAULT_ADMIN_USER
} from '../lib/auth-service';
import POSModule from './POSModule';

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

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  products: Product[];
  orders: Order[];
  banners: Banner[];
  promotions: Promotion[];
  settings: SiteSettings;
  currentEmployee?: Employee | null;
  onLogout?: () => void;
}

type AdminTab = 'statistics' | 'products' | 'categories' | 'banners' | 'colors' | 'business' | 'orders' | 'pos' | 'employees' | 'links';

export default function AdminPanel({
  isOpen,
  onClose,
  categories,
  products,
  orders,
  banners,
  promotions,
  settings,
  currentEmployee,
  onLogout
}: AdminPanelProps) {
  // Auth state
  const [user, setUser] = useState<any>(null);
  const [email, setEmail] = useState(DEFAULT_ADMIN_USER);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showEmployeePassInAdmin, setShowEmployeePassInAdmin] = useState(false);

  // Active tab
  const [activeTab, setActiveTab] = useState<AdminTab>('statistics');

  // UI States (Toasts, Confirmation Dialogs, Responsive Drawer)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleCopyLink = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLinkKey(key);
    showToast('¡Enlace copiado al portapapeles!', 'success');
    setTimeout(() => setCopiedLinkKey(null), 2500);
  };

  const handleConfirmAction = (title: string, message: string, onConfirm: () => void) => {
    setConfirmModal({ title, message, onConfirm });
  };

  const renderSidebar = (isMobile: boolean) => {
    const pendingOrdersCount = orders.filter(o => o.status === 'nuevo').length;
    const outOfStockProductsCount = products.filter(prod => prod.status === 'agotado').length;

    return (
      <div className="flex flex-col h-full w-full">
        <div className="p-6 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img 
              src={settings?.logos?.logoUrl || 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg'} 
              className="w-10 h-10 rounded-full object-cover border border-brand-primary"
              alt="Logo"
            />
            <div>
              <h2 className="text-xs font-display font-black text-white leading-none uppercase tracking-wide">{settings?.business?.nombre || 'EL REY'}</h2>
              <span className="text-[9px] text-brand-primary tracking-widest mt-1 block font-bold uppercase">SYSTEM PRO</span>
            </div>
          </div>
          {isMobile && (
            <button 
              onClick={() => setIsMobileSidebarOpen(false)}
              className="p-1.5 bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white rounded-lg cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>

        <nav className="p-4 flex-grow space-y-1.5 overflow-y-auto no-scrollbar">
          <button 
            onClick={() => { setActiveTab('statistics'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'statistics' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <BarChart3 size={18} /> Dashboard / Resumen
          </button>

          <button 
            onClick={() => { setActiveTab('pos'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'pos' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <DollarSign size={18} /> Punto de Venta (POS)
          </button>

          <button 
            onClick={() => { setActiveTab('orders'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'orders' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <div className="flex items-center gap-3">
              <ShoppingCart size={18} /> Pedidos Online
            </div>
            {pendingOrdersCount > 0 && (
              <span className="bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">
                {pendingOrdersCount}
              </span>
            )}
          </button>

          <button 
            onClick={() => { setActiveTab('products'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'products' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <div className="flex items-center gap-3">
              <Layers size={18} /> Productos
            </div>
            {outOfStockProductsCount > 0 && (
              <span className="bg-yellow-500 text-brand-dark text-[10px] font-bold px-2 py-0.5 rounded-full">
                {outOfStockProductsCount}
              </span>
            )}
          </button>

          <button 
            onClick={() => { setActiveTab('categories'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'categories' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <Layers size={18} /> Categorías
          </button>

          <button 
            onClick={() => { setActiveTab('banners'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'banners' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <ImageIcon size={18} /> Banners
          </button>

          <button 
            onClick={() => { setActiveTab('links'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'links' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <Share2 size={18} /> Compartir Enlaces
          </button>

          <button 
            onClick={() => { setActiveTab('colors'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'colors' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <Settings size={18} /> Colores & Logos
          </button>

          <button 
            onClick={() => { setActiveTab('business'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'business' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <MapPin size={18} /> Datos del Negocio
          </button>

          <button 
            onClick={() => { setActiveTab('employees'); if (isMobile) setIsMobileSidebarOpen(false); }}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold transition cursor-pointer ${activeTab === 'employees' ? 'bg-brand-primary text-brand-dark shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
          >
            <Users size={18} /> Empleados & Roles
          </button>
        </nav>

        <div className="p-4 border-t border-white/10 mt-auto space-y-4">
          <div className="px-2 space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)] animate-pulse" />
              <span className="text-[10px] text-gray-400 font-mono">BASE DE DATOS: FIRESTORE ACTIVA</span>
            </div>
            <div className="flex items-center gap-3 bg-white/5 p-2 rounded-xl border border-white/5">
              <div className="w-8 h-8 rounded-full bg-brand-primary/20 flex items-center justify-center border border-brand-primary/20">
                <span className="font-display font-black text-xs text-brand-primary">AG</span>
              </div>
              <div>
                <p className="text-xs font-bold text-white leading-none">Administrador General</p>
                <p className="text-[9px] text-gray-500 mt-1 uppercase tracking-widest font-bold">PLAN COMPLETO</p>
              </div>
            </div>
          </div>

          <button 
            onClick={() => { handleLogout(); if (isMobile) setIsMobileSidebarOpen(false); }}
            className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-bold text-red-500 hover:bg-red-500/10 transition cursor-pointer"
          >
            <LogOut size={16} /> Cerrar Sesión
          </button>
        </div>
      </div>
    );
  };

  // Search/Filters
  const [productSearch, setProductSearch] = useState('');
  const [orderFilter, setOrderFilter] = useState<string>('todos');

  // Editing structures
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [editingPromo, setEditingPromo] = useState<Promotion | null>(null);

  // Employee management state
  const [employeesList, setEmployeesList] = useState<Employee[]>([]);
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empPin, setEmpPin] = useState('1234');
  const [empRole, setEmpRole] = useState<'cajero' | 'admin'>('cajero');
  const [empActive, setEmpActive] = useState(true);
  const [empSubmitting, setEmpSubmitting] = useState(false);

  useEffect(() => {
    const unsubEmps = subscribeToEmployeesList((list) => {
      setEmployeesList(list);
    });
    return () => unsubEmps();
  }, []);

  // Local copy of configurations
  const [localSettings, setLocalSettings] = useState<SiteSettings>(settings || DEFAULT_SETTINGS);

  const effectiveRole = currentEmployee?.rol || (user?.role === 'employee' ? 'cajero' : 'admin');
  const isAdmin = effectiveRole === 'admin';
  const isCajero = !isAdmin;

  useEffect(() => {
    if (settings) {
      setLocalSettings(settings);
    }
  }, [settings]);

  useEffect(() => {
    if (currentEmployee) {
      if (currentEmployee.rol === 'admin') {
        setUser({ email: currentEmployee.email, uid: currentEmployee.uid, role: 'admin', nombre: currentEmployee.nombre });
      } else {
        setUser({ email: currentEmployee.email, uid: currentEmployee.uid, role: 'employee', nombre: currentEmployee.nombre });
        setActiveTab('pos');
      }
    } else {
      setUser(null);
    }
  }, [currentEmployee]);

  // Simple Admin Login Handler
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    
    try {
      const emp = loginAdminSimple(email, password, localSettings || settings || undefined);
      if (emp.rol !== 'admin') {
        logoutEmployee();
        setUser(null);
        setAuthError('Acceso restringido: El Panel de Administración requiere rol de Administrador.');
        return;
      }
      setUser({ email: emp.email, uid: emp.uid, role: 'admin', nombre: emp.nombre });
    } catch (err: any) {
      setAuthError(err.message || 'Usuario o contraseña de Administrador incorrectos.');
    }
  };

  const handleLogout = async () => {
    await logoutEmployee();
    if (onLogout) {
      onLogout();
    }
    setUser(null);
  };

  // Settings Save Handler
  const handleSaveSettings = async () => {
    if (isCajero) {
      showToast('Solo el administrador puede modificar la configuración del negocio.', 'error');
      return;
    }
    if (!localSettings) return;
    try {
      await updateSettings(localSettings);
      showToast('Configuración guardada exitosamente', 'success');
    } catch (err: any) {
      showToast('Error guardando configuración: ' + formatErrorMessage(err), 'error');
    }
  };

  // Handler to clean up all online orders
  const handleClearAllOrders = async () => {
    if (isCajero) {
      showToast('Solo el administrador puede borrar pedidos.', 'error');
      return;
    }
    handleConfirmAction(
      '¿Eliminar todos los pedidos?',
      '⚠️ ¿Estás seguro de que deseas eliminar permanentemente TODOS los pedidos online? Esta acción borrará todo el historial y no se puede deshacer.',
      async () => {
        try {
          await clearAllOrders();
          showToast('Todos los pedidos online han sido eliminados correctamente.', 'success');
        } catch (err: any) {
          showToast('Error al borrar los pedidos: ' + formatErrorMessage(err), 'error');
        }
      }
    );
  };

  // Products Handlers
  const handleEditProduct = (prod: Product) => {
    if (isCajero) {
      showToast('Solo el administrador puede editar productos o precios.', 'error');
      return;
    }
    setEditingProduct(JSON.parse(JSON.stringify(prod)));
  };

  const handleNewProduct = () => {
    if (isCajero) {
      showToast('Solo el administrador puede crear productos.', 'error');
      return;
    }
    setEditingProduct({
      id: 'prod-' + Date.now(),
      categoryId: categories[0]?.id || '',
      name: '',
      desc: '',
      price: 0,
      img: '',
      gallery: [],
      tags: ['disponible'],
      status: 'disponible',
      order: products.length + 1,
      variants: [],
      extras: []
    });
  };

  const handleDuplicateProduct = async (prod: Product) => {
    if (isCajero) {
      showToast('Solo el administrador puede duplicar productos.', 'error');
      return;
    }
    try {
      const duplicated: Product = {
        ...JSON.parse(JSON.stringify(prod)),
        id: 'prod-' + Date.now(),
        name: prod.name + ' (Copia)',
        order: products.length + 1
      };
      await saveProduct(duplicated);
      showToast('Producto duplicado exitosamente', 'success');
    } catch (err: any) {
      showToast('Error al duplicar: ' + formatErrorMessage(err), 'error');
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (isCajero) {
      showToast('Solo el administrador puede eliminar productos.', 'error');
      return;
    }
    handleConfirmAction(
      '¿Eliminar Producto?',
      '¿Estás seguro de que deseas eliminar permanentemente este producto?',
      async () => {
        try {
          await deleteProduct(id);
          showToast('Producto eliminado exitosamente', 'success');
        } catch (err: any) {
          showToast('Error al eliminar: ' + formatErrorMessage(err), 'error');
        }
      }
    );
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCajero) {
      showToast('Solo el administrador puede guardar cambios de productos.', 'error');
      return;
    }
    if (!editingProduct) return;
    if (!editingProduct.name.trim()) {
      showToast('El nombre del producto es obligatorio.', 'error');
      return;
    }
    if (isNaN(editingProduct.price) || editingProduct.price < 0) {
      showToast('El precio debe ser un número mayor o igual a $0.00.', 'error');
      return;
    }
    try {
      await saveProduct(editingProduct);
      setEditingProduct(null);
      showToast('Producto guardado exitosamente', 'success');
    } catch (err: any) {
      showToast('Error al guardar: ' + formatErrorMessage(err), 'error');
    }
  };

  // Categories Handlers
  const handleEditCategory = (cat: Category) => {
    if (isCajero) {
      showToast('Solo el administrador puede editar categorías.', 'error');
      return;
    }
    setEditingCategory(JSON.parse(JSON.stringify(cat)));
  };

  const handleNewCategory = () => {
    if (isCajero) {
      showToast('Solo el administrador puede crear categorías.', 'error');
      return;
    }
    setEditingCategory({
      id: 'cat-' + Date.now(),
      name: '',
      icon: '🍔',
      color: '#f59e0b',
      img: '',
      active: true,
      order: categories.length + 1
    });
  };

  const handleDeleteCategory = async (id: string) => {
    if (isCajero) {
      showToast('Solo el administrador puede eliminar categorías.', 'error');
      return;
    }
    handleConfirmAction(
      '¿Eliminar Categoría?',
      '¿Estás seguro de eliminar esta categoría? Los productos asociados podrían quedar huérfanos.',
      async () => {
        try {
          await deleteCategory(id);
          showToast('Categoría eliminada exitosamente', 'success');
        } catch (err: any) {
          showToast('Error al eliminar: ' + err.message, 'error');
        }
      }
    );
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCajero) {
      showToast('Solo el administrador puede guardar cambios de categorías.', 'error');
      return;
    }
    if (!editingCategory) return;
    if (!editingCategory.name.trim()) {
      showToast('El nombre de la categoría es obligatorio.', 'error');
      return;
    }
    try {
      await saveCategory(editingCategory);
      setEditingCategory(null);
      showToast('Categoría guardada exitosamente', 'success');
    } catch (err: any) {
      showToast('Error al guardar: ' + err.message, 'error');
    }
  };

  // Banners & Promotions Handlers
  const handleEditBanner = (ban: Banner) => {
    if (isCajero) {
      showToast('Solo el administrador puede editar banners.', 'error');
      return;
    }
    setEditingBanner(JSON.parse(JSON.stringify(ban)));
  };

  const handleNewBanner = () => {
    if (isCajero) {
      showToast('Solo el administrador puede crear banners.', 'error');
      return;
    }
    setEditingBanner({
      id: 'banner-' + Date.now(),
      img: '',
      title: '',
      subtitle: '',
      link: '',
      active: true,
      startDate: '',
      endDate: ''
    });
  };

  const handleDeleteBanner = async (id: string) => {
    if (isCajero) {
      showToast('Solo el administrador puede eliminar banners.', 'error');
      return;
    }
    handleConfirmAction(
      '¿Eliminar Banner?',
      '¿Estás seguro de que deseas eliminar este banner?',
      async () => {
        try {
          await deleteBanner(id);
          showToast('Banner eliminado exitosamente', 'success');
        } catch (err: any) {
          showToast('Error al eliminar: ' + err.message, 'error');
        }
      }
    );
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCajero) {
      showToast('Solo el administrador puede guardar banners.', 'error');
      return;
    }
    if (!editingBanner) return;
    try {
      await saveBanner(editingBanner);
      setEditingBanner(null);
      showToast('Banner guardado exitosamente', 'success');
    } catch (err: any) {
      showToast('Error al guardar: ' + err.message, 'error');
    }
  };

  const handleEditPromo = (promo: Promotion) => {
    if (isCajero) {
      showToast('Solo el administrador puede editar promociones.', 'error');
      return;
    }
    setEditingPromo(JSON.parse(JSON.stringify(promo)));
  };

  const handleNewPromo = () => {
    if (isCajero) {
      showToast('Solo el administrador puede crear promociones.', 'error');
      return;
    }
    setEditingPromo({
      id: 'promo-' + Date.now(),
      name: '',
      desc: '',
      discountType: 'percentage',
      discountValue: 0,
      active: true,
      startDate: '',
      endDate: ''
    });
  };

  const handleDeletePromo = async (id: string) => {
    if (isCajero) {
      showToast('Solo el administrador puede eliminar promociones.', 'error');
      return;
    }
    handleConfirmAction(
      '¿Eliminar Promoción?',
      '¿Estás seguro de que deseas eliminar esta promoción?',
      async () => {
        try {
          await deletePromotion(id);
          showToast('Promoción eliminada exitosamente', 'success');
        } catch (err: any) {
          showToast('Error al eliminar: ' + err.message, 'error');
        }
      }
    );
  };

  const handleSavePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCajero) {
      showToast('Solo el administrador puede guardar promociones.', 'error');
      return;
    }
    if (!editingPromo) return;
    try {
      await savePromotion(editingPromo);
      setEditingPromo(null);
      showToast('Promoción guardada exitosamente', 'success');
    } catch (err: any) {
      showToast('Error al guardar: ' + err.message, 'error');
    }
  };

  // Statistics calculation
  const totalSales = orders
    .filter(o => o.status === 'entregado')
    .reduce((sum, o) => sum + o.totalPrice, 0);

  const topSellingProducts = () => {
    const itemMap: Record<string, { name: string; count: number; sales: number }> = {};
    orders
      .filter(o => o.status === 'entregado')
      .forEach(o => {
        o.items.forEach(it => {
          if (!itemMap[it.name]) {
            itemMap[it.name] = { name: it.name, count: 0, sales: 0 };
          }
          itemMap[it.name].count += it.qty;
          itemMap[it.name].sales += it.totalPrice;
        });
      });
    return Object.values(itemMap).sort((a, b) => b.count - a.count).slice(0, 5);
  };

  const activeClientsCount = new Set(orders.map(o => o.phone)).size;

  return (
    <div className="fixed inset-0 z-[110] bg-brand-dark flex flex-col overflow-hidden">
      
      {/* 1. NOT LOGGED IN - SECURE LOGIN */}
      {!user ? (
        <div className="flex-grow flex items-center justify-center p-4 relative">
          <div 
            className="absolute inset-0 opacity-10 bg-cover bg-center"
            style={{ backgroundImage: "url('https://images.unsplash.com/photo-1550547660-d9450f859349?ixlib=rb-1.2.1&auto=format&fit=crop&w=1950&q=80')" }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-brand-dark via-brand-dark/95 to-brand-dark" />

          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="w-full max-w-md bg-brand-card p-8 rounded-[2rem] border border-white/10 shadow-2xl relative z-10"
          >
            <div className="text-center mb-8">
              <div className="w-16 h-16 bg-brand-primary/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-brand-primary/20">
                <Lock className="text-brand-primary" size={24} />
              </div>
              <h2 className="text-2xl sm:text-3xl font-display font-black text-white">
                SISTEMA <span className="text-brand-primary font-bold">CONTROL</span>
              </h2>
              <p className="text-xs text-gray-400 mt-2 leading-relaxed">
                Ingresa tus credenciales de Administrador o de Personal (TPV) para acceder al sistema.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1.5 uppercase">Usuario</label>
                <input 
                  type="text" 
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alitas"
                  className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-1.5 uppercase">Contraseña</label>
                <div className="relative">
                  <input 
                    type={showPassword ? "text" : "password"} 
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-brand-dark border border-white/10 rounded-xl pl-4 pr-12 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer p-1"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {authError && (
                <p className="text-xs text-red-500 bg-red-500/10 p-3 rounded-lg border border-red-500/20 leading-relaxed">
                  {authError}
                </p>
              )}

              <button 
                type="submit"
                className="w-full btn-premium py-4 text-white font-bold rounded-xl flex justify-center items-center gap-2 cursor-pointer text-sm"
              >
                Iniciar Sesión
              </button>
            </form>

            <button 
              onClick={onClose} 
              className="absolute top-4 right-4 text-gray-500 hover:text-white"
            >
              <X size={20} />
            </button>
          </motion.div>
        </div>
      ) : (
        /* 2. LOGGED IN - FULL DASHBOARD */
        <div className="flex-grow flex h-full overflow-hidden">
          
          {/* Sidebar Menu Panel */}
          {activeTab !== 'pos' && (
            <aside className="w-64 bg-brand-card border-r border-white/10 flex flex-col h-full flex-shrink-0 hidden md:flex">
              {renderSidebar(false)}
            </aside>
          )}

          {/* Mobile Sidebar Slide-out Drawer */}
          <AnimatePresence>
            {isMobileSidebarOpen && activeTab !== 'pos' && (
              <div className="fixed inset-0 z-[120] md:hidden flex">
                {/* Backdrop */}
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.5 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsMobileSidebarOpen(false)}
                  className="absolute inset-0 bg-black"
                />
                {/* Sidebar Drawer */}
                <motion.aside 
                  initial={{ x: '-100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '-100%' }}
                  transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                  className="absolute top-0 bottom-0 left-0 w-72 bg-brand-card border-r border-white/10 flex flex-col h-full z-10"
                >
                  {renderSidebar(true)}
                </motion.aside>
              </div>
            )}
          </AnimatePresence>

          {/* Main Dashboard Panel Body */}
          <main className="flex-grow flex flex-col h-full bg-brand-dark overflow-hidden relative">
            
            {/* Topbar navigation indicators */}
            {activeTab !== 'pos' && (
              <header className="p-4 sm:p-6 border-b border-white/10 bg-brand-card flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setIsMobileSidebarOpen(true)}
                    className="bg-white/5 hover:bg-white/10 p-2.5 rounded-xl text-gray-400 hover:text-white md:hidden cursor-pointer"
                    title="Menu de Navegación"
                  >
                    <Menu size={18} />
                  </button>
                  <h1 className="text-lg sm:text-2xl font-display font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <span className="text-brand-primary hidden sm:inline">●</span> SYSTEM CONTROL
                  </h1>
                </div>

                <div className="flex items-center gap-3">
                  <button 
                    onClick={onClose} 
                    className="bg-brand-primary text-brand-dark font-black px-4 py-2.5 rounded-xl text-xs sm:text-sm shadow-[0_4px_0_#b45309] active:translate-y-[2px] active:shadow-none hover:brightness-110 transition-all cursor-pointer"
                  >
                    Ver Sitio Cliente
                  </button>
                  <button 
                    onClick={handleLogout} 
                    className="bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white p-2.5 rounded-xl transition cursor-pointer md:hidden"
                    title="Cerrar Sesión"
                  >
                    <LogOut size={16} />
                  </button>
                </div>
              </header>
            )}

            {/* Content Display Panel (Tabs content) */}
            <div className={`flex-grow overflow-y-auto no-scrollbar bg-brand-dark relative ${activeTab === 'pos' ? 'p-0 sm:p-0' : 'p-4 sm:p-8'}`}>
              
              {/* TAB POS: PUNTO DE VENTA */}
              {activeTab === 'pos' && (
                <POSModule 
                  categories={categories}
                  products={products}
                  saveProduct={saveProduct}
                  deleteProduct={deleteProduct}
                  onBackToAdmin={() => setActiveTab('products')}
                  settings={settings}
                  userRole={user?.role}
                  currentEmployee={currentEmployee}
                  onLogout={handleLogout}
                />
              )}

              {/* TAB 1: ORDERS (PEDIDOS) */}
              {activeTab === 'orders' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <h2 className="text-xl font-bold text-white">Todos los Pedidos</h2>
                      {orders.length > 0 && (
                        <button
                          onClick={handleClearAllOrders}
                          className="bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white px-3 py-1.5 rounded-lg text-[10px] uppercase font-bold tracking-wider transition flex items-center gap-1 cursor-pointer border border-red-500/20"
                        >
                          <Trash2 size={12} /> Borrar Todo
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2 flex-wrap">
                      {['todos', 'nuevo', 'recibido', 'preparando', 'en_camino', 'entregado', 'cancelado'].map(st => (
                        <button
                          key={st}
                          onClick={() => setOrderFilter(st)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition cursor-pointer ${orderFilter === st ? 'bg-brand-primary text-brand-dark' : 'bg-brand-card text-gray-400 hover:text-white border border-white/5'}`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-4">
                    {orders
                      .filter(o => orderFilter === 'todos' ? true : o.status === orderFilter)
                      .map(order => (
                        <div key={order.id} className="bg-brand-card border border-white/5 rounded-2xl p-5 hover:border-brand-primary/20 transition">
                          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mb-4 pb-4 border-b border-white/5">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-white font-black text-lg">#{order.id.slice(-6).toUpperCase()}</span>
                                <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-md ${
                                  order.status === 'nuevo' ? 'bg-red-500/10 text-red-500 animate-pulse' :
                                  order.status === 'entregado' ? 'bg-green-500/10 text-green-500' :
                                  'bg-brand-primary/10 text-brand-primary'
                                }`}>
                                  {order.status}
                                </span>
                              </div>
                              <p className="text-xs text-gray-400 mt-1">Fecha: {order.date} • {order.time}</p>
                            </div>

                            <div className="flex gap-2">
                              {order.status !== 'entregado' && order.status !== 'cancelado' && (
                                <>
                                  <button 
                                    onClick={() => updateOrderStatus(order.id, 'recibido')}
                                    className="bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-brand-dark px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer"
                                  >
                                    Recibir
                                  </button>
                                  <button 
                                    onClick={() => updateOrderStatus(order.id, 'en_camino')}
                                    className="bg-blue-500/10 hover:bg-blue-500 text-blue-400 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer"
                                  >
                                    En camino
                                  </button>
                                  <button 
                                    onClick={() => updateOrderStatus(order.id, 'entregado')}
                                    className="bg-green-500/10 hover:bg-green-500 text-green-400 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer"
                                  >
                                    Entregar
                                  </button>
                                </>
                              )}
                              <button 
                                onClick={() => updateOrderStatus(order.id, 'cancelado')}
                                className="bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="space-y-1">
                              <h4 className="text-xs font-bold text-gray-500 uppercase">Cliente</h4>
                              <p className="text-sm text-white font-semibold">{order.customerName}</p>
                              <p className="text-xs text-brand-primary font-medium">{order.phone}</p>
                            </div>

                            <div className="space-y-1 md:col-span-2">
                              <h4 className="text-xs font-bold text-gray-500 uppercase">Resumen del pedido</h4>
                              <div className="space-y-1 pt-1">
                                {order.items.map((it, idx) => (
                                  <p key={idx} className="text-xs text-gray-300">
                                    <span className="text-brand-primary font-bold">x{it.qty}</span> {it.name} 
                                    {it.variant && <span className="text-brand-primary"> ({it.variant})</span>}
                                    {it.extras && it.extras.length > 0 && <span className="text-gray-500"> + {it.extras.join(', ')}</span>}
                                  </p>
                                ))}
                              </div>
                            </div>
                          </div>

                          <div className="mt-4 pt-4 border-t border-white/5 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                            <div className="text-xs text-gray-400">
                              Modalidad: <span className="text-white font-semibold">{order.deliveryType.toUpperCase()}</span> 
                              {order.address && <span className="text-gray-500"> ({order.address})</span>}
                            </div>
                            <div className="text-sm text-white font-bold">
                              Total: <span className="text-brand-primary font-black text-lg">${order.totalPrice}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* TAB 2: PRODUCTS (PRODUCTOS) */}
              {activeTab === 'products' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h2 className="text-xl font-bold text-white">Administrar Productos</h2>
                    <div className="flex gap-3 w-full sm:w-auto">
                      <input 
                        type="text"
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        placeholder="Buscar producto..."
                        className="bg-brand-card border border-white/10 rounded-xl px-4 py-2 text-xs text-white focus:outline-none flex-grow"
                      />
                      <button 
                        onClick={handleNewProduct}
                        className="btn-premium px-4 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus size={14} /> Nuevo
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {products
                      .filter(p => p.name.toLowerCase().includes(productSearch.toLowerCase()))
                      .map(prod => (
                        <div key={prod.id} className="bg-brand-card border border-white/10 rounded-[1.5rem] overflow-hidden flex flex-col hover:border-brand-primary/20 transition relative group">
                          <div className="h-40 overflow-hidden relative">
                            <img src={prod.img || 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80'} className="w-full h-full object-cover" />
                            <div className="absolute top-3 left-3 bg-black/60 px-2 py-1 rounded text-[9px] text-white">
                              {categories.find(c => c.id === prod.categoryId)?.name || 'Sin Categoría'}
                            </div>
                          </div>

                          <div className="p-5 flex-grow flex flex-col justify-between">
                            <div>
                              <h3 className="text-lg font-bold text-white">{prod.name}</h3>
                              <p className="text-xs text-gray-400 mt-1 line-clamp-2">{prod.desc}</p>
                              <div className="flex items-center gap-2 mt-3">
                                <span className="text-sm font-bold text-brand-primary">${prod.price}</span>
                                {prod.status === 'oculto' && <span className="text-[9px] bg-red-500/10 text-red-500 px-2 py-0.5 rounded">Oculto</span>}
                                {prod.status === 'agotado' && <span className="text-[9px] bg-yellow-500/10 text-yellow-500 px-2 py-0.5 rounded">Agotado</span>}
                              </div>
                            </div>

                            <div className="flex justify-between items-center mt-5 pt-3 border-t border-white/5">
                              <div className="flex gap-1.5">
                                <button 
                                  onClick={() => handleEditProduct(prod)}
                                  className="p-2 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-lg text-gray-400 transition cursor-pointer"
                                  title="Editar"
                                >
                                  <Edit2 size={12} />
                                </button>
                                <button 
                                  onClick={() => handleDuplicateProduct(prod)}
                                  className="p-2 bg-white/5 hover:bg-blue-500 hover:text-white rounded-lg text-gray-400 transition cursor-pointer"
                                  title="Duplicar"
                                >
                                  <Copy size={12} />
                                </button>
                                <button 
                                  onClick={async () => {
                                    const nextStatus = prod.status === 'oculto' ? 'disponible' : 'oculto';
                                    await saveProduct({ ...prod, status: nextStatus });
                                  }}
                                  className="p-2 bg-white/5 hover:bg-orange-500 hover:text-white rounded-lg text-gray-400 transition cursor-pointer"
                                  title={prod.status === 'oculto' ? 'Mostrar' : 'Ocultar'}
                                >
                                  {prod.status === 'oculto' ? <Eye size={12} /> : <EyeOff size={12} />}
                                </button>
                              </div>

                              <button 
                                onClick={() => handleDeleteProduct(prod.id)}
                                className="p-2 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white rounded-lg transition cursor-pointer"
                                title="Eliminar"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* TAB 3: CATEGORIES (CATEGORIAS) */}
              {activeTab === 'categories' && (
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold text-white">Administrar Categorías</h2>
                    <button 
                      onClick={handleNewCategory}
                      className="btn-premium px-4 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} /> Nueva
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {categories.map(cat => (
                      <div key={cat.id} className="bg-brand-card border border-white/10 rounded-[1.5rem] p-5 hover:border-brand-primary/20 transition flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="text-3xl">{cat.icon}</span>
                          <div>
                            <h3 className="font-bold text-white text-base">{cat.name}</h3>
                            <span className="text-[10px] text-brand-primary uppercase">Orden: {cat.order}</span>
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <button 
                            onClick={() => handleEditCategory(cat)}
                            className="p-2 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-lg text-gray-400 transition cursor-pointer"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button 
                            onClick={() => handleDeleteCategory(cat.id)}
                            className="p-2 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white rounded-lg transition cursor-pointer"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 4: BANNERS */}
              {activeTab === 'banners' && (
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <h2 className="text-xl font-bold text-white">Administrar Banners Promocionales</h2>
                    <button 
                      onClick={handleNewBanner}
                      className="btn-premium px-4 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={14} /> Nuevo Banner
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {banners.map(ban => (
                      <div key={ban.id} className="bg-brand-card border border-white/10 rounded-[1.5rem] overflow-hidden hover:border-brand-primary/20 transition">
                        <div className="h-40 overflow-hidden relative">
                          <img src={ban.img} className="w-full h-full object-cover" />
                        </div>
                        <div className="p-5 flex justify-between items-center">
                          <div>
                            <h3 className="text-white font-bold">{ban.title || 'Banner promocional'}</h3>
                            <p className="text-xs text-gray-400 mt-1">{ban.subtitle}</p>
                          </div>
                          <div className="flex gap-2">
                            <button onClick={() => handleEditBanner(ban)} className="p-2 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-lg text-gray-400 transition cursor-pointer">
                              <Edit2 size={12} />
                            </button>
                            <button onClick={() => handleDeleteBanner(ban.id)} className="p-2 bg-red-500/10 hover:bg-red-500 text-red-500 hover:text-white rounded-lg transition cursor-pointer">
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 6: COLORS & LOGOS (COLORES DEL SITIO) */}
              {activeTab === 'colors' && (
                <div className="bg-brand-card border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-8">
                  <div>
                    <h2 className="text-xl font-bold text-white mb-2">Diseño, Imagen de Fondo y Colores</h2>
                    <p className="text-xs text-gray-400">Personaliza los colores, sube tu logotipo y cambia la imagen de fondo del menú digital en tiempo real.</p>
                  </div>

                  {/* Colores principales */}
                  <div>
                    <h3 className="text-white font-bold mb-4 flex items-center gap-2">
                      <span>🎨</span> Paleta de Colores
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                      <div>
                        <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Color Principal</label>
                        <div className="flex gap-3">
                          <input 
                            type="color" 
                            value={localSettings.colors.primary}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, primary: e.target.value }
                            })}
                            className="h-10 w-12 bg-transparent border border-white/10 cursor-pointer rounded-lg"
                          />
                          <input 
                            type="text" 
                            value={localSettings.colors.primary}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, primary: e.target.value }
                            })}
                            className="bg-brand-dark border border-white/10 rounded-xl px-3 text-sm text-white focus:outline-none flex-grow"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Color Hover</label>
                        <div className="flex gap-3">
                          <input 
                            type="color" 
                            value={localSettings.colors.primaryHover}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, primaryHover: e.target.value }
                            })}
                            className="h-10 w-12 bg-transparent border border-white/10 cursor-pointer rounded-lg"
                          />
                          <input 
                            type="text" 
                            value={localSettings.colors.primaryHover}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, primaryHover: e.target.value }
                            })}
                            className="bg-brand-dark border border-white/10 rounded-xl px-3 text-sm text-white focus:outline-none flex-grow"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Fondo Oscuro General</label>
                        <div className="flex gap-3">
                          <input 
                            type="color" 
                            value={localSettings.colors.bgDark}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, bgDark: e.target.value }
                            })}
                            className="h-10 w-12 bg-transparent border border-white/10 cursor-pointer rounded-lg"
                          />
                          <input 
                            type="text" 
                            value={localSettings.colors.bgDark}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, bgDark: e.target.value }
                            })}
                            className="bg-brand-dark border border-white/10 rounded-xl px-3 text-sm text-white focus:outline-none flex-grow"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Fondo de Tarjetas</label>
                        <div className="flex gap-3">
                          <input 
                            type="color" 
                            value={localSettings.colors.bgCard}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, bgCard: e.target.value }
                            })}
                            className="h-10 w-12 bg-transparent border border-white/10 cursor-pointer rounded-lg"
                          />
                          <input 
                            type="text" 
                            value={localSettings.colors.bgCard}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, bgCard: e.target.value }
                            })}
                            className="bg-brand-dark border border-white/10 rounded-xl px-3 text-sm text-white focus:outline-none flex-grow"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Imagen de Fondo Personalizada */}
                  <div className="border-t border-white/5 pt-8">
                    <h3 className="text-white font-bold mb-2 flex items-center gap-2">
                      <span>🖼️</span> Imagen de Fondo Personalizada del Menú
                    </h3>
                    <p className="text-xs text-gray-400 mb-4">
                      Sube una imagen de fondo o pega una URL para personalizar la pantalla de tu tienda. Si la quitas, se mostrará el color de fondo oscuro predeterminado.
                    </p>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6 bg-brand-dark/50 p-4 rounded-2xl border border-white/5">
                      <div className="relative w-36 h-24 bg-black/40 rounded-xl overflow-hidden border border-white/10 flex items-center justify-center flex-shrink-0">
                        {localSettings.colors.bgImage ? (
                          <img 
                            src={localSettings.colors.bgImage} 
                            alt="Vista previa fondo" 
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="text-center p-2 text-gray-500">
                            <ImageIcon size={24} className="mx-auto mb-1 opacity-50" />
                            <span className="text-[10px]">Sin imagen de fondo</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-3 flex-grow w-full">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input 
                            type="text"
                            value={localSettings.colors.bgImage || ''}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, bgImage: e.target.value }
                            })}
                            placeholder="Pegar URL de la imagen de fondo..."
                            className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none"
                          />
                          <label className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-xl text-xs font-bold transition border border-white/10 cursor-pointer whitespace-nowrap">
                            <Upload size={14} /> Subir Imagen
                            <input 
                              type="file" 
                              accept="image/*" 
                              className="hidden" 
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  try {
                                    const base64 = await compressImage(file, 1600, 1200, 0.7);
                                    setLocalSettings({
                                      ...localSettings,
                                      colors: { ...localSettings.colors, bgImage: base64 }
                                    });
                                    showToast('Imagen de fondo cargada', 'success');
                                  } catch (err) {
                                    const reader = new FileReader();
                                    reader.onload = () => {
                                      setLocalSettings({
                                        ...localSettings,
                                        colors: { ...localSettings.colors, bgImage: reader.result as string }
                                      });
                                    };
                                    reader.readAsDataURL(file);
                                  }
                                }
                              }}
                            />
                          </label>
                        </div>
                        {localSettings.colors.bgImage && (
                          <button
                            type="button"
                            onClick={() => setLocalSettings({
                              ...localSettings,
                              colors: { ...localSettings.colors, bgImage: '' }
                            })}
                            className="text-xs text-red-400 hover:text-red-300 font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 size={12} /> Quitar Imagen de Fondo
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Logotipos del Menú */}
                  <div className="border-t border-white/5 pt-8">
                    <h3 className="text-white font-bold mb-2 flex items-center gap-2">
                      <span>👑</span> Logotipos de la Marca / Negocio
                    </h3>
                    <p className="text-xs text-gray-400 mb-6">
                      Sube o cambia el logotipo de tu marca. Se utilizará en el encabezado, pantalla de bienvenida, tickets de impresión y pie de página.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Logo Principal */}
                      <div className="bg-brand-dark/50 p-4 rounded-2xl border border-white/5 space-y-3">
                        <label className="block text-xs font-bold text-brand-primary uppercase">Logotipo Principal (Menú y General)</label>
                        <div className="flex items-center gap-4">
                          <img 
                            src={localSettings.logos.logoUrl || localSettings.logos.logoHeader} 
                            alt="Logo principal" 
                            className="w-16 h-16 object-cover rounded-xl border border-white/10 bg-black/40"
                            referrerPolicy="no-referrer"
                          />
                          <div className="space-y-2 flex-grow">
                            <input 
                              type="text"
                              value={localSettings.logos.logoUrl}
                              onChange={(e) => setLocalSettings({
                                ...localSettings,
                                logos: { 
                                  ...localSettings.logos, 
                                  logoUrl: e.target.value,
                                  logoHeader: localSettings.logos.logoHeader || e.target.value,
                                  logoSplash: localSettings.logos.logoSplash || e.target.value,
                                  logoFooter: localSettings.logos.logoFooter || e.target.value
                                }
                              })}
                              placeholder="Pegar URL del logo..."
                              className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-lg text-[11px] font-bold transition border border-white/10 cursor-pointer">
                              <Upload size={12} /> Subir Archivo
                              <input 
                                type="file" 
                                accept="image/*" 
                                className="hidden" 
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    try {
                                      const base64 = await compressImage(file, 600, 600, 0.85);
                                      setLocalSettings({
                                        ...localSettings,
                                        logos: { 
                                          ...localSettings.logos, 
                                          logoUrl: base64,
                                          logoHeader: base64,
                                          logoSplash: base64,
                                          logoFooter: base64
                                        }
                                      });
                                      showToast('Logotipo principal cargado', 'success');
                                    } catch (err) {
                                      const reader = new FileReader();
                                      reader.onload = () => {
                                        const res = reader.result as string;
                                        setLocalSettings({
                                          ...localSettings,
                                          logos: { 
                                            ...localSettings.logos, 
                                            logoUrl: res,
                                            logoHeader: res,
                                            logoSplash: res,
                                            logoFooter: res
                                          }
                                        });
                                      };
                                      reader.readAsDataURL(file);
                                    }
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Logo Encabezado */}
                      <div className="bg-brand-dark/50 p-4 rounded-2xl border border-white/5 space-y-3">
                        <label className="block text-xs font-bold text-gray-300 uppercase">Logo del Encabezado (Barra Superior)</label>
                        <div className="flex items-center gap-4">
                          <img 
                            src={localSettings.logos.logoHeader || localSettings.logos.logoUrl} 
                            alt="Logo encabezado" 
                            className="w-16 h-16 object-cover rounded-xl border border-white/10 bg-black/40"
                            referrerPolicy="no-referrer"
                          />
                          <div className="space-y-2 flex-grow">
                            <input 
                              type="text"
                              value={localSettings.logos.logoHeader || ''}
                              onChange={(e) => setLocalSettings({
                                ...localSettings,
                                logos: { ...localSettings.logos, logoHeader: e.target.value }
                              })}
                              placeholder="Pegar URL del logo de encabezado..."
                              className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-lg text-[11px] font-bold transition border border-white/10 cursor-pointer">
                              <Upload size={12} /> Subir Archivo
                              <input 
                                type="file" 
                                accept="image/*" 
                                className="hidden" 
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    try {
                                      const base64 = await compressImage(file, 600, 600, 0.85);
                                      setLocalSettings({
                                        ...localSettings,
                                        logos: { ...localSettings.logos, logoHeader: base64 }
                                      });
                                    } catch (err) {
                                      const reader = new FileReader();
                                      reader.onload = () => {
                                        setLocalSettings({
                                          ...localSettings,
                                          logos: { ...localSettings.logos, logoHeader: reader.result as string }
                                        });
                                      };
                                      reader.readAsDataURL(file);
                                    }
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Logo Pantalla de Bienvenida (Splash) */}
                      <div className="bg-brand-dark/50 p-4 rounded-2xl border border-white/5 space-y-3">
                        <label className="block text-xs font-bold text-gray-300 uppercase">Logo Pantalla de Bienvenida (Splash)</label>
                        <div className="flex items-center gap-4">
                          <img 
                            src={localSettings.logos.logoSplash || localSettings.logos.logoUrl} 
                            alt="Logo splash" 
                            className="w-16 h-16 object-cover rounded-xl border border-white/10 bg-black/40"
                            referrerPolicy="no-referrer"
                          />
                          <div className="space-y-2 flex-grow">
                            <input 
                              type="text"
                              value={localSettings.logos.logoSplash || ''}
                              onChange={(e) => setLocalSettings({
                                ...localSettings,
                                logos: { ...localSettings.logos, logoSplash: e.target.value }
                              })}
                              placeholder="Pegar URL del logo splash..."
                              className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-lg text-[11px] font-bold transition border border-white/10 cursor-pointer">
                              <Upload size={12} /> Subir Archivo
                              <input 
                                type="file" 
                                accept="image/*" 
                                className="hidden" 
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    try {
                                      const base64 = await compressImage(file, 600, 600, 0.85);
                                      setLocalSettings({
                                        ...localSettings,
                                        logos: { ...localSettings.logos, logoSplash: base64 }
                                      });
                                    } catch (err) {
                                      const reader = new FileReader();
                                      reader.onload = () => {
                                        setLocalSettings({
                                          ...localSettings,
                                          logos: { ...localSettings.logos, logoSplash: reader.result as string }
                                        });
                                      };
                                      reader.readAsDataURL(file);
                                    }
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      </div>

                      {/* Favicon del Navegador */}
                      <div className="bg-brand-dark/50 p-4 rounded-2xl border border-white/5 space-y-3">
                        <label className="block text-xs font-bold text-gray-300 uppercase">Favicon / Ícono de la Pestaña del Navegador</label>
                        <div className="flex items-center gap-4">
                          <img 
                            src={localSettings.logos.favicon || localSettings.logos.logoUrl} 
                            alt="Favicon" 
                            className="w-16 h-16 object-cover rounded-xl border border-white/10 bg-black/40"
                            referrerPolicy="no-referrer"
                          />
                          <div className="space-y-2 flex-grow">
                            <input 
                              type="text"
                              value={localSettings.logos.favicon || ''}
                              onChange={(e) => setLocalSettings({
                                ...localSettings,
                                logos: { ...localSettings.logos, favicon: e.target.value }
                              })}
                              placeholder="Pegar URL del favicon..."
                              className="w-full bg-brand-dark border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                            />
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-lg text-[11px] font-bold transition border border-white/10 cursor-pointer">
                              <Upload size={12} /> Subir Archivo
                              <input 
                                type="file" 
                                accept="image/*" 
                                className="hidden" 
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (file) {
                                    try {
                                      const base64 = await compressImage(file, 256, 256, 0.9);
                                      setLocalSettings({
                                        ...localSettings,
                                        logos: { ...localSettings.logos, favicon: base64 }
                                      });
                                    } catch (err) {
                                      const reader = new FileReader();
                                      reader.onload = () => {
                                        setLocalSettings({
                                          ...localSettings,
                                          logos: { ...localSettings.logos, favicon: reader.result as string }
                                        });
                                      };
                                      reader.readAsDataURL(file);
                                    }
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Employee Credentials Section */}
                  <div className="border-t border-white/5 pt-8">
                    <div className="flex items-center gap-2 mb-4">
                      <span className="text-lg">👥</span>
                      <h3 className="text-white font-bold">Credenciales del Personal / Empleados (TPV Móvil)</h3>
                    </div>
                    <p className="text-xs text-gray-400 mb-6">
                      Configura el usuario y contraseña que utilizará tu personal para ingresar directamente al Punto de Venta (TPV) desde sus teléfonos celulares u otros dispositivos. Por seguridad, no tendrán acceso al panel de administración.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Usuario del Empleado</label>
                        <input 
                          type="text"
                          value={localSettings.employeeUsername || ''}
                          onChange={(e) => setLocalSettings({
                            ...localSettings,
                            employeeUsername: e.target.value
                          })}
                          placeholder="Ej: empleado"
                          className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Contraseña del Empleado</label>
                        <div className="relative">
                          <input 
                            type={showEmployeePassInAdmin ? "text" : "password"}
                            value={localSettings.employeePassword || ''}
                            onChange={(e) => setLocalSettings({
                              ...localSettings,
                              employeePassword: e.target.value
                            })}
                            placeholder="Ej: empleado123"
                            className="w-full bg-brand-dark border border-white/10 rounded-xl pl-4 pr-12 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                          />
                          <button
                            type="button"
                            onClick={() => setShowEmployeePassInAdmin(!showEmployeePassInAdmin)}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors cursor-pointer p-1"
                            title={showEmployeePassInAdmin ? "Ocultar Contraseña" : "Ver Contraseña"}
                          >
                            {showEmployeePassInAdmin ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex justify-end">
                      <button 
                        type="button"
                        onClick={handleSaveSettings}
                        className="bg-brand-primary/10 border border-brand-primary/30 hover:bg-brand-primary hover:text-brand-dark px-5 py-2.5 rounded-xl text-brand-primary text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                        title="Guardar Credenciales del Personal"
                      >
                        <Save size={14} /> Guardar Credenciales de Personal
                      </button>
                    </div>
                  </div>

                  {/* Table Management Section */}
                  <div className="border-t border-white/5 pt-8">
                    <div className="flex items-center gap-2 mb-4">
                      <span className="text-lg">🪑</span>
                      <h3 className="text-white font-bold">Mesas del Punto de Venta (TPV)</h3>
                    </div>
                    <p className="text-xs text-gray-400 mb-4">
                      Administra las mesas disponibles para el consumo en el local. Se sincronizarán automáticamente con el Punto de Venta.
                    </p>

                    <div className="space-y-4">
                      {/* Active Tables List */}
                      <div className="flex flex-wrap gap-2">
                        {(localSettings.tables || ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6']).map((mesaName, idx) => (
                          <div 
                            key={idx}
                            className="bg-brand-dark/40 border border-white/10 px-3 py-2 rounded-xl flex items-center gap-2 text-xs font-bold text-gray-300"
                          >
                            <span>{mesaName}</span>
                            <button
                              type="button"
                              onClick={() => {
                                const activeTables = localSettings.tables || ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6'];
                                const updatedTables = activeTables.filter((_, i) => i !== idx);
                                setLocalSettings({
                                  ...localSettings,
                                  tables: updatedTables
                                });
                              }}
                              className="text-red-400 hover:text-red-500 transition-colors p-0.5 cursor-pointer flex items-center justify-center"
                              title="Eliminar Mesa"
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Add Table Controls */}
                      <div className="flex gap-2 max-w-sm">
                        <input 
                          type="text"
                          id="new-table-input"
                          placeholder="Nombre de la nueva mesa (Ej: Mesa 7)..."
                          className="flex-grow bg-brand-dark border border-white/10 rounded-xl px-4 py-2 text-xs text-white focus:outline-none"
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              const input = e.currentTarget;
                              const val = input.value.trim();
                              if (!val) return;
                              const activeTables = localSettings.tables || ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6'];
                              if (activeTables.includes(val)) {
                                showToast('Esta mesa ya existe.', 'error');
                                return;
                              }
                              setLocalSettings({
                                ...localSettings,
                                tables: [...activeTables, val]
                              });
                              input.value = '';
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const input = document.getElementById('new-table-input') as HTMLInputElement | null;
                            const val = input?.value.trim();
                            if (!val) return;
                            const activeTables = localSettings.tables || ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6'];
                            if (activeTables.includes(val)) {
                              showToast('Esta mesa ya existe.', 'error');
                              return;
                            }
                            setLocalSettings({
                              ...localSettings,
                              tables: [...activeTables, val]
                            });
                            if (input) input.value = '';
                          }}
                          className="bg-brand-primary text-brand-dark font-black px-4 py-2 rounded-xl text-xs uppercase tracking-wider transition hover:brightness-110 cursor-pointer whitespace-nowrap"
                        >
                          ➕ Agregar Mesa
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 flex justify-end">
                      <button 
                        type="button"
                        onClick={handleSaveSettings}
                        className="bg-brand-primary/10 border border-brand-primary/30 hover:bg-brand-primary hover:text-brand-dark px-5 py-2.5 rounded-xl text-brand-primary text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                        title="Guardar Configuración de Mesas"
                      >
                        <Save size={14} /> Guardar Mesas de Consumo
                      </button>
                    </div>
                  </div>

                  <div className="pt-4 flex justify-end">
                    <button 
                      onClick={handleSaveSettings}
                      className="btn-premium px-6 py-3 rounded-xl text-white font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Save size={16} /> Guardar Cambios
                    </button>
                  </div>
                </div>
              )}

              {/* TAB: COMPARTIR ENLACES Y CONTROL DE VISIBILIDAD DE ACCESO */}
              {activeTab === 'links' && (
                <div className="space-y-6">
                  {/* Header Card */}
                  <div className="bg-brand-card border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-brand-primary/20 border border-brand-primary/30 flex items-center justify-center text-brand-primary">
                        <Share2 size={24} />
                      </div>
                      <div>
                        <h2 className="text-xl font-bold text-white">Compartir Enlaces y Control de Acceso</h2>
                        <p className="text-xs text-gray-400">
                          Obtén los links directos para tus clientes y empleados, o configura el nivel de visibilidad del sistema.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Card 1: Direct System Links with 1-click copy */}
                  <div className="bg-brand-card border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-6">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <LinkIcon size={18} className="text-brand-primary" /> Enlaces Directos del Sistema
                    </h3>

                    <div className="space-y-4">
                      {/* Menu Link for Customers */}
                      <div className="bg-brand-dark/60 border border-white/10 p-4 sm:p-5 rounded-2xl space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <span className="text-lg">🛒</span>
                            <span className="text-xs font-black text-white uppercase tracking-wider">Acceso al Menú Digital (Clientes)</span>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded-full">
                            PÚBLICO
                          </span>
                        </div>
                        <p className="text-xs text-gray-400">
                          Comparte este enlace a tus clientes por WhatsApp o redes para que vean tu menú digital y realicen sus pedidos.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input 
                            type="text" 
                            readOnly
                            value={`${window.location.origin}${window.location.pathname}#menu`}
                            className="flex-grow bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-amber-400 font-mono focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCopyLink(`${window.location.origin}${window.location.pathname}#menu`, 'menu')}
                            className="px-4 py-2.5 bg-brand-primary text-brand-dark font-bold text-xs rounded-xl flex items-center justify-center gap-2 hover:brightness-110 active:scale-95 transition cursor-pointer"
                          >
                            {copiedLinkKey === 'menu' ? (
                              <> <Check size={14} /> ¡Copiado! </>
                            ) : (
                              <> <Copy size={14} /> Copiar Link Menú </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* POS Comandero Link for Employees */}
                      <div className="bg-brand-dark/60 border border-white/10 p-4 sm:p-5 rounded-2xl space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <span className="text-lg">💳</span>
                            <span className="text-xs font-black text-white uppercase tracking-wider">Acceso Comandero POS (Empleados / Cajeros)</span>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full">
                            PERSONAL
                          </span>
                        </div>
                        <p className="text-xs text-gray-400">
                          Mándale este link a tus meseros o cajeros para ingresar directamente al Comandero POS en celular o tablet sin pasar por el menú.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input 
                            type="text" 
                            readOnly
                            value={`${window.location.origin}${window.location.pathname}#pos`}
                            className="flex-grow bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-amber-400 font-mono focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCopyLink(`${window.location.origin}${window.location.pathname}#pos`, 'pos')}
                            className="px-4 py-2.5 bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500 hover:text-brand-dark font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
                          >
                            {copiedLinkKey === 'pos' ? (
                              <> <Check size={14} /> ¡Copiado! </>
                            ) : (
                              <> <Copy size={14} /> Copiar Link POS </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Admin Link */}
                      <div className="bg-brand-dark/60 border border-white/10 p-4 sm:p-5 rounded-2xl space-y-2">
                        <div className="flex justify-between items-center">
                          <div className="flex items-center gap-2">
                            <span className="text-lg">👑</span>
                            <span className="text-xs font-black text-white uppercase tracking-wider">Acceso Panel de Administración</span>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-red-400 bg-red-500/10 border border-red-500/20 px-2.5 py-1 rounded-full">
                            SOLO ADMIN
                          </span>
                        </div>
                        <p className="text-xs text-gray-400">
                          Tu enlace directo para gestionar catálogo, ventas, caja y configuración general.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2 pt-1">
                          <input 
                            type="text" 
                            readOnly
                            value={`${window.location.origin}${window.location.pathname}#admin`}
                            className="flex-grow bg-black/40 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-amber-400 font-mono focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleCopyLink(`${window.location.origin}${window.location.pathname}#admin`, 'admin')}
                            className="px-4 py-2.5 bg-white/10 border border-white/20 text-white hover:bg-white/20 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
                          >
                            {copiedLinkKey === 'admin' ? (
                              <> <Check size={14} /> ¡Copiado! </>
                            ) : (
                              <> <Copy size={14} /> Copiar Link Admin </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Link Personalizado */}
                  <div className="bg-brand-card border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-4">
                    <h3 className="text-base font-bold text-white flex items-center gap-2">
                      <ExternalLink size={18} className="text-brand-primary" /> Link Personalizado / Dominio Propio
                    </h3>
                    <p className="text-xs text-gray-400 leading-relaxed">
                      Si utilizas un dominio propio, acortador de URL o código QR personalizado, guárdalo aquí para tenerlo a la mano.
                    </p>

                    <div className="space-y-3">
                      <label className="block text-xs font-bold text-gray-300 uppercase">Tu Link o Dominio Personalizado</label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input 
                          type="text"
                          value={localSettings.customMenuUrl || ''}
                          onChange={(e) => setLocalSettings({
                            ...localSettings,
                            customMenuUrl: e.target.value
                          })}
                          placeholder="Ej: https://elreydelossnacks.com/menu"
                          className="flex-grow bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-brand-primary"
                        />
                        {localSettings.customMenuUrl && (
                          <button
                            type="button"
                            onClick={() => handleCopyLink(localSettings.customMenuUrl!, 'custom')}
                            className="px-4 py-3 bg-white/10 border border-white/20 text-white hover:bg-white/20 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
                          >
                            {copiedLinkKey === 'custom' ? <Check size={14} /> : <Copy size={14} />}
                            Copiar
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button 
                        type="button"
                        onClick={handleSaveSettings}
                        className="bg-brand-primary/10 border border-brand-primary/30 hover:bg-brand-primary hover:text-brand-dark px-5 py-2.5 rounded-xl text-brand-primary text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Save size={14} /> Guardar Link Personalizado
                      </button>
                    </div>
                  </div>

                  {/* Card 3: Visibility Setting (Hide Admin/System access button on menu for customers) */}
                  <div className="bg-brand-card border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h3 className="text-base font-bold text-white flex items-center gap-2">
                          <Lock size={18} className="text-brand-primary" /> Ocultar Botones del Sistema en el Menú de Clientes
                        </h3>
                        <p className="text-xs text-gray-400 max-w-2xl leading-relaxed">
                          Al activar esta opción, los clientes que abran el menú digital <strong>NO verán el botón "Acceso Sistema"</strong> ni los links al Panel Administrador. Tus empleados únicamente podrán ingresar usando el link directo del Comandero POS (<code>#pos</code>).
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !localSettings.hideAdminButtonOnMenu;
                          setLocalSettings({
                            ...localSettings,
                            hideAdminButtonOnMenu: nextVal
                          });
                        }}
                        className={`relative inline-flex h-7 w-14 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${localSettings.hideAdminButtonOnMenu ? 'bg-brand-primary' : 'bg-gray-700'}`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${localSettings.hideAdminButtonOnMenu ? 'translate-x-7' : 'translate-x-0'}`}
                        />
                      </button>
                    </div>

                    {/* Status info alert */}
                    <div className={`p-4 rounded-xl border text-xs leading-relaxed flex items-center gap-3 ${localSettings.hideAdminButtonOnMenu ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-amber-500/10 border-amber-500/20 text-amber-300'}`}>
                      <span className="text-xl">{localSettings.hideAdminButtonOnMenu ? '🔒' : '👁️'}</span>
                      <div>
                        {localSettings.hideAdminButtonOnMenu ? (
                          <p>
                            <strong>Modo Privado Activado:</strong> Los botones de Acceso Sistema están ocultos en el menú público. Tus empleados e ingresarás únicamente usando el enlace directo (<code>#admin</code> o <code>#pos</code>).
                          </p>
                        ) : (
                          <p>
                            <strong>Modo Visible:</strong> Los botones de Acceso Sistema se muestran públicamente en la barra superior y pie de página del menú.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button 
                        type="button"
                        onClick={handleSaveSettings}
                        className="btn-premium px-6 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-lg"
                      >
                        <Save size={14} /> Guardar Configuración de Visibilidad
                      </button>
                    </div>
                  </div>

                </div>
              )}

              {/* TAB 7: BUSINESS DATA (DATOS DEL NEGOCIO) */}
              {activeTab === 'business' && (
                <div className="bg-brand-card border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-6">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                    <h2 className="text-xl font-bold text-white">Configuración del Negocio</h2>
                    <span className="text-xs font-mono font-bold text-brand-primary bg-brand-primary/10 border border-brand-primary/20 px-3 py-1.5 rounded-lg">
                      🔒 SOLO LECTURA
                    </span>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <p className="text-xs text-gray-400 leading-relaxed bg-white/5 border border-white/5 p-4 rounded-xl flex items-center">
                      <span>⚠️ <strong>Nota:</strong> Los datos del negocio son administrados de forma segura para mantener la consistencia del servicio de marketing y entrega online.</span>
                    </p>
                    <div className="bg-brand-primary/5 border border-brand-primary/20 p-4 rounded-xl flex flex-col justify-between gap-3">
                      <div>
                        <h4 className="text-xs font-bold text-brand-primary uppercase tracking-wider">🔑 Acceso y Contraseñas de Personal</h4>
                        <p className="text-[11px] text-gray-300 mt-1 leading-relaxed">Configura y edita libremente el usuario, la contraseña del personal (TPV Móvil) y la cantidad de mesas de consumo.</p>
                      </div>
                      <button 
                        onClick={() => setActiveTab('colors')}
                        className="self-start text-[11px] font-bold bg-brand-primary text-brand-dark px-3 py-1.5 rounded-lg transition hover:brightness-110 cursor-pointer flex items-center gap-1"
                      >
                        Ir a Configurar Accesos ➜
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">Nombre del Negocio</label>
                      <input 
                        type="text"
                        disabled
                        value={localSettings.business.nombre}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">WhatsApp Oficial</label>
                      <input 
                        type="text"
                        disabled
                        value={localSettings.business.whatsapp}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">Enlace de Facebook</label>
                      <input 
                        type="text"
                        disabled
                        value={localSettings.business.facebook || ''}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">Enlace de Instagram</label>
                      <input 
                        type="text"
                        disabled
                        value={localSettings.business.instagram || ''}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">Enlace de TikTok</label>
                      <input 
                        type="text"
                        disabled
                        value={localSettings.business.tiktok || ''}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">Teléfono de Contacto (Texto visible)</label>
                      <input 
                        type="text"
                        disabled
                        value={localSettings.business.telefono || ''}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">Horario de Atención</label>
                      <input 
                        type="text"
                        disabled
                        value={localSettings.business.horario || ''}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">Correo Electrónico</label>
                      <input 
                        type="email"
                        disabled
                        value={localSettings.business.correo || ''}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">Dirección Física Completa</label>
                      <textarea 
                        rows={2}
                        disabled
                        value={localSettings.business.direccion}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none resize-none cursor-not-allowed"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-gray-400 uppercase mb-1.5">URL del Mapa (Iframe src de Google Maps)</label>
                      <input 
                        type="text"
                        disabled
                        value={localSettings.business.mapaIframe}
                        className="w-full bg-brand-dark/50 border border-white/5 rounded-xl px-4 py-3 text-sm text-gray-400 focus:outline-none cursor-not-allowed"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 9: EMPLOYEES & ROLES (GESTIÓN DE PERSONAL) */}
              {activeTab === 'employees' && (
                isCajero ? (
                  <div className="bg-brand-card border border-white/10 p-8 rounded-[2rem] text-center space-y-4">
                    <div className="w-16 h-16 bg-red-500/10 rounded-full flex items-center justify-center mx-auto border border-red-500/20 text-red-400">
                      <Lock size={32} />
                    </div>
                    <h2 className="text-xl font-bold text-white">Acceso Restringido</h2>
                    <p className="text-sm text-gray-400 max-w-md mx-auto">
                      Solo el Administrador General puede administrar cuentas de empleados y asignar roles de personal.
                    </p>
                  </div>
                ) : (
                  <div className="bg-brand-card border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-6">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 border-b border-white/10 pb-5">
                    <div>
                      <h2 className="text-xl font-bold text-white flex items-center gap-2">
                        <Users className="text-brand-primary" size={22} />
                        Gestión de Personal & Permisos
                      </h2>
                      <p className="text-xs text-gray-400 mt-1">
                        Crea cuentas individuales para cajeros y administradores con seguridad Firebase Auth real.
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setEditingEmp(null);
                        setEmpName('');
                        setEmpEmail('');
                        setEmpPassword('');
                        setEmpPin('1234');
                        setEmpRole('cajero');
                        setEmpActive(true);
                        setShowEmpModal(true);
                      }}
                      className="btn-premium px-4 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-2 self-start sm:self-auto cursor-pointer"
                    >
                      <Plus size={16} /> Crear Nuevo Empleado
                    </button>
                  </div>

                  {/* Employees Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs font-mono">
                      <thead>
                        <tr className="border-b border-white/10 text-gray-400 uppercase">
                          <th className="pb-3 font-bold">Empleado</th>
                          <th className="pb-3 font-bold">Correo / Usuario</th>
                          <th className="pb-3 font-bold">PIN POS</th>
                          <th className="pb-3 font-bold">Rol</th>
                          <th className="pb-3 font-bold">Estado</th>
                          <th className="pb-3 font-bold text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {employeesList.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-gray-500">
                              No hay empleados registrados. Haz clic en "Crear Nuevo Empleado" para agregar uno.
                            </td>
                          </tr>
                        ) : (
                          employeesList.map((emp) => (
                            <tr key={emp.uid} className="hover:bg-white/5 transition">
                              <td className="py-3.5 pr-3 font-bold text-white">
                                <div className="flex items-center gap-2.5">
                                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs ${emp.rol === 'admin' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'}`}>
                                    {emp.nombre.charAt(0).toUpperCase()}
                                  </div>
                                  <span>{emp.nombre}</span>
                                </div>
                              </td>
                              <td className="py-3.5 pr-3 text-gray-300">{emp.email}</td>
                              <td className="py-3.5 pr-3">
                                <span className="bg-brand-primary/10 text-brand-primary font-mono font-bold px-2.5 py-1 rounded-md border border-brand-primary/20">
                                  🔑 {emp.pin || 'Sin PIN'}
                                </span>
                              </td>
                              <td className="py-3.5 pr-3">
                                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${emp.rol === 'admin' ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30' : 'bg-blue-500/10 text-blue-400 border border-blue-500/30'}`}>
                                  {emp.rol === 'admin' ? '👑 Admin' : '💳 Cajero'}
                                </span>
                              </td>
                              <td className="py-3.5 pr-3">
                                <button
                                  onClick={async () => {
                                    try {
                                      await updateEmployeeDoc(emp.uid, { activo: !emp.activo });
                                      showToast(`Empleado ${emp.activo ? 'desactivado' : 'activado'} correctamente.`, 'success');
                                    } catch (e: any) {
                                      showToast('Error al actualizar estado: ' + e.message, 'error');
                                    }
                                  }}
                                  className={`px-3 py-1 rounded-xl text-[10px] font-bold uppercase transition cursor-pointer ${emp.activo ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-red-500/20 text-red-400 border border-red-500/30'}`}
                                >
                                  {emp.activo ? '✓ Activo' : '✕ Inactivo'}
                                </button>
                              </td>
                              <td className="py-3.5 text-right space-x-2">
                                <button
                                  onClick={() => {
                                    setEditingEmp(emp);
                                    setEmpName(emp.nombre);
                                    setEmpEmail(emp.email);
                                    setEmpPassword('');
                                    setEmpPin(emp.pin || '1234');
                                    setEmpRole(emp.rol);
                                    setEmpActive(emp.activo);
                                    setShowEmpModal(true);
                                  }}
                                  className="p-1.5 bg-white/5 hover:bg-white/10 text-gray-300 rounded-lg transition cursor-pointer"
                                  title="Editar Empleado / Cambiar PIN"
                                >
                                  <Edit2 size={14} />
                                </button>
                                <button
                                  onClick={() => {
                                    handleConfirmAction(
                                      'Eliminar Empleado',
                                      `¿Estás seguro de eliminar el acceso para ${emp.nombre}?`,
                                      async () => {
                                        try {
                                          await deleteEmployeeDoc(emp.uid);
                                          showToast('Empleado eliminado de la base de datos.', 'success');
                                        } catch (e: any) {
                                          showToast('Error al eliminar: ' + e.message, 'error');
                                        }
                                      }
                                    );
                                  }}
                                  className="p-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg transition cursor-pointer"
                                  title="Eliminar"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                )
              )}

              {/* TAB 8: STATISTICS (ESTADISTICAS) */}
              {activeTab === 'statistics' && (
                <div className="space-y-8">
                  {/* Cards Overview */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="bg-brand-card border border-white/10 p-6 rounded-[1.5rem] flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-green-500/10 flex items-center justify-center text-green-500 border border-green-500/20">
                        <DollarSign size={22} />
                      </div>
                      <div>
                        <span className="block text-xs text-gray-400 font-semibold uppercase">Ventas Totales</span>
                        <span className="text-2xl font-black text-white mt-1 block">${totalSales}</span>
                      </div>
                    </div>

                    <div className="bg-brand-card border border-white/10 p-6 rounded-[1.5rem] flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-brand-primary/10 flex items-center justify-center text-brand-primary border border-brand-primary/20">
                        <ShoppingBag size={22} />
                      </div>
                      <div>
                        <span className="block text-xs text-gray-400 font-semibold uppercase">Total Pedidos</span>
                        <span className="text-2xl font-black text-white mt-1 block">{orders.length}</span>
                      </div>
                    </div>

                    <div className="bg-brand-card border border-white/10 p-6 rounded-[1.5rem] flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center text-blue-400 border border-blue-500/20">
                        <Users size={22} />
                      </div>
                      <div>
                        <span className="block text-xs text-gray-400 font-semibold uppercase">Clientes Activos</span>
                        <span className="text-2xl font-black text-white mt-1 block">{activeClientsCount}</span>
                      </div>
                    </div>

                    <div className="bg-brand-card border border-white/10 p-6 rounded-[1.5rem] flex items-center gap-4">
                      <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400 border border-purple-500/20">
                        <TrendingUp size={22} />
                      </div>
                      <div>
                        <span className="block text-xs text-gray-400 font-semibold uppercase">Conversión</span>
                        <span className="text-2xl font-black text-white mt-1 block">94.2%</span>
                      </div>
                    </div>
                  </div>

                  {/* Best selling chart representation */}
                  <div className="bg-brand-card border border-white/10 p-6 sm:p-8 rounded-[2rem] space-y-6">
                    <h2 className="text-lg font-bold text-white uppercase flex items-center gap-2">
                      <TrendingUp className="text-brand-primary" size={20} /> Productos Más Vendidos
                    </h2>

                    <div className="space-y-4">
                      {topSellingProducts().length === 0 ? (
                        <p className="text-sm text-gray-500">No hay ventas registradas todavía.</p>
                      ) : (
                        topSellingProducts().map((prod, idx) => (
                          <div key={idx} className="space-y-2">
                            <div className="flex justify-between text-xs sm:text-sm text-white">
                              <span className="font-semibold">{prod.name}</span>
                              <span className="text-brand-primary font-bold">{prod.count} u. (${prod.sales})</span>
                            </div>
                            <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-gradient-to-r from-brand-primary to-orange-500"
                                style={{ width: `${Math.min(100, (prod.count / 10) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

            </div>

            {/* Footer Status Bar */}
            <footer className="h-10 border-t border-white/10 px-4 sm:px-8 flex items-center justify-between text-[10px] text-gray-500 bg-brand-dark/50 flex-shrink-0">
              <div>
                <span>El Rey de los Snacks © {new Date().getFullYear()}</span>
              </div>
              <div className="flex gap-4">
                <span className="text-brand-primary font-bold">Panel de Control</span>
              </div>
            </footer>
          </main>
        </div>
      )}

      {/* ========================================== */}
      {/* 3. PRODUCT FORM DIALOG (CREATE / EDIT PRODUCT) */}
      {/* ========================================== */}
      <AnimatePresence>
        {editingProduct && (
          <div className="fixed inset-0 z-[120] flex justify-center items-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingProduct(null)} className="fixed inset-0 bg-black/80 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-brand-card w-full max-w-2xl rounded-[2rem] border border-white/10 shadow-2xl relative z-10 max-h-[90dvh] flex flex-col overflow-hidden">
              <div className="bg-brand-dark p-6 border-b border-white/10 flex justify-between items-center">
                <h3 className="text-lg font-bold text-white">{editingProduct.name ? 'Editar Producto' : 'Crear Producto'}</h3>
                <button onClick={() => setEditingProduct(null)} className="text-gray-500 hover:text-white"><X size={18} /></button>
              </div>

              <form onSubmit={handleSaveProduct} className="p-6 overflow-y-auto no-scrollbar space-y-5 flex-grow text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Nombre</label>
                    <input type="text" required value={editingProduct.name} onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Categoría</label>
                    <select value={editingProduct.categoryId} onChange={(e) => setEditingProduct({ ...editingProduct, categoryId: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white">
                      {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Descripción</label>
                  <textarea rows={2} required value={editingProduct.desc} onChange={(e) => setEditingProduct({ ...editingProduct, desc: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white resize-none" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Precio Base</label>
                    <input type="number" required value={editingProduct.price} onChange={(e) => setEditingProduct({ ...editingProduct, price: parseFloat(e.target.value) || 0 })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                  </div>
                  
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Imagen del Producto</label>
                    <div 
                      className={`relative border-2 border-dashed rounded-2xl p-6 transition flex flex-col items-center justify-center text-center cursor-pointer ${
                        editingProduct.img 
                          ? 'border-brand-primary/40 bg-brand-primary/5' 
                          : 'border-white/10 hover:border-brand-primary bg-brand-dark/40'
                      }`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={async (e) => {
                        e.preventDefault();
                        const file = e.dataTransfer.files?.[0];
                        if (file && file.type.startsWith('image/')) {
                          try {
                            const compressedBase64 = await compressImage(file);
                            setEditingProduct({ ...editingProduct, img: compressedBase64 });
                          } catch (err) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              if (typeof reader.result === 'string') {
                                setEditingProduct({ ...editingProduct, img: reader.result });
                              }
                            };
                            reader.readAsDataURL(file);
                          }
                        }
                      }}
                    >
                      <input 
                        type="file" 
                        id="product-image-upload"
                        accept="image/*" 
                        className="hidden" 
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            try {
                              const compressedBase64 = await compressImage(file);
                              setEditingProduct({ ...editingProduct, img: compressedBase64 });
                            } catch (err) {
                              const reader = new FileReader();
                              reader.onloadend = () => {
                                if (typeof reader.result === 'string') {
                                  setEditingProduct({ ...editingProduct, img: reader.result });
                                }
                              };
                              reader.readAsDataURL(file);
                            }
                          }
                        }} 
                      />
                      
                      <label htmlFor="product-image-upload" className="w-full h-full flex flex-col items-center justify-center cursor-pointer">
                        {editingProduct.img ? (
                          <div className="space-y-3">
                            <img 
                              src={editingProduct.img} 
                              alt="Vista previa del producto" 
                              className="mx-auto h-28 w-28 object-cover rounded-xl border border-white/10 shadow-lg" 
                              referrerPolicy="no-referrer"
                            />
                            <div>
                              <p className="text-xs font-bold text-white">¡Imagen Cargada Exitosamente!</p>
                              <p className="text-[10px] text-gray-400 mt-1">Haz clic o arrastra un nuevo archivo para cambiarla</p>
                            </div>
                          </div>
                        ) : (
                          <div className="space-y-2 py-4">
                            <ImageIcon size={36} className="mx-auto text-brand-primary animate-pulse" />
                            <div>
                              <p className="text-xs font-bold text-white">Arrastra tu imagen aquí o <span className="text-brand-primary underline">haz clic para buscar</span></p>
                              <p className="text-[10px] text-gray-500 mt-1">Formatos recomendados: PNG, JPG (Se guarda directamente sin enlaces)</p>
                            </div>
                          </div>
                        )}
                      </label>
                    </div>
                  </div>
                </div>

                {/* Tags multi-selector */}
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-2">Etiquetas / Estado</label>
                  <div className="flex flex-wrap gap-2">
                    {['disponible', 'agotado', 'nuevo', 'promocion', 'favorito', 'mas_vendido'].map(t => {
                      const isChecked = editingProduct.tags.includes(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            const newTags = isChecked 
                              ? editingProduct.tags.filter(tag => tag !== t)
                              : [...editingProduct.tags, t];
                            setEditingProduct({ ...editingProduct, tags: newTags });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold uppercase transition ${isChecked ? 'bg-brand-primary text-brand-dark' : 'bg-brand-dark text-gray-400 border border-white/5'}`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Variants Editor */}
                <div className="border-t border-white/5 pt-4">
                  <div className="flex justify-between items-center mb-3">
                    <h4 className="font-bold text-white">Variantes (Opciones de tamaño/litros)</h4>
                    <button
                      type="button"
                      onClick={() => {
                        const newVars = [...(editingProduct.variants || []), { name: '', price: 0 }];
                        setEditingProduct({ ...editingProduct, variants: newVars });
                      }}
                      className="text-xs text-brand-primary font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={12} /> Agregar Variante
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(editingProduct.variants || []).map((v, vIdx) => (
                      <div key={vIdx} className="flex gap-3 items-center">
                        <input type="text" placeholder="Ej. Mediano" value={v.name} onChange={(e) => {
                          const newVars = [...editingProduct.variants];
                          newVars[vIdx].name = e.target.value;
                          setEditingProduct({ ...editingProduct, variants: newVars });
                        }} className="bg-brand-dark border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white flex-grow" />
                        <input type="number" placeholder="Precio" value={v.price} onChange={(e) => {
                          const newVars = [...editingProduct.variants];
                          newVars[vIdx].price = parseFloat(e.target.value) || 0;
                          setEditingProduct({ ...editingProduct, variants: newVars });
                        }} className="bg-brand-dark border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white w-24" />
                        <button type="button" onClick={() => {
                          const newVars = editingProduct.variants.filter((_, idx) => idx !== vIdx);
                          setEditingProduct({ ...editingProduct, variants: newVars });
                        }} className="text-red-500 hover:text-white cursor-pointer"><Trash2 size={14} /></button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Extras Editor */}
                <div className="border-t border-white/5 pt-4">
                  <div className="flex justify-between items-center mb-3">
                    <h4 className="font-bold text-white">Extras / Adicionales</h4>
                    <button
                      type="button"
                      onClick={() => {
                        const newEx = [...(editingProduct.extras || []), { name: '', price: 0 }];
                        setEditingProduct({ ...editingProduct, extras: newEx });
                      }}
                      className="text-xs text-brand-primary font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus size={12} /> Agregar Extra
                    </button>
                  </div>
                  <div className="space-y-2">
                    {(editingProduct.extras || []).map((ex, exIdx) => (
                      <div key={exIdx} className="flex gap-3 items-center">
                        <input type="text" placeholder="Ej. Queso Extra" value={ex.name} onChange={(e) => {
                          const newEx = [...editingProduct.extras];
                          newEx[exIdx].name = e.target.value;
                          setEditingProduct({ ...editingProduct, extras: newEx });
                        }} className="bg-brand-dark border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white flex-grow" />
                        <input type="number" placeholder="Precio" value={ex.price} onChange={(e) => {
                          const newEx = [...editingProduct.extras];
                          newEx[exIdx].price = parseFloat(e.target.value) || 0;
                          setEditingProduct({ ...editingProduct, extras: newEx });
                        }} className="bg-brand-dark border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white w-24" />
                        <button type="button" onClick={() => {
                          const newEx = editingProduct.extras.filter((_, idx) => idx !== exIdx);
                          setEditingProduct({ ...editingProduct, extras: newEx });
                        }} className="text-red-500 hover:text-white cursor-pointer"><Trash2 size={14} /></button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-white/5 flex justify-end gap-3">
                  <button type="button" onClick={() => setEditingProduct(null)} className="px-4 py-2 rounded-xl text-gray-400 hover:text-white cursor-pointer">Cancelar</button>
                  <button type="submit" className="btn-premium px-6 py-2 rounded-xl text-white font-bold cursor-pointer">Guardar Producto</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================== */}
      {/* 4. CATEGORY FORM DIALOG */}
      {/* ========================================== */}
      <AnimatePresence>
        {editingCategory && (
          <div className="fixed inset-0 z-[120] flex justify-center items-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingCategory(null)} className="fixed inset-0 bg-black/80 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-brand-card w-full max-w-md rounded-[2rem] border border-white/10 shadow-2xl relative z-10 p-6">
              <h3 className="text-lg font-bold text-white mb-4">{editingCategory.name ? 'Editar Categoría' : 'Crear Categoría'}</h3>
              <form onSubmit={handleSaveCategory} className="space-y-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Nombre</label>
                  <input type="text" required value={editingCategory.name} onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Imagen de Portada (Opcional)</label>
                  <div className="space-y-2">
                    <input 
                      type="text" 
                      placeholder="Pegar URL de la imagen..."
                      value={editingCategory.img || ''} 
                      onChange={(e) => setEditingCategory({ ...editingCategory, img: e.target.value })} 
                      className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2 text-xs text-white" 
                    />
                    <div className="flex items-center gap-2">
                      <label className="flex-grow flex items-center justify-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-xl text-xs font-bold transition border border-white/10 cursor-pointer select-none">
                        <span>📁 Subir imagen local</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const compressedBase64 = await compressImage(file);
                                setEditingCategory({ ...editingCategory, img: compressedBase64 });
                              } catch (err) {
                                console.error('Error compressing image, falling back:', err);
                                const reader = new FileReader();
                                reader.onloadend = () => {
                                  if (typeof reader.result === 'string') {
                                    setEditingCategory({ ...editingCategory, img: reader.result });
                                  }
                                };
                                reader.readAsDataURL(file);
                              }
                            }
                          }} 
                        />
                      </label>
                      {editingCategory.img && editingCategory.img.startsWith('data:') && (
                        <span className="text-[10px] text-green-400 bg-green-500/10 px-2.5 py-1.5 rounded-lg border border-green-500/20 font-mono">
                          ¡Cargada!
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Icono (Emoji)</label>
                    <input type="text" required value={editingCategory.icon} onChange={(e) => setEditingCategory({ ...editingCategory, icon: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-center text-white" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Orden de aparición</label>
                    <input type="number" required value={editingCategory.order} onChange={(e) => setEditingCategory({ ...editingCategory, order: parseInt(e.target.value) || 0 })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                  </div>
                </div>
                <div className="pt-4 flex justify-end gap-3">
                  <button type="button" onClick={() => setEditingCategory(null)} className="px-4 py-2 rounded-xl text-gray-400 hover:text-white cursor-pointer">Cancelar</button>
                  <button type="submit" className="btn-premium px-6 py-2 rounded-xl text-white font-bold cursor-pointer">Guardar Categoría</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================== */}
      {/* 5. BANNER FORM DIALOG */}
      {/* ========================================== */}
      <AnimatePresence>
        {editingBanner && (
          <div className="fixed inset-0 z-[120] flex justify-center items-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingBanner(null)} className="fixed inset-0 bg-black/80 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-brand-card w-full max-w-md rounded-[2rem] border border-white/10 shadow-2xl relative z-10 p-6">
              <h3 className="text-lg font-bold text-white mb-4">Guardar Banner</h3>
              <form onSubmit={handleSaveBanner} className="space-y-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Imagen del Banner</label>
                  <div className="space-y-2">
                    <input 
                      type="text" 
                      required
                      placeholder="Pegar URL de la imagen..."
                      value={editingBanner.img} 
                      onChange={(e) => setEditingBanner({ ...editingBanner, img: e.target.value })} 
                      className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2 text-xs text-white" 
                    />
                    <div className="flex items-center gap-2">
                      <label className="flex-grow flex items-center justify-center gap-1.5 px-3 py-2 bg-white/5 hover:bg-brand-primary hover:text-brand-dark rounded-xl text-xs font-bold transition border border-white/10 cursor-pointer select-none">
                        <span>📁 Subir imagen local</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const compressedBase64 = await compressImage(file);
                                setEditingBanner({ ...editingBanner, img: compressedBase64 });
                              } catch (err) {
                                console.error('Error compressing image, falling back:', err);
                                const reader = new FileReader();
                                reader.onloadend = () => {
                                  if (typeof reader.result === 'string') {
                                    setEditingBanner({ ...editingBanner, img: reader.result });
                                  }
                                };
                                reader.readAsDataURL(file);
                              }
                            }
                          }} 
                        />
                      </label>
                      {editingBanner.img && editingBanner.img.startsWith('data:') && (
                        <span className="text-[10px] text-green-400 bg-green-500/10 px-2.5 py-1.5 rounded-lg border border-green-500/20 font-mono">
                          ¡Cargada!
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Título principal</label>
                  <input type="text" value={editingBanner.title} onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Subtítulo / Promo</label>
                  <input type="text" value={editingBanner.subtitle} onChange={(e) => setEditingBanner({ ...editingBanner, subtitle: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                </div>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-white">
                    <input type="checkbox" checked={editingBanner.active} onChange={(e) => setEditingBanner({ ...editingBanner, active: e.target.checked })} /> Activo
                  </label>
                </div>
                <div className="pt-4 flex justify-end gap-3">
                  <button type="button" onClick={() => setEditingBanner(null)} className="px-4 py-2 rounded-xl text-gray-400 hover:text-white cursor-pointer">Cancelar</button>
                  <button type="submit" className="btn-premium px-6 py-2 rounded-xl text-white font-bold cursor-pointer">Guardar</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================== */}
      {/* 6. PROMO FORM DIALOG */}
      {/* ========================================== */}
      <AnimatePresence>
        {editingPromo && (
          <div className="fixed inset-0 z-[120] flex justify-center items-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setEditingPromo(null)} className="fixed inset-0 bg-black/80 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-brand-card w-full max-w-md rounded-[2rem] border border-white/10 shadow-2xl relative z-10 p-6">
              <h3 className="text-lg font-bold text-white mb-4">Guardar Promoción</h3>
              <form onSubmit={handleSavePromo} className="space-y-4 text-sm">
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Nombre</label>
                  <input type="text" required value={editingPromo.name} onChange={(e) => setEditingPromo({ ...editingPromo, name: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Descripción</label>
                  <textarea rows={2} value={editingPromo.desc} onChange={(e) => setEditingPromo({ ...editingPromo, desc: e.target.value })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white resize-none" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Tipo Descuento</label>
                    <select value={editingPromo.discountType} onChange={(e) => setEditingPromo({ ...editingPromo, discountType: e.target.value as any })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white">
                      <option value="percentage">Porcentaje (%)</option>
                      <option value="fixed">Fijo ($)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-400 uppercase mb-1">Valor</label>
                    <input type="number" required value={editingPromo.discountValue} onChange={(e) => setEditingPromo({ ...editingPromo, discountValue: parseFloat(e.target.value) || 0 })} className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-2.5 text-white" />
                  </div>
                </div>
                <div className="pt-4 flex justify-end gap-3">
                  <button type="button" onClick={() => setEditingPromo(null)} className="px-4 py-2 rounded-xl text-gray-400 hover:text-white cursor-pointer">Cancelar</button>
                  <button type="submit" className="btn-premium px-6 py-2 rounded-xl text-white font-bold cursor-pointer">Guardar</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================== */}
      {/* 7. EMPLOYEE FORM DIALOG */}
      {/* ========================================== */}
      <AnimatePresence>
        {showEmpModal && (
          <div className="fixed inset-0 z-[120] flex justify-center items-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowEmpModal(false)} className="fixed inset-0 bg-black/80 backdrop-blur-md" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="bg-brand-card w-full max-w-md rounded-[2rem] border border-white/10 shadow-2xl relative z-10 p-6 space-y-4">
              <div className="flex justify-between items-center border-b border-white/10 pb-3">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Users className="text-brand-primary" size={18} />
                  {editingEmp ? 'Editar Empleado' : 'Crear Nuevo Empleado'}
                </h3>
                <button onClick={() => setShowEmpModal(false)} className="text-gray-400 hover:text-white p-1 cursor-pointer">
                  <X size={18} />
                </button>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!empName.trim() || !empEmail.trim()) {
                    showToast('Por favor ingresa nombre y correo.', 'error');
                    return;
                  }
                  if (empPin.trim().length !== 4) {
                    showToast('El PIN POS debe ser de exactamente 4 dígitos.', 'error');
                    return;
                  }
                  if (!editingEmp && !empPassword.trim()) {
                    showToast('Ingresa una contraseña para la cuenta nueva.', 'error');
                    return;
                  }

                  setEmpSubmitting(true);
                  try {
                    if (editingEmp) {
                      await updateEmployeeDoc(editingEmp.uid, {
                        nombre: empName.trim(),
                        email: empEmail.trim(),
                        pin: empPin.trim(),
                        rol: empRole,
                        activo: empActive
                      });
                      showToast('Empleado actualizado con éxito.', 'success');
                    } else {
                      await createEmployeeAccount(
                        empEmail.trim(),
                        empPassword.trim(),
                        empName.trim(),
                        empRole,
                        empPin.trim()
                      );
                      showToast('¡Empleado creado con éxito!', 'success');
                    }
                    setShowEmpModal(false);
                  } catch (err: any) {
                    showToast('Error al guardar empleado: ' + err.message, 'error');
                  } finally {
                    setEmpSubmitting(false);
                  }
                }}
                className="space-y-4 text-xs font-mono"
              >
                <div>
                  <label className="block text-gray-400 font-bold uppercase mb-1">Nombre Completo</label>
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="Ej: Laura Gómez"
                    className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div>
                  <label className="block text-gray-400 font-bold uppercase mb-1">Correo Electrónico / Usuario</label>
                  <input
                    type="text"
                    required
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    placeholder="laura@elreydelossnacks.com o laura"
                    className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div>
                  <label className="block text-gray-400 font-bold uppercase mb-1">PIN POS (4 Dígitos para Comandero)</label>
                  <input
                    type="text"
                    required
                    maxLength={4}
                    value={empPin}
                    onChange={(e) => setEmpPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="1234"
                    className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-sm text-brand-primary font-bold tracking-widest focus:outline-none focus:border-brand-primary"
                  />
                </div>

                {!editingEmp && (
                  <div>
                    <label className="block text-gray-400 font-bold uppercase mb-1">Contraseña Firebase Auth</label>
                    <input
                      type="password"
                      required={!editingEmp}
                      value={empPassword}
                      onChange={(e) => setEmpPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-brand-primary"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-gray-400 font-bold uppercase mb-1">Rol de Permisos</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setEmpRole('cajero')}
                      className={`py-3 px-4 rounded-xl border text-xs font-bold uppercase transition flex items-center justify-center gap-2 cursor-pointer ${empRole === 'cajero' ? 'bg-blue-500/20 border-blue-500 text-blue-400' : 'bg-brand-dark border-white/10 text-gray-400'}`}
                    >
                      💳 Cajero
                    </button>
                    <button
                      type="button"
                      onClick={() => setEmpRole('admin')}
                      className={`py-3 px-4 rounded-xl border text-xs font-bold uppercase transition flex items-center justify-center gap-2 cursor-pointer ${empRole === 'admin' ? 'bg-amber-500/20 border-amber-500 text-amber-400' : 'bg-brand-dark border-white/10 text-gray-400'}`}
                    >
                      👑 Admin
                    </button>
                  </div>
                </div>

                <div className="pt-3 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowEmpModal(false)}
                    className="flex-1 bg-white/5 hover:bg-white/10 text-gray-400 py-3 rounded-xl text-xs font-bold uppercase cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={empSubmitting}
                    className="flex-1 btn-premium text-white py-3 rounded-xl text-xs font-bold uppercase disabled:opacity-50 cursor-pointer"
                  >
                    {empSubmitting ? 'Guardando...' : (editingEmp ? 'Guardar Cambios' : 'Crear Empleado')}
                  </button>
                </div>
              </form>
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
