import { useCallback, useEffect, useReducer } from 'react';
import toast from 'react-hot-toast';
import { fetchCurrentUser, loginUser, registerUser } from '../api/auth';
import { clearTokens, getAccessToken, setAuthFailureHandler, setTokens } from '../api/client';
import { AuthContext } from './authContext';

const initialState = {
  user: null,
  isAuthenticated: false,
  isLoading: true,
};

function authReducer(state, action) {
  switch (action.type) {
    case 'INIT_START':
      return { ...state, isLoading: true };
    case 'AUTH_SUCCESS':
      return { user: action.payload, isAuthenticated: true, isLoading: false };
    case 'AUTH_LOGOUT':
      return { user: null, isAuthenticated: false, isLoading: false };
    default:
      return state;
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  const logout = useCallback((silent = false) => {
    clearTokens();
    dispatch({ type: 'AUTH_LOGOUT' });
    if (!silent) {
      toast.success('Signed out.');
    }
  }, []);

  useEffect(() => {
    setAuthFailureHandler((code) => {
      dispatch({ type: 'AUTH_LOGOUT' });
      if (code === 'account_rejected') {
        toast.error('Your account access has been revoked by an administrator.');
      } else {
        toast.error('Your session expired. Please sign in again.');
      }
    });
    return () => setAuthFailureHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      const token = getAccessToken();
      if (!token) {
        if (active) dispatch({ type: 'AUTH_LOGOUT' });
        return;
      }
      try {
        const user = await fetchCurrentUser();
        if (active) dispatch({ type: 'AUTH_SUCCESS', payload: user });
      } catch {
        clearTokens();
        if (active) dispatch({ type: 'AUTH_LOGOUT' });
      }
    }
    restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const data = await loginUser(credentials);
    setTokens({ access: data.access, refresh: data.refresh });
    dispatch({ type: 'AUTH_SUCCESS', payload: data.user });
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    return registerUser(payload);
  }, []);

  const refreshUser = useCallback(async () => {
    const user = await fetchCurrentUser();
    dispatch({ type: 'AUTH_SUCCESS', payload: user });
    return user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: state.user,
        isAuthenticated: state.isAuthenticated,
        isLoading: state.isLoading,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
