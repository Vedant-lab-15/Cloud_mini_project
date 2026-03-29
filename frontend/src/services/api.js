import axios from 'axios';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || '/api',
});

// Attach JWT token to every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 globally
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  me: () => api.get('/auth/me'),
  register: (data) => api.post('/auth/register', data),
};

export const logsAPI = {
  getLogs: (params) => api.get('/logs', { params }),
  ingestLog: (data) => api.post('/logs', data),
  getStats: (params) => api.get('/logs/stats', { params }),
  exportLogs: (params) => api.get('/logs/export', { params, responseType: 'blob' }),
};

export const alertsAPI = {
  getAlerts: () => api.get('/alerts'),
  createAlert: (data) => api.post('/alerts', data),
  updateAlert: (id, data) => api.put(`/alerts/${id}`, data),
  deleteAlert: (id) => api.delete(`/alerts/${id}`),
  getHistory: (params) => api.get('/alerts/history', { params }),
  acknowledge: (id) => api.post(`/alerts/history/${id}/acknowledge`),
};

export default api;
