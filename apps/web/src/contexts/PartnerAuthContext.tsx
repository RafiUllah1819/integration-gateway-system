import { createContext, useContext, useState, ReactNode } from 'react';

interface PartnerAuthContextValue {
  apiKey: string | null;
  setApiKey: (key: string) => void;
  logout: () => void;
}

const PartnerAuthContext = createContext<PartnerAuthContextValue | null>(null);

const SESSION_KEY = 'partner_api_key';

export function PartnerAuthProvider({ children }: { children: ReactNode }) {
  const [apiKey, setApiKeyState] = useState<string | null>(
    () => sessionStorage.getItem(SESSION_KEY),
  );

  function setApiKey(key: string) {
    sessionStorage.setItem(SESSION_KEY, key);
    setApiKeyState(key);
  }

  function logout() {
    sessionStorage.removeItem(SESSION_KEY);
    setApiKeyState(null);
  }

  return (
    <PartnerAuthContext.Provider value={{ apiKey, setApiKey, logout }}>
      {children}
    </PartnerAuthContext.Provider>
  );
}

export function usePartnerAuth() {
  const ctx = useContext(PartnerAuthContext);
  if (!ctx) throw new Error('usePartnerAuth must be used inside PartnerAuthProvider');
  return ctx;
}
