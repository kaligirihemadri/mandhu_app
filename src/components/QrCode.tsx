import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QrCode({ value, size = 190, className = '' }: { value: string; size?: number; className?: string }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 1,
      color: { dark: '#1d1528', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    }).then((url) => {
      if (!cancelled) setSrc(url);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [value, size]);

  if (!src) return <div className="skeleton" style={{ width: size, height: size }} />;
  return <img src={src} alt="UPI payment QR code" width={size} height={size} className={`rounded-2xl ${className}`} />;
}

export function upiLink(amount: number, orderId: string, upiId: string): string {
  const id = (upiId ?? '').trim();
  if (!id) return '';
  const params = new URLSearchParams({
    pa: id,
    pn: 'Rapid Mandhu',
    am: String(amount),
    cu: 'INR',
    tn: `Order ${orderId.slice(-6).toUpperCase()}`,
  });
  return `upi://pay?${params.toString()}`;
}
