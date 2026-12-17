import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {applyAdminTheme, getStoredAdminTheme} from './utils/theme';

applyAdminTheme(getStoredAdminTheme());

createRoot(document.getElementById('root')!).render(<App />);
