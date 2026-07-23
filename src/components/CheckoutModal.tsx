import React, { useState } from 'react';
import { ArrowLeft, MapPin, Store, Bike, Send, CreditCard, Landmark, Banknote, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Order, OrderItem } from '../types';

interface CheckoutModalProps {
  isOpen: boolean;
  cartItems: OrderItem[];
  direccionLocal: string;
  whatsappNumber: string;
  costoEnvio: number;
  onClose: () => void;
  onSubmitOrder: (orderData: {
    name: string;
    phone: string;
    deliveryType: 'recoger' | 'domicilio';
    address: string;
    paymentMethod: 'efectivo' | 'transferencia' | 'tarjeta';
    cashAmount?: number;
  }) => void | Promise<void>;
}

export default function CheckoutModal({
  isOpen,
  cartItems,
  direccionLocal,
  whatsappNumber,
  costoEnvio,
  onClose,
  onSubmitOrder
}: CheckoutModalProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [deliveryType, setDeliveryType] = useState<'recoger' | 'domicilio'>('recoger');
  const [address, setAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'efectivo' | 'transferencia' | 'tarjeta'>('efectivo');
  const [cashAmount, setCashAmount] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; phone?: string; address?: string; cashAmount?: string }>({});

  const totalProducts = cartItems.reduce((sum, item) => sum + item.totalPrice, 0);
  const totalPayable = totalProducts + (deliveryType === 'domicilio' ? costoEnvio : 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const newErrors: { name?: string; phone?: string; address?: string; cashAmount?: string } = {};
    if (!name.trim()) newErrors.name = 'Por favor ingresa tu nombre completo.';
    if (!phone.trim()) newErrors.phone = 'Por favor ingresa un teléfono de contacto.';
    if (deliveryType === 'domicilio' && !address.trim()) newErrors.address = 'La dirección de entrega es requerida.';
    if (paymentMethod === 'efectivo' && cashAmount) {
      const amt = parseFloat(cashAmount);
      if (isNaN(amt) || amt < totalPayable) {
        newErrors.cashAmount = `El monto ($${isNaN(amt) ? 0 : amt}) debe ser igual o mayor al total ($${totalPayable}).`;
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }
    setErrors({});

    try {
      setIsSubmitting(true);
      await onSubmitOrder({
        name: name.trim(),
        phone: phone.trim(),
        deliveryType,
        address: deliveryType === 'domicilio' ? address.trim() : '',
        paymentMethod,
        cashAmount: paymentMethod === 'efectivo' && cashAmount ? parseFloat(cashAmount) : undefined
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[90] flex justify-center items-center p-2 sm:p-4">
          {/* Backdrop */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/90 backdrop-blur-xl transition-opacity"
          />
          
          {/* Form container */}
          <motion.div 
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 30 }}
            className="bg-brand-card w-full max-w-xl rounded-[1.5rem] sm:rounded-[2rem] shadow-2xl relative z-10 max-h-[95dvh] flex flex-col border border-white/10 overflow-hidden"
          >
            {/* Header */}
            <div className="bg-brand-dark p-4 sm:p-6 border-b border-white/10 flex justify-between items-center flex-shrink-0">
              <h2 className="text-xl sm:text-2xl font-display font-black text-white">
                <span className="text-brand-primary">🏁</span> Finalizar Pedido
              </h2>
              <button 
                onClick={onClose} 
                className="text-gray-400 hover:text-white px-3 py-1.5 rounded-full bg-white/5 text-xs sm:text-sm font-semibold transition active:scale-95 flex items-center cursor-pointer"
              >
                <ArrowLeft size={14} className="mr-1 sm:mr-2" /> Volver
              </button>
            </div>
            
            {/* Scrollable form body */}
            <div className="p-5 sm:p-8 overflow-y-auto overscroll-contain flex-grow no-scrollbar">
              <form onSubmit={handleSubmit}>
                
                {/* 1. Datos Personales */}
                <h3 className="text-brand-primary text-xs sm:text-sm font-bold tracking-widest uppercase mb-3 sm:mb-4">
                  Tus Datos
                </h3>
                <div className="space-y-4 sm:space-y-5 mb-6 sm:mb-8">
                  <div>
                    <input 
                      type="text" 
                      required 
                      value={name}
                      onChange={(e) => { setName(e.target.value); setErrors(prev => ({ ...prev, name: undefined })); }}
                      className={`w-full bg-brand-dark border ${errors.name ? 'border-red-500' : 'border-white/10'} rounded-xl px-4 py-3 sm:px-5 sm:py-4 text-sm sm:text-base text-white placeholder-gray-500 focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition`} 
                      placeholder="Tu Nombre Completo"
                    />
                    {errors.name && <p className="text-red-400 text-xs mt-1 font-semibold">{errors.name}</p>}
                  </div>
                  <div>
                    <input 
                      type="tel" 
                      required 
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value); setErrors(prev => ({ ...prev, phone: undefined })); }}
                      className={`w-full bg-brand-dark border ${errors.phone ? 'border-red-500' : 'border-white/10'} rounded-xl px-4 py-3 sm:px-5 sm:py-4 text-sm sm:text-base text-white placeholder-gray-500 focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition`} 
                      placeholder="Tu Teléfono / WhatsApp"
                    />
                    {errors.phone && <p className="text-red-400 text-xs mt-1 font-semibold">{errors.phone}</p>}
                  </div>
                </div>
                
                {/* 2. Logística de entrega */}
                <h3 className="text-brand-primary text-xs sm:text-sm font-bold tracking-widest uppercase mb-3 sm:mb-4">
                  Logística
                </h3>
                <div className="mb-6 sm:mb-8">
                  <div className="grid grid-cols-2 gap-3 sm:gap-4">
                    {/* Recoger en local */}
                    <label className="cursor-pointer">
                      <input 
                        type="radio" 
                        name="delivery-type" 
                        value="recoger" 
                        checked={deliveryType === 'recoger'}
                        onChange={() => setDeliveryType('recoger')}
                        className="peer sr-only" 
                      />
                      <div className="rounded-xl border border-white/10 bg-brand-dark px-2 py-4 sm:px-4 sm:py-5 text-center hover:bg-white/5 peer-checked:border-brand-primary peer-checked:bg-brand-primary/10 transition h-full flex flex-col justify-center items-center">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 bg-brand-card rounded-full flex items-center justify-center mb-2">
                          <Store size={18} className="text-brand-primary" />
                        </div>
                        <span className="text-xs sm:text-sm font-bold text-white">Pasar a Recoger</span>
                      </div>
                    </label>

                    {/* Envío a domicilio */}
                    <label className="cursor-pointer">
                      <input 
                        type="radio" 
                        name="delivery-type" 
                        value="domicilio" 
                        checked={deliveryType === 'domicilio'}
                        onChange={() => setDeliveryType('domicilio')}
                        className="peer sr-only" 
                      />
                      <div className="rounded-xl border border-white/10 bg-brand-dark px-2 py-4 sm:px-4 sm:py-5 text-center hover:bg-white/5 peer-checked:border-brand-primary peer-checked:bg-brand-primary/10 transition h-full flex flex-col justify-center items-center">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 bg-brand-card rounded-full flex items-center justify-center mb-2">
                          <Bike size={18} className="text-brand-primary" />
                        </div>
                        <span className="text-xs sm:text-sm font-bold text-white">Envío a Domicilio</span>
                      </div>
                    </label>
                  </div>

                  {/* Local directions reminder */}
                  {deliveryType === 'recoger' && (
                    <div className="mt-3 sm:mt-4 p-3 sm:p-4 bg-brand-primary/5 border border-brand-primary/20 rounded-xl flex items-start gap-2 sm:gap-3">
                      <MapPin size={18} className="text-brand-primary mt-0.5 sm:mt-1 flex-shrink-0" />
                      <div>
                        <p className="text-xs sm:text-sm text-brand-primary font-bold mb-1">Te esperamos en:</p>
                        <p className="text-[10px] sm:text-xs text-gray-300 leading-relaxed">
                          {direccionLocal || 'Calle Cama de Piedra 34, Benito Juárez, 57000 Cdad. Nezahualcóyotl, Méx.'}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Address input */}
                  {deliveryType === 'domicilio' && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="mt-3 sm:mt-4"
                    >
                      <textarea 
                        required
                        value={address}
                        onChange={(e) => { setAddress(e.target.value); setErrors(prev => ({ ...prev, address: undefined })); }}
                        rows={3} 
                        className={`w-full bg-brand-dark border ${errors.address ? 'border-red-500' : 'border-white/10'} rounded-xl px-4 py-3 sm:px-5 sm:py-4 text-sm sm:text-base text-white placeholder-gray-500 focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition resize-none`} 
                        placeholder="Ingresa tu dirección completa (Calle, Número, Colonia y referencias claras)..."
                      />
                      {errors.address && <p className="text-red-400 text-xs mt-1 font-semibold">{errors.address}</p>}
                    </motion.div>
                  )}
                </div>

                {/* 3. Método de pago */}
                <h3 className="text-brand-primary text-xs sm:text-sm font-bold tracking-widest uppercase mb-3 sm:mb-4">
                  Pago
                </h3>
                <div className="mb-6 sm:mb-8">
                  <div className="relative">
                    <select 
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as any)}
                      className="w-full bg-brand-dark border border-white/10 rounded-xl px-4 py-3 sm:px-5 sm:py-4 text-sm sm:text-base text-white focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition cursor-pointer font-medium appearance-none"
                    >
                      <option value="efectivo">💵 Efectivo al recibir</option>
                      <option value="transferencia">📱 Transferencia / SPEI</option>
                      <option value="tarjeta">💳 Tarjeta (Terminal en entrega)</option>
                    </select>
                  </div>

                  {/* Cash Change Input */}
                  {paymentMethod === 'efectivo' && (
                    <motion.div 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="mt-3 sm:mt-4"
                    >
                      <label className="block text-gray-400 text-[10px] sm:text-xs font-semibold mb-1.5 sm:mb-2">
                        Para llevarte el cambio exacto:
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 sm:pl-4 flex items-center pointer-events-none">
                          <span className="text-brand-primary font-bold text-sm sm:text-base">$</span>
                        </div>
                        <input 
                          type="number" 
                          min={totalPayable}
                          value={cashAmount}
                          onChange={(e) => { setCashAmount(e.target.value); setErrors(prev => ({ ...prev, cashAmount: undefined })); }}
                          className={`w-full bg-brand-dark border ${errors.cashAmount ? 'border-red-500' : 'border-white/10'} rounded-xl pl-7 pr-4 py-3 sm:pl-8 sm:pr-5 sm:py-4 text-sm sm:text-base text-white placeholder-gray-500 focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition`} 
                          placeholder="¿Con cuánto vas a pagar? (Ej. 500)"
                        />
                      </div>
                      {errors.cashAmount && <p className="text-red-400 text-xs mt-1 font-semibold">{errors.cashAmount}</p>}
                    </motion.div>
                  )}
                </div>

                {/* Pricing Breakdowns */}
                <div className="border-t border-white/5 py-4 mb-6 text-sm text-gray-400 space-y-2">
                  <div className="flex justify-between">
                    <span>Productos:</span>
                    <span>${totalProducts}</span>
                  </div>
                  {deliveryType === 'domicilio' && (
                    <div className="flex justify-between text-brand-primary">
                      <span>Costo de envío:</span>
                      <span>${costoEnvio}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-white font-black text-lg pt-2 border-t border-white/5">
                    <span>Total a pagar:</span>
                    <span className="text-brand-primary">${totalPayable}</span>
                  </div>
                </div>

                {/* Send Button */}
                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="w-full bg-gradient-to-r from-green-500 to-emerald-600 hover:from-green-400 hover:to-emerald-500 text-white font-black py-4 sm:py-5 rounded-xl sm:rounded-2xl transition active:scale-95 shadow-[0_10px_30px_rgba(16,185,129,0.3)] flex justify-center items-center text-base sm:text-lg uppercase tracking-wide group cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw size={18} className="mr-2 sm:mr-3 animate-spin" /> Procesando Pedido...
                    </>
                  ) : (
                    <>
                      <Send size={18} className="mr-2 sm:mr-3 group-hover:scale-110 transition-transform" /> Enviar Pedido
                    </>
                  )}
                </button>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
