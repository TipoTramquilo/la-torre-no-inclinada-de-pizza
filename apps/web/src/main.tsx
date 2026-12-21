import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { queryClient } from './app/query-client';
import { router } from './app/router';
import { ErrorBoundary } from './shared/ui/ErrorBoundary';
import './index.css';

window.addEventListener('vite:preloadError', (event) => {
  const key = 'vite-preload-reloaded';
  if (!sessionStorage.getItem(key)) {
    sessionStorage.setItem(key, '1');
    event.preventDefault();
    window.location.reload();
  }
});
sessionStorage.removeItem('vite-preload-reloaded');

const rootEl = document.querySelector('#root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}
