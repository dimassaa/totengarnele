/**
 * Service-worker registration.
 *
 * Offline support is a production enhancement: in dev the worker would shadow
 * Vite's module graph, and outside a browser there is nothing to register. A
 * failed registration is swallowed because the rave must not depend on it.
 */
export function registerPwa() {
  if (!import.meta.env.PROD) return;
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const register = () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Ignored on purpose: no offline support is still a working app.
    });
  };

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
