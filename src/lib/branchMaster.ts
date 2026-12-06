import 'server-only';
import { resolveAuthToken } from './authService';
import { requireEnv } from './env.server';
import savedBranches from '@/data/branchFallback.json';

// Cache tag on the branch list fetch; /api/revalidate-branches clears it on demand.
export const BRANCH_MASTER_CACHE_TAG = 'branch-master';

// How long (seconds) the branch list is cached before it is fetched again.
// Set BRANCH_CACHE_SECONDS to override; defaults to 15 minutes, minimum 60s.
const DEFAULT_BRANCH_CACHE_SECONDS = 900;
function getBranchCacheSeconds(): number {
  const n = parseInt(process.env.BRANCH_CACHE_SECONDS ?? '', 10);
  return Number.isFinite(n) && n >= 60 ? n : DEFAULT_BRANCH_CACHE_SECONDS;
}

export function getBranchMasterBaseUrl(): string {
  return requireEnv('BRANCH_MASTER_BASE_URL').replace(/\/$/, '');
}

export interface BranchMasterDetail {
  branchCode: string;
  branchName: string;
  contactPersonMobile?: string;
  branchPhoneNo?: string;
  branchEmail?: string;
  location: string;
  addressLine1?: string;
  addressLine2?: string;
  state: string;
  pin: string;
  isActive?: boolean;
  gstNo?: string;
  // Only set if the API starts sending coordinates; see branchCoordinates.ts
  lat?: number;
  lng?: number;
}

function toCoordinate(value: unknown): number | undefined {
  const n = typeof value === 'string' ? parseFloat(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(n) && n !== 0 ? n : undefined;
}

export interface BranchMasterDetailsItem extends BranchMasterDetail {}

export interface BranchMasterAllData {
  states: string[];
  locationsByState: Record<string, string[]>;
  branchesByState: Record<string, BranchMasterDetail[]>;
  allBranches: BranchMasterDetail[];
  fetchedAt?: string;
}

export type CachedBranchMasterDataset = BranchMasterAllData;

export async function fetchAllBranchDetails(): Promise<BranchMasterDetail[]> {
  try {
    const token = await resolveAuthToken();
    const headers: Record<string, string> = { accept: '*/*' };
    if (token) {
      headers['Authorization'] = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
    }

    const url = `${getBranchMasterBaseUrl()}/Branch/FetchBranchDetails`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

    let res: Response;
    try {
      res = await fetch(url, {
        method: 'GET',
        headers,
        next: { revalidate: getBranchCacheSeconds(), tags: [BRANCH_MASTER_CACHE_TAG] },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!res.ok) {
      console.warn(`fetchAllBranchDetails failed with HTTP ${res.status}`);
      return [];
    }

    const data = await res.json();
    let rawBranches: Record<string, any>[] = [];
    if (Array.isArray(data)) {
        rawBranches = data;
    } else if (data?.success && Array.isArray(data?.respData)) {
        rawBranches = data.respData;
    } else if (data?.success && Array.isArray(data?.respData?.branches)) {
        rawBranches = data.respData.branches;
    }

    return rawBranches.map((d: Record<string, any>) => ({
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
      gstNo: d.gstNo,
      lat: toCoordinate(d.latitude ?? d.lat),
      lng: toCoordinate(d.longitude ?? d.lng ?? d.lon),
    }));
  } catch (err) {
    console.error('[BranchMaster] fetchAllBranchDetails error:', err);
    return [];
  }
}

// Last list the API returned in this server process; used if a later fetch fails.
let lastGoodBranches: BranchMasterDetail[] | null = null;

// Branch list saved in the repo (scripts/snapshot-branches.mjs refreshes it); used when the API is
// down and this process has no earlier copy, e.g. right after a deploy or restart.
function getSavedBranches(): BranchMasterDetail[] {
  return ((savedBranches as { branches?: BranchMasterDetail[] }).branches ?? []).map((b) => ({ ...b }));
}

// Live API first; if it fails or returns nothing, the last good copy, then the saved file.
async function getBranchDetailsWithFallback(): Promise<BranchMasterDetail[]> {
  const live = (await fetchAllBranchDetails()).filter((d) => !!d.state);
  if (live.length > 0) {
    lastGoodBranches = live;
    return live;
  }
  if (lastGoodBranches) {
    console.warn('[BranchMaster] API returned no branches; using the last list fetched by this server');
    return lastGoodBranches;
  }
  console.warn('[BranchMaster] API returned no branches; using src/data/branchFallback.json');
  return getSavedBranches().filter((d) => !!d.state);
}

export async function getDailyCachedBranchMasterData(): Promise<BranchMasterAllData | null> {
  try {
    const validDetails = await getBranchDetailsWithFallback();

    if (validDetails.length === 0) {
      return null;
    }

    const statesSet = new Set<string>();
    const locationsByState: Record<string, Set<string>> = {};
    const branchesByState: Record<string, BranchMasterDetail[]> = {};

    for (const b of validDetails) {
      const st = b.state.trim();
      const loc = b.location ? b.location.trim() : '';

      statesSet.add(st);

      if (!locationsByState[st]) {
        locationsByState[st] = new Set<string>();
      }
      if (loc) {
        locationsByState[st].add(loc);
      }

      if (!branchesByState[st]) {
        branchesByState[st] = [];
      }
      branchesByState[st].push(b);
    }

    const states = Array.from(statesSet).sort();
    const formattedLocations: Record<string, string[]> = {};
    for (const st of states) {
      formattedLocations[st] = Array.from(locationsByState[st] || []).sort();
    }

    return {
      states,
      locationsByState: formattedLocations,
      branchesByState,
      allBranches: validDetails,
      fetchedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.error('[BranchMaster] Failed to fetch daily cached data:', err);
    return null;
  }
}
