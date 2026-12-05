import { formatRupees } from '../api.js';

export default function TransactionList({ items, hasMore, onLoadMore }) {
  return (
    <div className="card">
      <h3>Transaction history</h3>
      {items.length === 0 && <p className="muted">No transactions yet.</p>}

      <ul className="tx-list">
        {items.map((tx) => (
          <li key={`${tx.transactionId}-${tx.direction}`}>
            <div>
              <strong>
                {tx.type === 'TOPUP'
                  ? 'Added to wallet'
                  : tx.direction === 'DEBIT' ? `Sent to ${tx.counterparty}` : `Received from ${tx.counterparty}`}
              </strong>
              <p className="muted small">{new Date(tx.createdAt).toLocaleString('en-IN')}</p>
            </div>
            <span className={tx.direction === 'DEBIT' ? 'debit' : 'credit'}>
              {tx.direction === 'DEBIT' ? '−' : '+'}{formatRupees(tx.amountPaise)}
            </span>
          </li>
        ))}
      </ul>

      {hasMore && <button className="secondary" onClick={onLoadMore}>Load more</button>}
    </div>
  );
}
