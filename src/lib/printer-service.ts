export interface PrinterConfig {
  autoPrint: boolean;
  paperWidth: '58mm' | '80mm';
  connectionType: 'browser' | 'webusb' | 'webbluetooth' | 'pdf';
  deviceName?: string;
}

const PRINTER_CONFIG_KEY = 'elreydelossnacks_printer_config';

export function getPrinterConfig(): PrinterConfig {
  try {
    const saved = localStorage.getItem(PRINTER_CONFIG_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {}
  return {
    autoPrint: true,
    paperWidth: '80mm',
    connectionType: 'browser'
  };
}

export function savePrinterConfig(config: PrinterConfig): void {
  localStorage.setItem(PRINTER_CONFIG_KEY, JSON.stringify(config));
}

export async function printReceipt(orderData: {
  id: string;
  date: string;
  time: string;
  customerName?: string;
  orderType?: string;
  tableName?: string;
  items: Array<{ name: string; qty: number; price: number; total?: number; selectedVariant?: { name: string }; selectedExtras?: { name: string }[] }>;
  totalPrice: number;
  paymentMethod?: string;
  cashGiven?: number;
  change?: number;
  businessName?: string;
  businessAddress?: string;
  businessPhone?: string;
}): Promise<boolean> {
  const config = getPrinterConfig();

  const businessName = orderData.businessName || 'EL REY DE LOS SNACKS';
  const businessAddress = orderData.businessAddress || 'Neza, Cdad. Nezahualcóyotl';
  const is80 = config.paperWidth === '80mm';
  const widthPx = is80 ? '280px' : '210px';

  const itemsHtml = orderData.items.map(item => `
    <div style="display:flex; justify-content:space-between; margin-top: 3px; font-weight: bold;">
      <span>${item.qty}x ${item.name}</span>
      <span>$${(item.total || item.price * item.qty).toFixed(2)}</span>
    </div>
    ${item.selectedVariant ? `<div style="font-size:10px; color:#444; margin-left:8px;">• ${item.selectedVariant.name}</div>` : ''}
    ${item.selectedExtras && item.selectedExtras.length > 0 ? `<div style="font-size:10px; color:#444; margin-left:8px;">+ ${item.selectedExtras.map(e => e.name).join(', ')}</div>` : ''}
  `).join('');

  const printContent = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Ticket #${orderData.id}</title>
        <style>
          @page { size: auto; margin: 0; }
          body { 
            font-family: 'Courier New', Courier, monospace; 
            font-size: 12px; 
            width: ${widthPx}; 
            margin: 0 auto; 
            padding: 10px 4px; 
            color: #000;
            background: #fff;
            line-height: 1.2;
          }
          .text-center { text-align: center; }
          .text-right { text-align: right; }
          .bold { font-weight: bold; }
          .divider { border-top: 1px dashed #000; margin: 6px 0; }
          .title { font-size: 15px; font-weight: bold; text-align: center; margin-bottom: 2px; }
          .subtitle { font-size: 10px; text-align: center; margin-bottom: 6px; }
          .total-box { display:flex; justify-content:space-between; font-size: 14px; font-weight:bold; margin: 6px 0; }
        </style>
      </head>
      <body>
        <div class="title">👑 ${businessName.toUpperCase()} 👑</div>
        <div class="subtitle">${businessAddress}</div>
        <div class="divider"></div>
        <div><b>Folio:</b> #${orderData.id}</div>
        <div><b>Fecha:</b> ${orderData.date} - ${orderData.time}</div>
        ${orderData.tableName ? `<div><b>Mesa / Tab:</b> ${orderData.tableName}</div>` : ''}
        ${orderData.orderType ? `<div><b>Servicio:</b> ${orderData.orderType.toUpperCase()}</div>` : ''}
        ${orderData.customerName ? `<div><b>Cliente:</b> ${orderData.customerName}</div>` : ''}
        <div class="divider"></div>
        ${itemsHtml}
        <div class="divider"></div>
        <div class="total-box">
          <span>TOTAL:</span>
          <span>$${orderData.totalPrice.toFixed(2)} MXN</span>
        </div>
        ${orderData.paymentMethod ? `<div><b>Forma de Pago:</b> ${orderData.paymentMethod.toUpperCase()}</div>` : ''}
        ${orderData.cashGiven ? `<div><b>Efectivo Recibido:</b> $${orderData.cashGiven.toFixed(2)}</div>` : ''}
        ${orderData.change !== undefined && orderData.change > 0 ? `<div><b>Cambio:</b> $${orderData.change.toFixed(2)}</div>` : ''}
        <div class="divider"></div>
        <div class="text-center bold" style="margin-top:8px;">¡GRACIAS POR SU COMPRA!</div>
        <div class="text-center" style="font-size:9px; margin-top:2px;">Sabor Supremo - El Rey de los Snacks</div>
      </body>
    </html>
  `;

  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0px';
    iframe.style.height = '0px';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(printContent);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (e) {
          console.warn('Iframe print failed:', e);
        } finally {
          setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
          }, 2000);
        }
      }, 250);
      return true;
    }
  } catch (err) {
    console.error('Print service error:', err);
  }
  return false;
}
