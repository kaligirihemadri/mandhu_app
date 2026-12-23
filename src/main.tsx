import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/outfit';
import 'leaflet/dist/leaflet.css';
import './index.css';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { ToastProvider } from './lib/toast';
import { CartProvider } from './lib/cart';
import { AuthProvider } from './lib/auth';
import { initPwa } from './lib/pwa';

initPwa();

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <ToastProvider>
      <CartProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </CartProvider>
    </ToastProvider>
  </BrowserRouter>,
);
