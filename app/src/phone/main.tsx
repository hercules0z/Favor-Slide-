import '@fontsource-variable/schibsted-grotesk/wght.css';
import '../styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isLanguage, setLanguage } from '../languages';
import { Phone } from './Phone';

// The laptop says its language when it answers. Until then, the phone's own is the best guess.
const own = navigator.language.slice(0, 2);
if (isLanguage(own)) setLanguage(own);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Phone secret={location.hash.slice(1)} />
  </StrictMode>,
);
