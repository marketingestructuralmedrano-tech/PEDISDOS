import { 
  collection, 
  doc, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  setDoc,
  query,
  orderBy,
  getDocs
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { Category, Product, Order, SiteSettings, Banner, Promotion } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function formatErrorMessage(err: unknown): string {
  if (!err) return 'Error desconocido';
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed === 'object' && parsed.error) {
        return `${parsed.error}${parsed.operationType ? ` [${parsed.operationType}]` : ''}`;
      }
    } catch {
      // Not a JSON string
    }
    return err.message;
  }
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return `Error ${(err as any).code}: ${(err as any).message || ''}`;
  }
  return String(err);
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Subscribe to Settings
export function subscribeToSettings(onUpdate: (settings: SiteSettings) => void) {
  return onSnapshot(doc(db, 'settings', 'site'), (snapshot) => {
    if (snapshot.exists()) {
      onUpdate({ id: snapshot.id, ...snapshot.data() } as SiteSettings);
    }
  }, (error) => {
    handleFirestoreError(error, OperationType.GET, 'settings/site');
  });
}

// Update Settings
function removeUndefinedFields(obj: any): any {
  if (obj === null || obj === undefined) return null;
  if (Array.isArray(obj)) {
    return obj.map(removeUndefinedFields);
  }
  if (typeof obj === 'object') {
    const cleaned: any = {};
    for (const key of Object.keys(obj)) {
      if (obj[key] !== undefined) {
        cleaned[key] = removeUndefinedFields(obj[key]);
      }
    }
    return cleaned;
  }
  return obj;
}

export async function updateSettings(settings: Partial<SiteSettings>) {
  const docRef = doc(db, 'settings', 'site');
  try {
    const dataToSave = { ...settings };
    delete dataToSave.id;
    const cleanedData = removeUndefinedFields(dataToSave);
    await setDoc(docRef, cleanedData, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'settings/site');
  }
}

// Subscribe to Categories (ordered by order field)
export function subscribeToCategories(onUpdate: (categories: Category[]) => void) {
  const q = query(collection(db, 'categories'), orderBy('order', 'asc'));
  return onSnapshot(q, (snapshot) => {
    const list: Category[] = [];
    snapshot.forEach((doc) => {
      list.push({ id: doc.id, ...doc.data() } as Category);
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'categories');
  });
}

// Create or update Category
export async function saveCategory(category: Category) {
  const docRef = doc(db, 'categories', category.id);
  try {
    await setDoc(docRef, category);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${category.id}`);
  }
}

// Delete Category
export async function deleteCategory(id: string) {
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${id}`);
  }
}

// Subscribe to Products (ordered by order field)
export function subscribeToProducts(onUpdate: (products: Product[]) => void) {
  const q = query(collection(db, 'products'), orderBy('order', 'asc'));
  return onSnapshot(q, (snapshot) => {
    const list: Product[] = [];
    snapshot.forEach((doc) => {
      list.push({ id: doc.id, ...doc.data() } as Product);
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'products');
  });
}

// Create or update Product
export async function saveProduct(product: Product) {
  const docRef = doc(db, 'products', product.id);
  try {
    await setDoc(docRef, product);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `products/${product.id}`);
  }
}

// Delete Product
export async function deleteProduct(id: string) {
  try {
    await deleteDoc(doc(db, 'products', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
  }
}

// Subscribe to Banners
export function subscribeToBanners(onUpdate: (banners: Banner[]) => void) {
  return onSnapshot(collection(db, 'banners'), (snapshot) => {
    const list: Banner[] = [];
    snapshot.forEach((doc) => {
      list.push({ id: doc.id, ...doc.data() } as Banner);
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'banners');
  });
}

// Save Banner
export async function saveBanner(banner: Banner) {
  const docRef = doc(db, 'banners', banner.id);
  try {
    await setDoc(docRef, banner);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `banners/${banner.id}`);
  }
}

// Delete Banner
export async function deleteBanner(id: string) {
  try {
    await deleteDoc(doc(db, 'banners', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `banners/${id}`);
  }
}

// Subscribe to Promotions
export function subscribeToPromotions(onUpdate: (promotions: Promotion[]) => void) {
  return onSnapshot(collection(db, 'promotions'), (snapshot) => {
    const list: Promotion[] = [];
    snapshot.forEach((doc) => {
      list.push({ id: doc.id, ...doc.data() } as Promotion);
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'promotions');
  });
}

// Save Promotion
export async function savePromotion(promo: Promotion) {
  const docRef = doc(db, 'promotions', promo.id);
  try {
    await setDoc(docRef, promo);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `promotions/${promo.id}`);
  }
}

// Delete Promotion
export async function deletePromotion(id: string) {
  try {
    await deleteDoc(doc(db, 'promotions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `promotions/${id}`);
  }
}

// Subscribe to Orders
export function subscribeToOrders(onUpdate: (orders: Order[]) => void) {
  const q = query(collection(db, 'orders'), orderBy('date', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const list: Order[] = [];
    snapshot.forEach((doc) => {
      list.push({ id: doc.id, ...doc.data() } as Order);
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  });
}

// Create Order (Client)
export async function createOrder(order: Order) {
  try {
    await setDoc(doc(db, 'orders', order.id), order);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${order.id}`);
  }
}

// Update Order Status (Admin)
export async function updateOrderStatus(orderId: string, status: Order['status']) {
  const docRef = doc(db, 'orders', orderId);
  try {
    await updateDoc(docRef, { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${orderId}`);
  }
}

// Delete Order (Admin)
export async function deleteOrder(orderId: string) {
  try {
    await deleteDoc(doc(db, 'orders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${orderId}`);
  }
}

// --- POS SYNC FUNCTIONS ---

// Subscribe to POS Orders
export function subscribeToPOSOrders(onUpdate: (orders: any[]) => void) {
  const q = query(collection(db, 'pos_orders'), orderBy('date', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const list: any[] = [];
    snapshot.forEach((doc) => {
      list.push({ id: doc.id, ...doc.data() });
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'pos_orders');
  });
}

// Save or Update POS Order
export async function savePOSOrder(order: any) {
  try {
    await setDoc(doc(db, 'pos_orders', order.id), order);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pos_orders/${order.id}`);
  }
}

// Subscribe to POS Cash Sessions
export function subscribeToPOSSessions(onUpdate: (sessions: any[]) => void) {
  return onSnapshot(collection(db, 'pos_sessions'), (snapshot) => {
    const list: any[] = [];
    snapshot.forEach((doc) => {
      list.push({ id: doc.id, ...doc.data() });
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'pos_sessions');
  });
}

// Save or Update POS Cash Session
export async function savePOSSession(session: any) {
  try {
    await setDoc(doc(db, 'pos_sessions', session.id), session);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pos_sessions/${session.id}`);
  }
}

// Subscribe to POS Open Tabs
export function subscribeToOpenTabs(onUpdate: (tabs: any[]) => void) {
  return onSnapshot(collection(db, 'pos_opentabs'), (snapshot) => {
    const list: any[] = [];
    snapshot.forEach((doc) => {
      list.push({ id: doc.id, ...doc.data() });
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'pos_opentabs');
  });
}

// Save or Update POS Open Tab
export async function saveOpenTab(tab: any) {
  try {
    await setDoc(doc(db, 'pos_opentabs', tab.id), tab);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pos_opentabs/${tab.id}`);
  }
}

// Delete POS Open Tab (when closed/paid)
export async function deleteOpenTab(id: string) {
  try {
    await deleteDoc(doc(db, 'pos_opentabs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pos_opentabs/${id}`);
  }
}

// Delete POS Order
export async function deletePOSOrder(id: string) {
  try {
    await deleteDoc(doc(db, 'pos_orders', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pos_orders/${id}`);
  }
}

// Clear all Client/Online Orders
export async function clearAllOrders() {
  try {
    const q = query(collection(db, 'orders'));
    const snapshot = await getDocs(q);
    for (const docSnap of snapshot.docs) {
      await deleteDoc(doc(db, 'orders', docSnap.id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'orders/*');
  }
}

// Clear all POS Orders
export async function clearAllPOSOrders() {
  try {
    const q = query(collection(db, 'pos_orders'));
    const snapshot = await getDocs(q);
    for (const docSnap of snapshot.docs) {
      await deleteDoc(doc(db, 'pos_orders', docSnap.id));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'pos_orders/*');
  }
}
