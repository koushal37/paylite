import { useState } from 'react';
import AuthPage from './pages/AuthPage.jsx';
import Dashboard from './pages/Dashboard.jsx';

export default function App() {
  // Keep the login token in localStorage so a page refresh doesn't log you out.
  const [token, setToken] = useState(() => localStorage.getItem('token'));

  const handleLogin = (newToken) => {
    localStorage.setItem('token', newToken);
    setToken(newToken);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken(null);
  };

  return token
    ? <Dashboard token={token} onLogout={handleLogout} />
    : <AuthPage onLogin={handleLogin} />;
}
