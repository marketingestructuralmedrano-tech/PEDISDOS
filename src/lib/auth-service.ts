import { 
  doc, 
  getDocs,
  setDoc, 
  collection, 
  onSnapshot, 
  deleteDoc
} from 'firebase/firestore';
import { db } from './firebase';
import { Employee, SiteSettings } from '../types';
import { handleFirestoreError, OperationType } from './db-service';

export const DEFAULT_ADMIN_USER = 'Alitas';
export const DEFAULT_ADMIN_PASS = 'Alitas245';

const SESSION_STORAGE_KEY = 'elrey_employee_session';

export function normalizeUsername(input: string): string {
  return input.trim();
}

// Session Management via localStorage
export function saveEmployeeSession(emp: Employee | null): void {
  try {
    if (!emp) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(emp));
    }
  } catch (e) {
    console.error('Error saving session:', e);
  }
}

export function getStoredEmployeeSession(): Employee | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Employee;
  } catch (e) {
    console.error('Error reading session:', e);
    return null;
  }
}

// Admin Simple Login with credentials ('Alitas' / 'Alitas245' or custom in site settings)
export function loginAdminSimple(
  usernameInput: string, 
  passInput: string, 
  customSettings?: SiteSettings
): Employee {
  const cleanUser = usernameInput.trim();
  const cleanPass = passInput.trim();

  const validUser = customSettings?.employeeUsername || DEFAULT_ADMIN_USER;
  const validPass = customSettings?.employeePassword || DEFAULT_ADMIN_PASS;

  // Accept 'Alitas' / 'Alitas245' or settings or 'admin'
  const matchesUser = 
    cleanUser.toLowerCase() === validUser.toLowerCase() || 
    cleanUser.toLowerCase() === DEFAULT_ADMIN_USER.toLowerCase() ||
    cleanUser.toLowerCase() === 'admin';

  const matchesPass = 
    cleanPass === validPass || 
    cleanPass === DEFAULT_ADMIN_PASS;

  if (matchesUser && matchesPass) {
    const adminEmp: Employee = {
      uid: 'admin_master',
      nombre: 'Administrador General',
      email: validUser,
      pin: '9999',
      rol: 'admin',
      activo: true,
      createdAt: new Date().toISOString()
    };
    saveEmployeeSession(adminEmp);
    return adminEmp;
  }

  throw new Error('Usuario o contraseña de Administrador incorrectos.');
}

// Cashier Login via 4-digit PIN stored in Firestore
export async function loginCashierWithPin(pin: string): Promise<Employee> {
  const cleanPin = pin.trim();
  if (cleanPin.length !== 4) {
    throw new Error('El PIN debe ser de exactamente 4 dígitos.');
  }

  let snap;
  try {
    snap = await getDocs(collection(db, 'employees'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'employees');
    throw error;
  }

  let matchedEmp: Employee | null = null;

  snap.forEach((docSnap) => {
    const emp = { ...docSnap.data(), uid: docSnap.id } as Employee;
    if (emp.pin === cleanPin && emp.activo) {
      matchedEmp = emp;
    }
  });

  if (!matchedEmp) {
    throw new Error('PIN incorrecto o empleado deshabilitado.');
  }

  saveEmployeeSession(matchedEmp);
  return matchedEmp;
}

// Unified login employee helper (handles Admin login or PIN/employee lookup)
export async function loginEmployee(
  usernameOrUser: string, 
  pass: string, 
  customSettings?: SiteSettings
): Promise<Employee> {
  // First attempt Admin Simple credentials
  try {
    return loginAdminSimple(usernameOrUser, pass, customSettings);
  } catch {
    // Check if input is a 4-digit PIN
    if (/^\d{4}$/.test(usernameOrUser.trim())) {
      return await loginCashierWithPin(usernameOrUser.trim());
    }
    throw new Error('Credenciales incorrectas. Verifique el usuario y contraseña de Administrador o use su PIN de 4 dígitos.');
  }
}

export async function logoutEmployee(): Promise<void> {
  saveEmployeeSession(null);
}

// Subscription helper for employees list in Firestore
export function subscribeToEmployeesList(onUpdate: (employees: Employee[]) => void) {
  return onSnapshot(collection(db, 'employees'), (snapshot) => {
    const list: Employee[] = [];
    snapshot.forEach((docSnap) => {
      list.push({ ...docSnap.data(), uid: docSnap.id } as Employee);
    });
    onUpdate(list);
  }, (error) => {
    handleFirestoreError(error, OperationType.LIST, 'employees');
  });
}

// Create or update employee doc in Firestore
export async function createEmployeeAccount(
  emailOrUser: string,
  _pass: string,
  nombre: string,
  rol: 'cajero' | 'admin' = 'cajero',
  pin: string = '1234',
  activo: boolean = true
): Promise<void> {
  const uid = `emp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const newEmployee: Employee = {
    uid,
    nombre: nombre.trim(),
    email: emailOrUser.trim() || `${nombre.toLowerCase().replace(/\s+/g, '')}@elreydelossnacks.com`,
    pin: pin.trim() || '1234',
    rol,
    activo,
    createdAt: new Date().toISOString()
  };

  try {
    await setDoc(doc(db, 'employees', uid), newEmployee);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `employees/${uid}`);
  }
}

export async function saveEmployee(data: {
  uid?: string;
  nombre: string;
  pin: string;
  rol: 'cajero' | 'admin';
  activo: boolean;
  email?: string;
}): Promise<void> {
  const docId = data.uid || `emp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const docRef = doc(db, 'employees', docId);
  
  const empData: Employee = {
    uid: docId,
    nombre: data.nombre.trim(),
    email: data.email?.trim() || `${data.nombre.toLowerCase().replace(/\s+/g, '')}@elreydelossnacks.com`,
    pin: data.pin.trim(),
    rol: data.rol,
    activo: data.activo,
    updatedAt: new Date().toISOString()
  };

  if (!data.uid) {
    empData.createdAt = new Date().toISOString();
  }

  try {
    await setDoc(docRef, empData, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `employees/${docId}`);
  }
}

export async function updateEmployeeDoc(uid: string, updates: Partial<Employee>): Promise<void> {
  const docRef = doc(db, 'employees', uid);
  try {
    await setDoc(docRef, { ...updates, updatedAt: new Date().toISOString() }, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `employees/${uid}`);
  }
}

export async function deleteEmployeeDoc(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'employees', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `employees/${uid}`);
  }
}
