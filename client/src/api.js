// All calls to the backend go through this one function.
export async function api(path, { method = 'GET', body, token, idempotencyKey } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(data.error?.message || 'Something went wrong');
    error.status = res.status;
    throw error;
  }
  return data;
}

// Money helpers: the backend works in paise, people think in rupees.
export const rupeesToPaise = (rupees) => Math.round(parseFloat(rupees) * 100);
export const formatRupees = (paise) =>
  (paise / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });

// A new unique key for each payment attempt. If the same request is sent twice
// (double-click, network retry), the server sees the same key and won't charge twice.
export const newIdempotencyKey = () => crypto.randomUUID();
