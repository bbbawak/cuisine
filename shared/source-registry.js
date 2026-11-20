// Cuisine Source Registry — read-only access to the worldwide source-leads package.
// These are search leads, not published recipes. Reuse permission is not established.
// Never treat a lead URL as a license to copy recipe text or photographs.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const CANDIDATES = [
  path.join(root, '.tmp/source-research/source_leads.json'),
  path.join(root, '.tmp/source-research/source_leads.csv'),
  path.join(root, 'benchmark/results/source-inventory.json'),
];

/** @typedef {{ country: string, region?: string, search_type?: string, title: string, url: string, domain: string, status: string, image_status: string, reuse_permission: string }} SourceLead */

let cachedLeads = null;
let cachedInventory = null;

export function sourceInventorySummary() {
  if (cachedInventory) return cachedInventory;
  const inventoryPath = path.join(root, 'benchmark/results/source-inventory.json');
  if (!fs.existsSync(inventoryPath)) {
    cachedInventory = {
      available: false,
      associations: 0,
      distinctUrls: 0,
      distinctDomains: 0,
      countriesCovered: 0,
      reviewedFullRecipes: 0,
      imagesCollected: 0,
      note: 'Run scripts/source-inventory.mjs against the Worldwide Source Research package.',
    };
    return cachedInventory;
  }
  const raw = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));
  cachedInventory = {
    available: true,
    associations: raw.associations || 0,
    distinctUrls: raw.distinctUrls || 0,
    distinctDomains: raw.distinctDomains || 0,
    countriesCovered: raw.countriesCovered || 0,
    reviewedFullRecipes: raw.reviewedFullRecipes || 0,
    imagesCollected: raw.imagesCollected || 0,
    byReusePermission: raw.byReusePermission || {},
    byStatus: raw.byStatus || {},
    recipeLikeUrls: raw.recipeLikeUrls || 0,
    generatedAt: raw.generatedAt || null,
    note: 'All leads are unreviewed; reuse permission is not established. Do not ingest without a rights review.',
  };
  return cachedInventory;
}

function loadLeads() {
  if (cachedLeads) return cachedLeads;
  const jsonPath = path.join(root, '.tmp/source-research/source_leads.json');
  if (fs.existsSync(jsonPath)) {
    const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
    cachedLeads = Array.isArray(raw) ? raw : (raw.sources || []);
    return cachedLeads;
  }
  const csvPath = path.join(root, '.tmp/source-research/source_leads.csv');
  if (!fs.existsSync(csvPath)) {
    cachedLeads = [];
    return cachedLeads;
  }
  const text = fs.readFileSync(csvPath, 'utf8');
  const lines = text.split(/\r?\n/).filter(Boolean);
  const header = lines.shift()?.split(',') || [];
  const idx = (name) => header.indexOf(name);
  cachedLeads = lines.map((line) => {
    // Minimal CSV parse for known columns; quoted fields with commas are rare in this register.
    const parts = line.match(/("([^"]|"")*"|[^,]*)/g) || [];
    const cell = (name) => {
      const value = parts[idx(name)] || '';
      return value.replace(/^"|"$/g, '').replace(/""/g, '"');
    };
    return {
      country: cell('country'),
      region: cell('region'),
      search_type: cell('search_type'),
      title: cell('title'),
      url: cell('url'),
      domain: cell('domain'),
      status: cell('status'),
      image_status: cell('image_status'),
      reuse_permission: cell('reuse_permission'),
    };
  }).filter((row) => row.url);
  return cachedLeads;
}

/**
 * Search the local source-leads register. Returns evidence pointers only —
 * never recipe text. Empty when the package is not present on disk.
 * @param {{ query?: string, country?: string, limit?: number }} input
 */
export function searchSourceLeads(input = {}) {
  const query = String(input.query || '').trim().toLowerCase();
  const country = String(input.country || '').trim().toLowerCase();
  const limit = Math.max(1, Math.min(25, Number(input.limit) || 8));
  const leads = loadLeads();
  if (!leads.length) {
    return {
      available: false,
      matches: [],
      summary: sourceInventorySummary(),
      notice: 'Source leads are not loaded in this environment. Published Cuisine recipes remain searchable.',
    };
  }
  const scored = [];
  for (const lead of leads) {
    if (country && !(lead.country || '').toLowerCase().includes(country)) continue;
    const hay = `${lead.title} ${lead.country} ${lead.domain} ${lead.url}`.toLowerCase();
    if (query && !hay.includes(query) && !query.split(/\s+/).every((word) => hay.includes(word))) continue;
    scored.push(lead);
    if (scored.length >= limit * 4) break;
  }
  return {
    available: true,
    matches: scored.slice(0, limit).map((lead) => ({
      title: lead.title,
      url: lead.url,
      domain: lead.domain,
      country: lead.country,
      searchType: lead.search_type,
      status: lead.status,
      reusePermission: lead.reuse_permission,
      imageStatus: lead.image_status,
    })),
    summary: sourceInventorySummary(),
    notice: 'These are unreviewed search leads. Cuisine does not copy recipe text from them. Prefer published Cuisine recipes.',
  };
}

export function sourceRegistryPaths() {
  return CANDIDATES.filter((file) => fs.existsSync(file));
}
