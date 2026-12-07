import { onAuthStateChanged, type User } from 'firebase/auth';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { auth } from '../lib/firebase';
import LoginPage from '../pages/LoginPage';

const UserContext = createContext<User | null>(null);
export const useUser = () => useContext(UserContext);

/** Shows the login screen until someone is signed in, then renders the site. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => onAuthStateChanged(auth, setUser), []);

  if (user === undefined) {
    return (
      <p className="mono" style={{ padding: 32 }} role="status">
        LOADING…
      </p>
    );
  }
  if (!user) return <LoginPage />;
  return <UserContext.Provider value={user}>{children}</UserContext.Provider>;
}
