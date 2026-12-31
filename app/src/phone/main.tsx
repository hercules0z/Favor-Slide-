import '@fontsource-variable/schibsted-grotesk/wght.css';
import '../styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Phone } from './Phone';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Phone secret={location.hash.slice(1)} />
  </StrictMode>,
);
