export async function getJson(path) {
  const response = await fetch('/smart-home/data/'+path,{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if (!response.ok) throw new Error('Không thể đọc dữ liệu từ Node-RED.');
  return response.json();
}
export async function postJson(kind,payload) {
  const response = await fetch('/smart-home/control/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(5000)});
  return {status:response.status,body:await response.json()};
}
export function historyQuery(filters) {
  const query = new URLSearchParams();
  if (filters.group) query.set('group',filters.group);
  const from = filters.from ? new Date(filters.from) : null;
  const to = filters.to ? new Date(filters.to) : null;
  if ((from && !Number.isFinite(from.getTime())) || (to && !Number.isFinite(to.getTime())) || (from && to && from>to)) throw new Error('Khoảng thời gian không hợp lệ.');
  if(from)query.set('from',from.toISOString());
  if(to)query.set('to',to.toISOString());
  query.set('limit',String(filters.limit || 100));
  return 'history?'+query.toString();
}
