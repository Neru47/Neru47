import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import './index.css'
import { MeldungProvider } from './komponenten/ui'
import { AuthProvider } from './lib/auth'

const queryClient = new QueryClient({
  defaultOptions: {
    // 'always': offline sofort einen Fehler zeigen statt endlos zu laden
    queries: { networkMode: 'always', retry: 1, staleTime: 10_000 },
    mutations: { networkMode: 'always' },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MeldungProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </MeldungProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
