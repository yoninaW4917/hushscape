import { createRoot } from 'react-dom/client';
import '@fontsource/averia-serif-libre/latin-300.css';
import '@fontsource/averia-serif-libre/latin-400.css';
import '@fontsource/averia-serif-libre/latin-300-italic.css';
import './styles/app.css';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(<App />);
