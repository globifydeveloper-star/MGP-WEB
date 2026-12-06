// Saves the current Branch Master list to src/data/branchFallback.json. The site shows this
// saved copy whenever the Branch Master API is down or returns nothing (see src/lib/branchMaster.ts).
//
// Usage (reads credentials from .env.local):
//   node --env-file=.env.local scripts/snapshot-branches.mjs
//
// Re-run it whenever branches are added, closed or changed, and commit the updated JSON.
import fs from 'node:fs';

const OUT = 'src/data/branchFallback.json';
const env = (k) => (process.env[k] || '').trim();

async function getToken() {
  const direct = env('BRANCH_MASTER_JWT_TOKEN') || env('BRANCH_MASTER_TOKEN') || env('CHANNEL_LEAD_TOKEN') || env('CRM_TOKEN');
  if (direct) return direct;
  const res = await fetch(env('CRM_AUTH_URL') || env('CHANNEL_AUTH_URL'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, */*' },
    body: JSON.stringify({
      username: env('CHANNEL_LEAD_USERNAME') || env('BRANCH_MASTER_USERNAME') || env('CRM_USERNAME'),
      password: env('CHANNEL_LEAD_PASSWORD') || env('BRANCH_MASTER_PASSWORD') || env('CRM_PASSWORD'),
    }),
  });
  if (!res.ok) throw new Error(`Login failed: HTTP ${res.status}`);
  const d = await res.json();
  const t = d?.respData?.accessToken || d?.respData?.token || d?.respData?.access_token || d?.token || d?.access_token || (typeof d?.respData === 'string' ? d.respData : null);
  if (!t) throw new Error('Login response had no token');
  return t.trim();
}

const token = await getToken();
const res = await fetch(`${env('BRANCH_MASTER_BASE_URL').replace(/\/$/, '')}/Branch/FetchBranchDetails`, {
  headers: { accept: '*/*', Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` },
});
if (!res.ok) throw new Error(`FetchBranchDetails failed: HTTP ${res.status}`);
const data = await res.json();
const raw = Array.isArray(data) ? data : Array.isArray(data?.respData) ? data.respData : Array.isArray(data?.respData?.branches) ? data.respData.branches : [];

// Same fields as fetchAllBranchDetails() in src/lib/branchMaster.ts (GST number left out)
const branches = raw
  .map((d) => ({
    branchCode: d.branchCode || '',
    branchName: d.branchName || '',
    contactPersonMobile: d.contactPersonMobile || '',
    branchPhoneNo: d.branchPhoneNumber || d.branchPhoneNo || '',
    branchEmail: d.branchEmailId || d.branchEmail || '',
    location: d.location || '',
    addressLine1: d.addressLine1 || '',
    addressLine2: d.addressLine2 || '',
    state: d.state || '',
    pin: d.pin || '',
    isActive: d.isActive,
  }))
  .filter((b) => b.state);

if (branches.length === 0) throw new Error('API returned no branches; keeping the existing snapshot');
fs.writeFileSync(OUT, JSON.stringify({ savedAt: new Date().toISOString(), branches }, null, 2) + '\n');
console.log(`Saved ${branches.length} branches to ${OUT}`);
