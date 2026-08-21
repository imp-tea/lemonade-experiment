import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

const imageUrl = new URL(`${import.meta.env.BASE_URL}og.png`, window.location.origin).href;
for (const [attribute, name] of [['property', 'og:image'], ['name', 'twitter:image']] as const) {
  const meta = document.createElement('meta');
  meta.setAttribute(attribute, name);
  meta.content = imageUrl;
  document.head.append(meta);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><App /></StrictMode>,
);
