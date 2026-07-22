import { initializeApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  getDocs, 
  doc, 
  setDoc, 
  writeBatch 
} from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import config from '../../firebase-applet-config.json';
import { Category, Product, SiteSettings } from '../types';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || config.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || config.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || config.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || config.storageBucket,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || config.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || config.appId,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || config.firestoreDatabaseId
};

const firebaseApp = initializeApp({
  apiKey: firebaseConfig.apiKey,
  authDomain: firebaseConfig.authDomain,
  projectId: firebaseConfig.projectId,
  storageBucket: firebaseConfig.storageBucket,
  messagingSenderId: firebaseConfig.messagingSenderId,
  appId: firebaseConfig.appId
});

export const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId || '(default)');
export const auth = getAuth(firebaseApp);

export const DEFAULT_SETTINGS: SiteSettings = {
  colors: {
    primary: '#F27D26',
    primaryHover: '#D96514',
    bgDark: '#050505',
    bgCard: '#0F0F0F',
    textPrimary: '#ffffff',
    textSecondary: '#a3a3a3',
    borderGlow: 'rgba(242, 125, 38, 0.4)'
  },
  logos: {
    logoUrl: 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg',
    favicon: 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg',
    logoSplash: 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg',
    logoHeader: 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg',
    logoFooter: 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg'
  },
  business: {
    nombre: 'El Rey de los Snacks',
    direccion: 'Calle Cama de Piedra 34, Benito Juárez, 57000 Cdad. Nezahualcóyotl, Méx.',
    mapaIframe: 'https://www.google.com/maps?q=Calle+Cama+de+Piedra+34,+Benito+Juárez,+57000+Cdad.+Nezahualcóyotl,+Méx.,+Mexico&output=embed',
    whatsapp: '5215618008949',
    telefono: '+52 1 56 1800 8949',
    correo: 'contacto@elreydelossnacks.com',
    facebook: 'https://facebook.com',
    instagram: 'https://instagram.com',
    tiktok: 'https://tiktok.com',
    horario: 'Lunes a Domingo: 2:00 PM - 11:00 PM'
  },
  config: {
    moneda: 'MXN',
    iva: 0,
    costoEnvio: 35,
    pedidoMinimo: 100,
    zonaEntrega: 'Nezahualcóyotl (Área Metropolitana)',
    tiempoEstimado: '30 - 45 min'
  },
  audio: {
    activo: true,
    url: 'https://assets.mixkit.co/music/preview/mixkit-raising-me-higher-34.mp3',
    volumen: 0.5
  },
  animations: {
    activo: true,
    velocidad: 0.5
  },
  seo: {
    titulo: 'El Rey de los Snacks | Premium Experience',
    descripcion: 'El menú digital de snacks más brutal de Neza. Hamburguesas, papas volcán, alitas, crepas y frappés.',
    keywords: 'snacks, hamburguesas, papas volcan, alitas, frappés, crepas, neza, el rey de los snacks, menu digital',
    ogTitle: 'El Rey de los Snacks | Premium Experience',
    ogDescription: 'Pide los mejores snacks a domicilio en Neza. Sabor Supremo, Calidad que se saborea.',
    ogImage: 'https://i.postimg.cc/rw0gcDV3/Whats-App-Image-2026-04-10-at-4-24-45-PM-(1).jpg'
  },
  tables: ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6'],
  employeeUsername: 'empleado',
  employeePassword: 'empleado123'
};

const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-hamburguesas', name: 'Hamburguesas', icon: '🍔', color: '#f59e0b', img: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80', active: true, order: 1 },
  { id: 'cat-papas', name: 'Papas Volcán & Especialidades', icon: '🍟', color: '#ef4444', img: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80', active: true, order: 2 },
  { id: 'cat-tacos', name: 'Tacos', icon: '🌮', color: '#10b981', img: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80', active: true, order: 3 },
  { id: 'cat-snacks', name: 'Snacks & Mixes', icon: '🍖', color: '#8b5cf6', img: 'https://images.unsplash.com/photo-1608039755401-74207cc5e282?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80', active: true, order: 4 },
  { id: 'cat-alitas', name: 'Alitas, Boneless & KeTiras', icon: '🍗', color: '#ec4899', img: 'https://images.unsplash.com/photo-1608039829572-78524f79c4c7?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80', active: true, order: 5 },
  { id: 'cat-postres', name: 'Postres (Crepas)', icon: '🥞', color: '#f43f5e', img: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80', active: true, order: 6 },
  { id: 'cat-bebidas', name: 'Bebidas', icon: '🥤', color: '#06b6d4', img: 'https://images.unsplash.com/photo-1461023058943-070802877ba3?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80', active: true, order: 7 }
];

const DEFAULT_PRODUCTS: Product[] = [
  {
    id: 'h-clasica',
    categoryId: 'cat-hamburguesas',
    name: 'Hamburguesa Clásica',
    desc: 'Pan artesanal, carne 120g, queso manchego, jitomate fresco y lechuga crujiente. Incluye papas a la francesa.',
    price: 85,
    img: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'mas_vendido'],
    status: 'disponible',
    order: 1,
    variants: [],
    extras: [
      { name: 'Extra Carne 120g', price: 25 },
      { name: 'Extra Queso', price: 15 },
      { name: 'Tocino', price: 20 }
    ]
  },
  {
    id: 'h-doble',
    categoryId: 'cat-hamburguesas',
    name: 'Hamburguesa Doble',
    desc: 'Pan artesanal, doble carne de 120g, jamón, quesillo derretido, tomate y lechuga. Incluye papas.',
    price: 110,
    img: 'https://images.unsplash.com/photo-1594212202863-41c303f2187f?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'mas_vendido'],
    status: 'disponible',
    order: 2,
    variants: [],
    extras: [
      { name: 'Extra Queso', price: 15 },
      { name: 'Tocino', price: 20 }
    ]
  },
  {
    id: 'h-hawaiana',
    categoryId: 'cat-hamburguesas',
    name: 'Hawaiana Perrona',
    desc: 'Carne 120g, rodaja de piña dulce, lechuga, aderezos de la casa, jamón y quesillo. Incluye papas.',
    price: 95,
    img: 'https://images.unsplash.com/photo-1553979459-d2229ba7433b?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible'],
    status: 'disponible',
    order: 3,
    variants: [],
    extras: [
      { name: 'Extra Queso', price: 15 }
    ]
  },
  {
    id: 'h-bbq',
    categoryId: 'cat-hamburguesas',
    name: 'BBQ Chicken',
    desc: 'Pechuga 120gr bañada en BBQ (o salsa a elegir), lechuga, aderezos, jamón y quesillo. Incluye papas.',
    price: 95,
    img: 'https://images.unsplash.com/photo-1615719413546-198b25453f85?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'nuevo'],
    status: 'disponible',
    order: 4,
    variants: [],
    extras: [
      { name: 'Salsa BBQ', price: 0 },
      { name: 'Salsa Buffalo', price: 0 },
      { name: 'Mango Habanero', price: 0 }
    ]
  },
  {
    id: 'p-volcan-chis',
    categoryId: 'cat-papas',
    name: 'Papa Volcán c/ Chistorra',
    desc: 'Papa preparada con especies y queso manchego coronada con jugosa chistorra.',
    price: 80,
    img: 'https://images.unsplash.com/photo-1541592106381-b31e9677c0e5?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible'],
    status: 'disponible',
    order: 1,
    variants: [],
    extras: []
  },
  {
    id: 'p-volcan-arra',
    categoryId: 'cat-papas',
    name: 'Papa Volcán c/ Arrachera',
    desc: 'Papa preparada con especies y queso manchego coronada con arrachera asada.',
    price: 90,
    img: 'https://images.unsplash.com/photo-1518977676601-b53f82aba655?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'favorito'],
    status: 'disponible',
    order: 2,
    variants: [],
    extras: []
  },
  {
    id: 'p-volcan-pica',
    categoryId: 'cat-papas',
    name: 'Papa Volcán c/ Picaña',
    desc: 'Papa preparada con especies y queso manchego coronada con deliciosa picaña.',
    price: 90,
    img: 'https://images.unsplash.com/photo-1594041680534-e8c8cdebd659?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'favorito'],
    status: 'disponible',
    order: 3,
    variants: [],
    extras: []
  },
  {
    id: 'p-volcan-mix',
    categoryId: 'cat-papas',
    name: 'Papa Volcán Súper Mixta',
    desc: 'La reina. Papa preparada con especies, queso manchego y mezcla de 3 carnes.',
    price: 120,
    img: 'https://images.unsplash.com/photo-1628191137573-dee64e727614?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'mas_vendido', 'favorito'],
    status: 'disponible',
    order: 4,
    variants: [],
    extras: []
  },
  {
    id: 'p-papas-rey',
    categoryId: 'cat-papas',
    name: 'Papas del Rey',
    desc: 'Papas a la francesa bañadas en salsa BBQ de la casa, trozos de pechuga y guacamole.',
    price: 140,
    img: 'https://images.unsplash.com/photo-1598514982205-f36b96d1e8dd?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'favorito'],
    status: 'disponible',
    order: 5,
    variants: [],
    extras: []
  },
  {
    id: 'p-suapapas',
    categoryId: 'cat-papas',
    name: 'Suapapas',
    desc: 'Papas a la francesa con aderezos y 1 carne a elegir.',
    price: 140,
    img: 'https://images.unsplash.com/photo-1518013431117-eb1465fa5752?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible'],
    status: 'disponible',
    order: 6,
    variants: [
      { name: 'De Suadero', price: 140 },
      { name: 'De Pastor', price: 140 },
      { name: 'Campechanas', price: 140 }
    ],
    extras: []
  },
  {
    id: 'p-papizza',
    categoryId: 'cat-papas',
    name: 'Papizza',
    desc: 'Papas a la francesa bañadas, queso, catsup, valentina, longaniza, salchicha, queso manchego y pepperoni.',
    price: 130,
    img: 'https://images.unsplash.com/photo-1576107232684-1279f390859f?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'nuevo'],
    status: 'disponible',
    order: 7,
    variants: [
      { name: 'Chicas', price: 130 },
      { name: 'Grandes', price: 150 }
    ],
    extras: []
  },
  {
    id: 'p-salchipapas',
    categoryId: 'cat-papas',
    name: 'Salchipapas',
    desc: 'Clásicas papas y salchichas preparadas en forma de pulpo.',
    price: 75,
    img: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible'],
    status: 'disponible',
    order: 8,
    variants: [],
    extras: []
  },
  {
    id: 't-tacos',
    categoryId: 'cat-tacos',
    name: 'Tacos Urbanos',
    desc: 'Tacos con tortilla caliente y la carne de tu elección.',
    price: 30,
    img: 'https://images.unsplash.com/photo-1551504734-5ee1c4a1479b?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible'],
    status: 'disponible',
    order: 1,
    variants: [
      { name: 'Arrachera (Sin queso)', price: 30 },
      { name: 'Arrachera (Con queso)', price: 40 },
      { name: 'Carne Enchilada (Sin queso)', price: 30 },
      { name: 'Carne Enchilada (Con queso)', price: 40 },
      { name: 'Chistorra (Sin queso)', price: 30 },
      { name: 'Chistorra (Con queso)', price: 40 },
      { name: 'Pechuga (Sin queso)', price: 30 },
      { name: 'Pechuga (Con queso)', price: 40 },
      { name: 'Picaña (Sin queso)', price: 30 },
      { name: 'Picaña (Con queso)', price: 40 }
    ],
    extras: []
  },
  {
    id: 's-porkbelly',
    categoryId: 'cat-snacks',
    name: 'Porkbelly',
    desc: 'Panceta de puerco frita hecha chicharrón con fresco guacamole.',
    price: 150,
    img: 'https://images.unsplash.com/photo-1608039755401-74207cc5e282?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'mas_vendido'],
    status: 'disponible',
    order: 1,
    variants: [
      { name: 'Solo', price: 150 },
      { name: 'Con Papas', price: 165 }
    ],
    extras: []
  },
  {
    id: 's-costillas',
    categoryId: 'cat-snacks',
    name: 'Costillas BBQ',
    desc: 'Exquisitas costillas de cerdo bañadas y horneadas a la perfección.',
    price: 110,
    img: 'https://images.unsplash.com/photo-1544025162-8111f4a7a0eb?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'favorito'],
    status: 'disponible',
    order: 2,
    variants: [
      { name: '4 Costillas', price: 110 },
      { name: '4 Costillas con papas', price: 130 },
      { name: '1 Kg de Costillas', price: 290 }
    ],
    extras: []
  },
  {
    id: 's-mix-chiken',
    categoryId: 'cat-snacks',
    name: 'Mix Chicken Ribs',
    desc: 'El mega combo: Costillas 300gr, Ketiras 300gr, Alas 300gr y Papas a la francesa.',
    price: 315,
    img: 'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'mas_vendido'],
    status: 'disponible',
    order: 3,
    variants: [],
    extras: []
  },
  {
    id: 'a-alitas',
    categoryId: 'cat-alitas',
    name: 'Alitas (2 Salsas a elegir)',
    desc: 'Crujientes alitas bañadas en tus 2 salsas favoritas. Incluyen orden de papas a la francesa.',
    price: 90,
    img: 'https://images.unsplash.com/photo-1608039829572-78524f79c4c7?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'mas_vendido'],
    status: 'disponible',
    order: 1,
    variants: [
      { name: '6 Alitas + Papas', price: 90 },
      { name: '13 Alitas + Papas', price: 160 },
      { name: '18 Alitas + Papas', price: 240 },
      { name: '25 Alitas + Papas', price: 300 },
      { name: '30 Alitas + Papas', price: 350 }
    ],
    extras: [
      { name: 'Salsa BBQ', price: 0 },
      { name: 'Salsa Buffalo', price: 0 },
      { name: 'Mango Habanero', price: 0 },
      { name: 'Aderezo Ranch y Salsa Extra', price: 15 },
      { name: 'Aderezo Blue Cheese y Guacamole', price: 20 }
    ]
  },
  {
    id: 'c-crepa',
    categoryId: 'cat-postres',
    name: 'Crepas Dulces',
    desc: 'Elige tus bases: Nutella, Queso Philadelphia, Cajeta o Mermelada. Frutas: Fresa, Durazno, Plátano.',
    price: 50,
    img: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible'],
    status: 'disponible',
    order: 1,
    variants: [
      { name: 'Sencilla (1 Base)', price: 50 },
      { name: 'Clásica (1 Base + 1 Fruta)', price: 75 },
      { name: 'Suprema (1 Base + 1 Fruta + Topping)', price: 90 }
    ],
    extras: [
      { name: 'Base Extra', price: 15 },
      { name: 'Fruta Extra', price: 15 },
      { name: 'Topping Galleta Oreo', price: 15 },
      { name: 'Topping Nuez', price: 15 },
      { name: 'Bola de Helado', price: 20 }
    ]
  },
  {
    id: 'b-frappe-1',
    categoryId: 'cat-bebidas',
    name: 'Frappés Clásicos',
    desc: 'Hielo triturado a la perfección con sabores irresistibles.',
    price: 60,
    img: 'https://images.unsplash.com/photo-1461023058943-070802877ba3?ixlib=rb-1.2.1&auto=format&fit=crop&w=800&q=80',
    gallery: [],
    tags: ['disponible', 'favorito'],
    status: 'disponible',
    order: 1,
    variants: [
      { name: 'Capuchino', price: 60 },
      { name: 'Mocka', price: 60 },
      { name: 'Galleta Oreo', price: 60 },
      { name: 'Fresas con crema', price: 60 }
    ],
    extras: []
  }
];

export async function seedDatabaseIfNeeded() {
  try {
    const settingsCol = collection(db, 'settings');
    const settingsSnap = await getDocs(settingsCol);
    
    if (settingsSnap.empty) {
      console.log('Seeding settings...');
      await setDoc(doc(db, 'settings', 'site'), DEFAULT_SETTINGS);
      
      console.log('Seeding categories...');
      for (const cat of DEFAULT_CATEGORIES) {
        await setDoc(doc(db, 'categories', cat.id), cat);
      }
      
      console.log('Seeding products...');
      for (const prod of DEFAULT_PRODUCTS) {
        await setDoc(doc(db, 'products', prod.id), prod);
      }
      
      console.log('Database seeding completed successfully!');
    } else {
      console.log('Database already has settings configured.');
    }
  } catch (error: any) {
    if (error?.code === 'permission-denied') {
      console.log('Client is unauthenticated; skipping database seeding/updates.');
    } else {
      console.error('Error seeding database:', error);
    }
  }
}
