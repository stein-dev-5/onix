import { createContext, useContext } from 'react';

import type { User } from './api';

export interface Session {
  admin: User;
  logout: () => void;
}

export const SessionContext = createContext<Session | null>(null);
export const useSession = () => useContext(SessionContext)!;
