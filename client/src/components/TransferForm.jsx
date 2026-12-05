import { useState } from 'react';
import { api, rupeesToPaise, newIdempotencyKey } from '../api.js';

export default function TransferForm({ token, onDone }) {
  const [toEmail, setToEmail] = useState('');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState({ text: '', isError: false });
  const [loading, setLoading] = useState(false);
  const [key, setKey] = useState(newIdempotencyKey);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/transfers', {
        method: 'POST', token, idempotencyKey: key,
        body: { toEmail, amountPaise: rupeesToPaise(amount) },
      });
      setMessage({ text: `Sent to ${toEmail}`, isError: false });
      setToEmail('');
      setAmount('');
      setKey(newIdempotencyKey());
      onDone();
    } catch (err) {
      setMessage({ text: err.message, isError: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="card" onSubmit={handleSubmit}>
      <h3>Send money</h3>
      <input
        type="email" placeholder="Recipient's email"
        value={toEmail} onChange={(e) => setToEmail(e.target.value)} required
      />
      <input
        type="number" min="1" step="0.01" placeholder="Amount (₹)"
        value={amount} onChange={(e) => setAmount(e.target.value)} required
      />
      <button type="submit" disabled={loading}>{loading ? 'Sending...' : 'Send'}</button>
      {message.text && <p className={message.isError ? 'error' : 'success'}>{message.text}</p>}
    </form>
  );
}
