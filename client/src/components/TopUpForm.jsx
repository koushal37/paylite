import { useState } from 'react';
import { api, rupeesToPaise, newIdempotencyKey } from '../api.js';

export default function TopUpForm({ token, onDone }) {
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState({ text: '', isError: false });
  const [loading, setLoading] = useState(false);
  // One key per top-up attempt: a double-click sends the same key, so no double credit.
  const [key, setKey] = useState(newIdempotencyKey);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/wallet/topup', {
        method: 'POST', token, idempotencyKey: key, body: { amountPaise: rupeesToPaise(amount) },
      });
      setMessage({ text: 'Money added!', isError: false });
      setAmount('');
      setKey(newIdempotencyKey()); // next top-up is a NEW request, so it gets a new key
      onDone();
    } catch (err) {
      setMessage({ text: err.message, isError: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h3>Add money</h3>
      <input
        type="number" min="1" step="0.01" placeholder="Amount (₹)"
        value={amount} onChange={(e) => setAmount(e.target.value)} required
      />
      <button type="submit" disabled={loading}>{loading ? 'Adding...' : 'Add money'}</button>
      {message.text && <p className={message.isError ? 'error' : 'success'}>{message.text}</p>}
    </form>
  );
}
