import { MapPin, Phone } from 'lucide-react';

interface LocationSectionProps {
  direccion: string;
  whatsapp: string;
  telefono: string;
  mapaIframe: string;
}

export default function LocationSection({ direccion, whatsapp, telefono, mapaIframe }: LocationSectionProps) {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 mb-20">
      <div className="glass-card rounded-[2rem] p-6 sm:p-10 overflow-hidden relative">
        <div className="absolute inset-0 bg-brand-primary/5 pointer-events-none" />
        
        <div className="relative z-10 text-center mb-8">
          <h2 className="text-3xl font-display font-black text-white uppercase tracking-widest flex items-center justify-center gap-3">
            <MapPin size={24} className="text-brand-primary animate-bounce" /> Nuestra Casa
          </h2>
          <p className="text-gray-400 text-sm mt-2">Pasa por tu pedido y conoce donde surge la magia.</p>
        </div>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-center relative z-10">
          <div className="lg:col-span-1 space-y-6 text-center lg:text-left">
            <div className="bg-brand-dark/50 border border-white/10 rounded-2xl p-5 backdrop-blur-sm">
              <MapPin size={28} className="text-brand-primary mb-3 mx-auto lg:mx-0" />
              <h3 className="text-white font-bold mb-1">Dirección Oficial</h3>
              <p className="text-sm text-gray-400 leading-relaxed">
                {direccion || 'Calle Cama de Piedra 34, Benito Juárez,\n57000 Cdad. Nezahualcóyotl, Méx.'}
              </p>
            </div>
            
            <div className="bg-brand-dark/50 border border-white/10 rounded-2xl p-5 backdrop-blur-sm">
              <Phone size={28} className="text-brand-primary mb-3 mx-auto lg:mx-0" />
              <h3 className="text-white font-bold mb-1">Contacto Directo</h3>
              <p className="text-sm text-gray-400">
                {telefono || '+52 1 56 1800 8949'}
              </p>
              {whatsapp && (
                <p className="text-xs text-emerald-500 mt-2 font-semibold">
                  WhatsApp Activo para pedidos
                </p>
              )}
            </div>
          </div>
          
          <div className="lg:col-span-2 h-64 sm:h-80 w-full rounded-2xl overflow-hidden border border-white/10 shadow-2xl relative group">
            {/* Interactive embedded Google Map with custom styling */}
            <iframe 
              src={mapaIframe || "https://www.google.com/maps?q=Calle+Cama+de+Piedra+34,+Benito+Juárez,+57000+Cdad.+Nezahualcóyotl,+Méx.,+Mexico&output=embed"} 
              width="100%" 
              height="100%" 
              style={{ border: 0 }} 
              allowFullScreen={true} 
              loading="lazy" 
              referrerPolicy="no-referrer"
              className="grayscale opacity-80 group-hover:grayscale-0 group-hover:opacity-100 transition duration-500"
            />
            <div className="absolute inset-0 border-2 border-brand-primary/20 pointer-events-none rounded-2xl" />
          </div>
        </div>
      </div>
    </section>
  );
}
