import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import i18n from '../i18n';
import { authApi, profileApi } from '../services/api';
import { session, setUnauthorizedHandler, USE_MOCK } from '../services/api/client';

// Who is signed in. The role ALWAYS comes from the server's answer, never from the browser.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(session.get()));

  const adopt = useCallback((next) => {
    setUser(next);
    if (next?.language && next.language !== i18n.language) i18n.changeLanguage(next.language);
  }, []);

  const signOutLocally = useCallback(() => {
    session.clear();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(signOutLocally);
    if (!session.get()) return;
    authApi
      .me()
      .then(adopt)
      .catch(signOutLocally)
      .finally(() => setLoading(false));
  }, [adopt, signOutLocally]);

  const finishLogin = useCallback(
    ({ token, user: next }, remember) => {
      session.set(token, remember);
      adopt(next);
      return next;
    },
    [adopt],
  );

  const login = useCallback(
    async (email, password, remember) => finishLogin(await authApi.login({ email, password, remember }), remember),
    [finishLogin],
  );
  const demoLogin = useCallback(async (role) => finishLogin(await authApi.demoLogin(role), false), [finishLogin]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      signOutLocally();
    }
  }, [signOutLocally]);

  const updateUser = useCallback(async (changes) => adopt(await profileApi.update(changes)), [adopt]);

  const value = useMemo(
    () => ({ user, loading, login, demoLogin: USE_MOCK ? demoLogin : null, logout, updateUser, setUser: adopt }),
    [user, loading, login, demoLogin, logout, updateUser, adopt],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
