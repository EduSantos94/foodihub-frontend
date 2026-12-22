import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { api, setUnauthorizedHandler } from '@/lib/api';
import { ActingAs } from '@/lib/types';

interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  is_platform_admin?: boolean;
  /** Present while a platform admin is inside another store (support access) */
  acting_as?: ActingAs | null;
}

/** `store_id` of the JWT payload: the store every API call works on (the login `user` does not carry it) */
function storeIdOf(token: string | null): string | null {
  try {
    const part = token!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))).store_id ?? null;
  } catch {
    return null;
  }
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  /** Store the token works on (changes when a platform admin enters another store) */
  storeId: string | null;
  isLoading: boolean;
  isSignout: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Platform admin: swap to a 2 h token of another store (`POST /api/admin/stores/:id/enter`) and go to the dashboard */
  enterStore: (storeId: string) => Promise<void>;
  /** Back to the admin's own store (`POST /api/admin/stores/exit`) */
  exitStore: () => Promise<void>;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, dispatch] = React.useReducer(
    (prevState: any, action: any) => {
      switch (action.type) {
        case 'RESTORE_TOKEN':
          return {
            ...prevState,
            userToken: action.payload.token,
            user: action.payload.user,
            isLoading: false,
          };
        case 'SIGN_IN':
          return {
            ...prevState,
            isSignout: false,
            userToken: action.payload.token,
            user: action.payload.user,
            error: null,
          };
        case 'SIGN_OUT':
          return {
            ...prevState,
            isSignout: true,
            userToken: null,
            user: null,
          };
        case 'SET_ERROR':
          return {
            ...prevState,
            error: action.payload,
          };
      }
    },
    {
      isLoading: true,
      isSignout: false,
      userToken: null,
      user: null,
      error: null,
    }
  );

  useEffect(() => {
    const bootstrapAsync = async () => {
      try {
        // Restaurar token do AsyncStorage
        const token = await AsyncStorage.getItem('userToken');
        const storedUser = await AsyncStorage.getItem('userData');
        dispatch({
          type: 'RESTORE_TOKEN',
          payload: { token, user: token && storedUser ? JSON.parse(storedUser) : null },
        });
      } catch (e) {
        console.error('Erro ao restaurar token:', e);
        dispatch({ type: 'RESTORE_TOKEN', payload: { token: null, user: null } });
      }
    };

    bootstrapAsync();
  }, []);

  // An expired/invalid token (401) logs the user out; the root layout then redirects to login
  useEffect(() => {
    setUnauthorizedHandler(() => {
      AsyncStorage.multiRemove(['userToken', 'userData']).finally(() => dispatch({ type: 'SIGN_OUT' }));
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  // Saves the new session and opens the dashboard; (app)/_layout remounts every screen because storeId changes
  const switchStore = async (path: string) => {
    const { access_token: token, user } = (await api.post(path)).data.data;
    await AsyncStorage.multiSet([['userToken', token], ['userData', JSON.stringify(user)]]);
    dispatch({ type: 'SIGN_IN', payload: { token, user } });
    router.replace('/(app)/dashboard');
  };

  const authContext: AuthContextType = {
    user: state.user,
    token: state.userToken,
    storeId: storeIdOf(state.userToken),
    enterStore: (storeId) => switchStore(`/api/admin/stores/${storeId}/enter`),
    exitStore: () => switchStore('/api/admin/stores/exit'),
    isLoading: state.isLoading,
    isSignout: state.isSignout,
    error: state.error,
    signIn: async (email: string, password: string) => {
      try {
        const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3333';
        const response = await axios.post(
          `${API_URL}/auth/login`,
          { email, password }
        );

        const { access_token: token, user } = response.data.data;

        // Armazenar token
        await AsyncStorage.setItem('userToken', token);
        await AsyncStorage.setItem('userData', JSON.stringify(user));

        dispatch({
          type: 'SIGN_IN',
          payload: { token, user },
        });
      } catch (error: any) {
        const message = error.response?.data?.error || 'Falha no login';
        dispatch({ type: 'SET_ERROR', payload: message });
        throw new Error(message);
      }
    },
    signOut: async () => {
      try {
        await AsyncStorage.removeItem('userToken');
        await AsyncStorage.removeItem('userData');
        dispatch({ type: 'SIGN_OUT' });
      } catch (error) {
        console.error('Erro ao deslogar:', error);
      }
    },
  };

  return <AuthContext.Provider value={authContext}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return context;
};
