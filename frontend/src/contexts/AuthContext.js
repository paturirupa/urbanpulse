import React, { createContext, useContext, useReducer, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import api, { setAuthToken } from '../services/api';

const AuthContext = createContext();

const initialState = {
  user: null,
  token: localStorage.getItem('token'),
  isAuthenticated: false,
  isLoading: true,
};

const authReducer = (state, action) => {
  switch (action.type) {
    case 'AUTH_START':
      return {
        ...state,
        isLoading: true,
      };
    case 'AUTH_SUCCESS':
      return {
        ...state,
        user: action.payload.user,
        token: action.payload.token,
        isAuthenticated: true,
        isLoading: false,
      };
    case 'AUTH_FAIL':
      return {
        ...state,
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      };
    case 'LOGOUT':
      return {
        ...state,
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: false,
      };
    case 'UPDATE_USER':
      return {
        ...state,
        user: action.payload,
      };
    default:
      return state;
  }
};

export const AuthProvider = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);
  const navigate = useNavigate();

  // Ensure axios has the stored token (if any) on mount or when token changes
  useEffect(() => {
    if (state.token) {
      setAuthToken(state.token);
    } else {
      setAuthToken(null);
    }
  }, [state.token]);

  // Check if user is authenticated on app load
  useEffect(() => {
    const checkAuth = async () => {
      if (state.token) {
        try {
          // ensure axios header is set for the auth check
          setAuthToken(state.token);
          dispatch({ type: 'AUTH_START' });
          const response = await api.get('/auth/me'); // Remove /api prefix
          dispatch({
            type: 'AUTH_SUCCESS',
            payload: {
              user: response.data.data.user,
              token: state.token,
            },
          });
        } catch (error) {
          console.error('Auth check failed:', error);
          dispatch({ type: 'AUTH_FAIL' });
          setAuthToken(null);
          localStorage.removeItem('token');
        }
      } else {
        dispatch({ type: 'AUTH_FAIL' });
      }
    };

    checkAuth();
  }, []);

  const login = async (credentials) => {
    try {
      dispatch({ type: 'AUTH_START' });
      const response = await api.post('/auth/login', credentials); // Remove /api prefix
      // extract token (support accessToken or token keys, or legacy string payload)
      const respData = response.data?.data;
      const token = respData?.token || respData?.accessToken || (typeof respData === 'string' ? respData : null);

      // ensure axios and localStorage are set
      if (token) setAuthToken(token);

      // prepare payload to include token when possible
      const payload = { ...(respData || {}), token };

      dispatch({
        type: 'AUTH_SUCCESS',
        payload,
      });

      toast.success('Login successful!');
      navigate('/');
      return { success: true };
    } catch (error) {
      dispatch({ type: 'AUTH_FAIL' });
      const message = error.response?.data?.message || 'Login failed';
      toast.error(message);
      return { success: false, message };
    }
  };

  const register = async (userData) => {
    try {
      dispatch({ type: 'AUTH_START' });
      const response = await api.post('/auth/register', userData); // Remove /api prefix
      const respData = response.data?.data;
      const token = respData?.token || respData?.accessToken || (typeof respData === 'string' ? respData : null);
      if (token) setAuthToken(token);
      const payload = { ...(respData || {}), token };

      dispatch({
        type: 'AUTH_SUCCESS',
        payload,
      });

      toast.success('Registration successful! Please check your email for verification.');
      navigate('/');
      return { success: true };
    } catch (error) {
      dispatch({ type: 'AUTH_FAIL' });
      const message = error.response?.data?.message || 'Registration failed';
      toast.error(message);
      return { success: false, message };
    }
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout'); // Remove /api prefix
    } catch (error) {
      console.error('Logout API call failed:', error);
    } finally {
      dispatch({ type: 'LOGOUT' });
      // clear axios header and stored tokens
      setAuthToken(null);
      toast.success('Logged out successfully');
      navigate('/login');
    }
  };

  const forgotPassword = async (email) => {
    try {
      await api.post('/auth/forgot-password', { email }); // Remove /api prefix
      toast.success('Password reset email sent!');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to send reset email';
      toast.error(message);
      return { success: false, message };
    }
  };

  const resetPassword = async (token, password) => {
    try {
      const response = await api.post(`/auth/reset-password/${token}`, { password }); // Remove /api prefix
      const respData = response.data?.data;
      const newToken = respData?.token || respData?.accessToken || (typeof respData === 'string' ? respData : null);
      if (newToken) setAuthToken(newToken);
      const payload = { ...(respData || {}), token: newToken };

      dispatch({
        type: 'AUTH_SUCCESS',
        payload,
      });

      toast.success('Password reset successful!');
      navigate('/');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Password reset failed';
      toast.error(message);
      return { success: false, message };
    }
  };

  const resendVerification = async () => {
    try {
      await api.post('/auth/resend-verification'); // Remove /api prefix
      toast.success('Verification email sent!');
      return { success: true };
    } catch (error) {
      const message = error.response?.data?.message || 'Failed to send verification email';
      toast.error(message);
      return { success: false, message };
    }
  };

  const updateUser = (userData) => {
    dispatch({
      type: 'UPDATE_USER',
      payload: userData,
    });
  };

  const value = {
    user: state.user,
    token: state.token,
    isAuthenticated: state.isAuthenticated,
    isLoading: state.isLoading,
    login,
    register,
    logout,
    forgotPassword,
    resetPassword,
    resendVerification,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}; 