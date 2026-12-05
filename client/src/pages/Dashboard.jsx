import { useCallback, useEffect, useState } from 'react';
import { api, formatRupees } from '../api.js';
import TopUpForm from '../components/TopUpForm.jsx';
import TransferForm from '../components/TransferForm.jsx';
import TransactionList from '../components/TransactionList.jsx';

export default function Dashboard({ token, onLogout }) {
  const [user, setUser] = useState(null);
  const [balance, setBalance] = useState(null);
  const [history, setHistory] = useState({ items: [], nextBefore: null });
  const [error, setError] = useState('');

  // Reload user, balance and the first page of history.
  const refresh = useCallback(async () => {
    try {
      const [me, wallet, txs] = await Promise.all([
        api('/auth/me', { token }),
        api('/wallet', { token }),
        api('/transactions?limit=10', { token }),
      ]);
      setUser(me.user);
      setBalance(wallet.balancePaise);
      setHistory(txs);
    } catch (err) {
      if (err.status === 401) onLogout(); // token expired -> back to login
      else setError(err.message);
    }
  }, [token, onLogout]);

  useEffect(() => { refresh(); }, [refresh]);

  // "Load more" uses the cursor the backend gave us.
  const loadMore = async () => {
    const next = await api(`/transactions?limit=10&before=${history.nextBefore}`, { token });
    setHistory({ items: [...history.items, ...next.items], nextBefore: next.nextBefore });
  };

  return (
    <div className="dashboard">
      <header>
        <h1 className="logo">PayLite</h1>
        <div>
          {user && <span className="muted">Hi, {user.name}</span>}
          <button className="secondary" onClick={onLogout}>Log out</button>
        </div>
      </header>

      {error && <p className="error">{error}</p>}

      <div className="card balance-card">
        <p className="muted">Wallet balance</p>
        <h2>{balance === null ? '...' : formatRupees(balance)}</h2>
      </div>

      <div className="grid">
        <TopUpForm token={token} onDone={refresh} />
        <TransferForm token={token} onDone={refresh} />
      </div>

      <TransactionList items={history.items} hasMore={!!history.nextBefore} onLoadMore={loadMore} />
    </div>
  );
}
