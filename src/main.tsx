import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { LocaleProvider } from './lib/locale.tsx';
import { NotificationProvider } from './lib/notifications.tsx';
import { NotificationHost } from './components/NotificationCenter.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <LocaleProvider>
    <NotificationProvider>
      <App />
      <NotificationHost />
    </NotificationProvider>
  </LocaleProvider>
);
