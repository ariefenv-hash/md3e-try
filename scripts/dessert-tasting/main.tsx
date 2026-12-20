/** 本地试吃台独立入口（glass-pages 复用 entry.tsx 的 TastingApp，不走此挂载） */
import { createRoot } from 'react-dom/client';
import { TastingApp } from './entry';

const root = document.getElementById('root');
if (root) createRoot(root).render(<TastingApp />);
