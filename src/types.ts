export interface SiteColors {
  primary: string;
  primaryHover: string;
  bgDark: string;
  bgCard: string;
  textPrimary: string;
  textSecondary: string;
  borderGlow: string;
  bgImage?: string;
}

export interface SiteLogos {
  logoUrl: string;
  favicon: string;
  logoSplash: string;
  logoHeader: string;
  logoFooter: string;
}

export interface BusinessData {
  nombre: string;
  direccion: string;
  mapaIframe: string;
  whatsapp: string;
  telefono: string;
  correo: string;
  facebook: string;
  instagram: string;
  tiktok: string;
  horario: string;
}

export interface DeliveryConfig {
  moneda: string;
  iva: number;
  costoEnvio: number;
  pedidoMinimo: number;
  zonaEntrega: string;
  tiempoEstimado: string;
}

export interface AudioConfig {
  activo: boolean;
  url: string;
  volumen: number;
}

export interface AnimationsConfig {
  activo: boolean;
  velocidad: number;
}

export interface SeoConfig {
  titulo: string;
  descripcion: string;
  keywords: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
}

export interface SiteSettings {
  id?: string;
  colors: SiteColors;
  logos: SiteLogos;
  business: BusinessData;
  config: DeliveryConfig;
  audio: AudioConfig;
  animations: AnimationsConfig;
  seo: SeoConfig;
  tables?: string[];
  employeeUsername?: string;
  employeePassword?: string;
  customMenuUrl?: string;
  hideAdminButtonOnMenu?: boolean;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  img: string;
  active: boolean;
  order: number;
}

export interface ProductVariant {
  name: string;
  price: number;
}

export interface ProductExtra {
  name: string;
  price: number;
}

export interface Product {
  id: string;
  categoryId: string;
  name: string;
  desc: string;
  price: number;
  offerPrice?: number;
  img: string;
  gallery: string[];
  tags: string[]; // e.g. ['disponible', 'nuevo', 'favorito', 'promocion', 'mas_vendido', 'agotado']
  status: 'disponible' | 'agotado' | 'oculto';
  order: number;
  variants: ProductVariant[];
  extras: ProductExtra[];
}

export interface Banner {
  id: string;
  img: string;
  title: string;
  subtitle: string;
  link: string;
  active: boolean;
  startDate: string;
  endDate: string;
}

export interface Promotion {
  id: string;
  name: string;
  desc: string;
  discountType: 'percentage' | 'fixed' | 'free_shipping';
  discountValue: number;
  active: boolean;
  startDate: string;
  endDate: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  variant?: string;
  extras: string[];
  qty: number;
  unitPrice: number;
  totalPrice: number;
}

export interface Order {
  id: string;
  customerName: string;
  phone: string;
  items: OrderItem[];
  totalPrice: number;
  date: string;
  time: string;
  status: 'nuevo' | 'recibido' | 'preparando' | 'en_camino' | 'entregado' | 'cancelado';
  comments: string;
  deliveryType: 'recoger' | 'domicilio';
  address: string;
  paymentMethod: 'efectivo' | 'transferencia' | 'tarjeta';
  cashChangeFor?: number;
  visto?: boolean;
}

export interface Employee {
  uid: string;
  nombre: string;
  email: string;
  pin?: string;
  rol: 'cajero' | 'admin';
  activo: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CashSession {
  id: string;
  date: string;
  openingAmount: number;
  closingAmountExpected?: number;
  closingAmountReal?: number;
  diferencia?: number;
  inflows?: { id: string; concept: string; amount: number; time: string; user?: string }[];
  outflows?: { id: string; concept: string; amount: number; time: string; user?: string }[];
  status: 'abierta' | 'cerrada';
  openedAt: string;
  closedAt?: string;
  openedBy?: string;
  closedBy?: string;
}

