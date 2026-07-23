export interface PrinterConfig {
  autoPrint: boolean;
  paperWidth: '58mm' | '80mm';
  connectionType: 'browser' | 'webusb' | 'webbluetooth' | 'pdf';
  deviceName?: string;
  usbVendorId?: number;
  usbProductId?: number;
}

export interface OrderDataForPrint {
  id: string;
  date: string;
  time: string;
  customerName?: string;
  orderType?: string;
  tableName?: string;
  items: Array<{
    name: string;
    qty: number;
    price: number;
    total?: number;
    selectedVariant?: { name: string };
    selectedExtras?: { name: string }[];
  }>;
  totalPrice: number;
  paymentMethod?: string;
  cashGiven?: number;
  change?: number;
  businessName?: string;
  businessAddress?: string;
  businessPhone?: string;
}

const PRINTER_CONFIG_KEY = 'elreydelossnacks_printer_config';

export function getPrinterConfig(): PrinterConfig {
  try {
    const saved = localStorage.getItem(PRINTER_CONFIG_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.warn('Error reading printer config:', e);
  }
  return {
    autoPrint: true,
    paperWidth: '80mm',
    connectionType: 'browser'
  };
}

export function savePrinterConfig(config: PrinterConfig): void {
  try {
    localStorage.setItem(PRINTER_CONFIG_KEY, JSON.stringify(config));
  } catch (e) {
    console.error('Error saving printer config:', e);
  }
}

// Generate ESC/POS command array for thermal receipt printers
export function generateEscPosReceipt(orderData: OrderDataForPrint, paperWidth: '58mm' | '80mm'): Uint8Array {
  const encoder = new TextEncoder();
  const bytes: number[] = [];

  const addStr = (str: string) => {
    const encoded = encoder.encode(str);
    for (let i = 0; i < encoded.length; i++) {
      bytes.push(encoded[i]);
    }
  };

  const addBytes = (...arr: number[]) => {
    bytes.push(...arr);
  };

  const lineLen = paperWidth === '80mm' ? 42 : 32;
  const divider = '-'.repeat(lineLen) + '\n';
  const businessName = (orderData.businessName || 'EL REY DE LOS SNACKS').toUpperCase();
  const businessAddress = orderData.businessAddress || 'Neza, Cdad. Nezahualcoyotl';

  // ESC @ - Initialize printer
  addBytes(0x1B, 0x40);

  // Center alignment
  addBytes(0x1B, 0x61, 0x01);
  // Bold ON, Double height & width
  addBytes(0x1B, 0x45, 0x01, 0x1D, 0x21, 0x11);
  addStr(`${businessName}\n`);
  // Double size OFF
  addBytes(0x1D, 0x21, 0x00);
  addStr(`${businessAddress}\n`);
  if (orderData.businessPhone) {
    addStr(`Tel: ${orderData.businessPhone}\n`);
  }
  // Bold OFF
  addBytes(0x1B, 0x45, 0x00);

  addStr(divider);

  // Left alignment
  addBytes(0x1B, 0x61, 0x00);
  addStr(`Folio: #${orderData.id}\n`);
  addStr(`Fecha: ${orderData.date} - ${orderData.time}\n`);
  if (orderData.tableName) addStr(`Mesa/Tab: ${orderData.tableName}\n`);
  if (orderData.orderType) addStr(`Servicio: ${orderData.orderType.toUpperCase()}\n`);
  if (orderData.customerName) addStr(`Cliente: ${orderData.customerName}\n`);

  addStr(divider);

  orderData.items.forEach(item => {
    const qtyName = `${item.qty}x ${item.name}`;
    const totalVal = (item.total || item.price * item.qty).toFixed(2);
    const totalStr = `$${totalVal}`;
    const spaceCount = Math.max(1, lineLen - qtyName.length - totalStr.length);
    addStr(`${qtyName}${' '.repeat(spaceCount)}${totalStr}\n`);
    if (item.selectedVariant) {
      addStr(`  * ${item.selectedVariant.name}\n`);
    }
    if (item.selectedExtras && item.selectedExtras.length > 0) {
      addStr(`  + ${item.selectedExtras.map(e => e.name).join(', ')}\n`);
    }
  });

  addStr(divider);

  // Bold Total
  addBytes(0x1B, 0x45, 0x01);
  const totalLabel = 'TOTAL:';
  const totalValue = `$${orderData.totalPrice.toFixed(2)}`;
  const spaceTotal = Math.max(1, lineLen - totalLabel.length - totalValue.length);
  addStr(`${totalLabel}${' '.repeat(spaceTotal)}${totalValue}\n`);
  addBytes(0x1B, 0x45, 0x00);

  if (orderData.paymentMethod) addStr(`Forma de Pago: ${orderData.paymentMethod.toUpperCase()}\n`);
  if (orderData.cashGiven !== undefined) addStr(`Efectivo: $${orderData.cashGiven.toFixed(2)}\n`);
  if (orderData.change !== undefined && orderData.change > 0) addStr(`Cambio: $${orderData.change.toFixed(2)}\n`);

  addStr(divider);

  // Center alignment
  addBytes(0x1B, 0x61, 0x01);
  addBytes(0x1B, 0x45, 0x01);
  addStr(`!GRACIAS POR SU COMPRA!\n`);
  addBytes(0x1B, 0x45, 0x00);
  addStr(`Sabor Supremo - El Rey de los Snacks\n\n\n\n`);

  // Paper cut command: GS V 66 0
  addBytes(0x1D, 0x56, 0x42, 0x00);

  return new Uint8Array(bytes);
}

export async function connectUSBPrinter(): Promise<{ success: boolean; deviceName?: string; message?: string }> {
  if (!('usb' in navigator)) {
    return { success: false, message: 'WebUSB no está soportado en este navegador.' };
  }
  try {
    const device = await (navigator as any).usb.requestDevice({ filters: [] });
    if (device) {
      const name = device.productName || 'Impresora USB Térmica';
      const config = getPrinterConfig();
      config.deviceName = name;
      config.usbVendorId = device.vendorId;
      config.usbProductId = device.productId;
      config.connectionType = 'webusb';
      savePrinterConfig(config);
      return { success: true, deviceName: name };
    }
  } catch (err: any) {
    if (err?.name === 'NotFoundError') {
      return { success: false, message: 'Selección cancelada por el usuario.' };
    }
    return { success: false, message: err?.message || 'Error al conectar impresora USB.' };
  }
  return { success: false, message: 'No se seleccionó dispositivo.' };
}

export async function sendUSBReceipt(escPosData: Uint8Array, config: PrinterConfig): Promise<boolean> {
  if (!('usb' in navigator)) {
    throw new Error('WebUSB no soportado');
  }
  const usb = (navigator as any).usb;
  const devices = await usb.getDevices();
  let device = devices.find((d: any) => d.vendorId === config.usbVendorId && d.productId === config.usbProductId) || devices[0];

  if (!device) {
    throw new Error('No hay impresora USB conectada.');
  }

  if (!device.opened) {
    await device.open();
  }

  if (device.configuration === null) {
    await device.selectConfiguration(1);
  }

  const iface = device.configuration?.interfaces[0];
  if (!iface) {
    throw new Error('No se encontró interfaz en la impresora USB.');
  }

  try {
    await device.claimInterface(iface.interfaceNumber);
  } catch (e) {
    // Already claimed
  }

  const endpoint = iface.alternate.endpoints.find((e: any) => e.direction === 'out');
  if (!endpoint) {
    throw new Error('Endpoint de salida no encontrado en la impresora USB.');
  }

  await device.transferOut(endpoint.endpointNumber, escPosData);
  return true;
}

export async function connectBluetoothPrinter(): Promise<{ success: boolean; deviceName?: string; message?: string }> {
  if (!('bluetooth' in navigator)) {
    return { success: false, message: 'WebBluetooth no está soportado en este navegador.' };
  }
  try {
    const THERMAL_UUID = '000018f0-0000-1000-8000-00805f9b34fb';
    const device = await (navigator as any).bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: [THERMAL_UUID, '0000e025-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '00001101-0000-1000-8000-00805f9b34fb']
    });

    if (device) {
      const name = device.name || 'Impresora Bluetooth Térmica';
      const config = getPrinterConfig();
      config.deviceName = name;
      config.connectionType = 'webbluetooth';
      savePrinterConfig(config);
      return { success: true, deviceName: name };
    }
  } catch (err: any) {
    if (err?.name === 'NotFoundError') {
      return { success: false, message: 'Selección de Bluetooth cancelada.' };
    }
    return { success: false, message: err?.message || 'Error al conectar impresora Bluetooth.' };
  }
  return { success: false, message: 'No se seleccionó dispositivo.' };
}

export async function sendBluetoothReceipt(escPosData: Uint8Array): Promise<boolean> {
  if (!('bluetooth' in navigator)) {
    throw new Error('WebBluetooth no soportado');
  }
  const bluetooth = (navigator as any).bluetooth;
  const THERMAL_UUID = '000018f0-0000-1000-8000-00805f9b34fb';

  const device = await bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [THERMAL_UUID, '0000e025-0000-1000-8000-00805f9b34fb', '49535343-fe7d-4ae5-8fa9-9fafd205e455', '00001101-0000-1000-8000-00805f9b34fb']
  });

  if (!device.gatt) {
    throw new Error('No hay servidor GATT disponible en la impresora Bluetooth');
  }

  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();
  if (!services || services.length === 0) {
    throw new Error('No se encontraron servicios Bluetooth en la impresora');
  }

  let writeChar: any = null;
  for (const service of services) {
    const chars = await service.getCharacteristics();
    for (const c of chars) {
      if (c.properties.write || c.properties.writeWithoutResponse) {
        writeChar = c;
        break;
      }
    }
    if (writeChar) break;
  }

  if (!writeChar) {
    throw new Error('No se encontró canal de escritura en la impresora Bluetooth');
  }

  const chunkSize = 512;
  for (let i = 0; i < escPosData.length; i += chunkSize) {
    const chunk = escPosData.slice(i, i + chunkSize);
    if (writeChar.properties.writeWithoutResponse) {
      await writeChar.writeValueWithoutResponse(chunk);
    } else {
      await writeChar.writeValueWithResponse(chunk);
    }
  }

  return true;
}

export function printBrowserHTML(orderData: OrderDataForPrint, config: PrinterConfig): Promise<boolean> {
  return new Promise((resolve) => {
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
            <span>$${orderData.totalPrice.toFixed(2)}</span>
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
            resolve(true);
          } catch (e) {
            console.warn('Iframe print failed:', e);
            resolve(false);
          } finally {
            setTimeout(() => {
              if (document.body.contains(iframe)) {
                document.body.removeChild(iframe);
              }
            }, 2000);
          }
        }, 250);
      } else {
        resolve(false);
      }
    } catch (err) {
      console.error('Print service error:', err);
      resolve(false);
    }
  });
}

export async function printReceipt(orderData: OrderDataForPrint): Promise<boolean> {
  const config = getPrinterConfig();

  if (config.connectionType === 'webusb') {
    try {
      const escPosBytes = generateEscPosReceipt(orderData, config.paperWidth);
      await sendUSBReceipt(escPosBytes, config);
      return true;
    } catch (e) {
      console.warn('WebUSB print failed, falling back to browser print:', e);
    }
  } else if (config.connectionType === 'webbluetooth') {
    try {
      const escPosBytes = generateEscPosReceipt(orderData, config.paperWidth);
      await sendBluetoothReceipt(escPosBytes);
      return true;
    } catch (e) {
      console.warn('WebBluetooth print failed, falling back to browser print:', e);
    }
  }

  // Fallback to browser HTML print
  return printBrowserHTML(orderData, config);
}

