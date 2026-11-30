import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from './config.js';

export const STATUSES = ['idle', 'working', 'blocked', 'done'];
const HISTORY_LIMIT = 10;

const dataDir = () => path.join(ROOT, 'data');
const stateFile = () => path.join(dataDir(), 'office_state.json');

export async function loadAgents() {
  return JSON.parse(await fs.readFile(path.join(dataDir(), 'agents.json'), 'utf8'));
}

async function initialState() {
  const agents = {};
  for (const a of await loadAgents()) {
    agents[a.id] = { status: 'idle', task: '', project: '', branch: '', updated_at: null, history: [] };
  }
  return { updated_at: new Date().toISOString(), agents };
}

export async function readState() {
  try {
    return JSON.parse(await fs.readFile(stateFile(), 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return initialState();
    throw err;
  }
}

// Aynı süreçteki yazmaları sıraya alır (oku-değiştir-yaz yarışı olmasın).
let queue = Promise.resolve();

export function setAgentStatus({ agent, status, task = '', project, branch }) {
  const run = queue.then(async () => {
    const agents = await loadAgents();
    if (!agents.some((a) => a.id === agent)) {
      throw new Error(`Bilinmeyen ajan: ${agent}. Geçerli: ${agents.map((a) => a.id).join(', ')}`);
    }
    if (!STATUSES.includes(status)) throw new Error(`Geçersiz durum: ${status}`);

    const state = await readState();
    const at = new Date().toISOString();
    const cur = state.agents[agent] ?? { history: [] };
    const next = {
      ...cur,
      status,
      task,
      project: project ?? cur.project ?? '',
      branch: branch ?? cur.branch ?? '',
      updated_at: at,
    };
    const entry = { at, status, task, project: next.project, branch: next.branch };
    const last = cur.history?.[0];
    const same = last && last.status === status && last.task === task;
    next.history = same ? cur.history : [entry, ...(cur.history ?? [])].slice(0, HISTORY_LIMIT);
    state.agents[agent] = next;
    state.updated_at = at;

    // Atomik yazım: panel yarım dosya okumasın.
    await fs.mkdir(dataDir(), { recursive: true });
    const tmp = `${stateFile()}.${process.pid}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(state, null, 2) + '\n');
    await fs.rename(tmp, stateFile());
    return state.agents[agent];
  });
  queue = run.catch(() => {});
  return run;
}

export async function listProjects() {
  const dir = path.join(ROOT, 'projects');
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const out = [];
  for (const e of entries) {
    if (!e.isDirectory() || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    const has = async (f) => fs.access(path.join(p, f)).then(() => true, () => false);
    out.push({
      ad: e.name,
      yol: `projects/${e.name}`,
      readme: await has('README.md'),
      git: await has('.git'),
      dockerfile: await has('Dockerfile'),
    });
  }
  return out;
}
