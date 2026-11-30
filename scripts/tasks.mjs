#!/usr/bin/env node
// data/tasks.json yardımcısı (panel panosu bunu okur). Atomik yazar.
//   node scripts/tasks.mjs add <proje> <stories.json>     story'leri "todo" olarak ekler
//   node scripts/tasks.mjs set <proje> <id> anahtar=değer  durum|branch|atanan|review_tur|not
//   node scripts/tasks.mjs list [proje]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = process.env.OFIS_ROOT ? path.resolve(process.env.OFIS_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(ROOT, 'data', 'tasks.json');
export const DURUMLAR = ['todo', 'doing', 'review', 'done'];
const ALANLAR = ['durum', 'branch', 'atanan', 'review_tur', 'not'];

export function load() {
  try {
    const j = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    return { tasks: Array.isArray(j) ? j : j.tasks ?? [] };
  } catch (err) {
    if (err.code === 'ENOENT') return { tasks: [] };
    throw err;
  }
}

function save(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  fs.renameSync(tmp, FILE);
}

export function add(proje, stories) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(proje)) throw new Error('Proje adı küçük harf, rakam ve tire içermeli.');
  const list = Array.isArray(stories) ? stories : stories.stories;
  if (!Array.isArray(list) || !list.length) throw new Error('Story listesi boş.');
  const data = load();
  for (const s of list) {
    if (data.tasks.some((t) => t.proje === proje && t.id === s.id)) throw new Error(`${proje}/${s.id} zaten var.`);
    data.tasks.push({ id: s.id, proje, baslik: s.baslik, hikaye: s.hikaye, oncelik: s.oncelik, kabul_kriterleri: s.kabul_kriterleri ?? [], durum: 'todo', branch: '', atanan: '', review_tur: 0 });
  }
  save(data);
  return list.length;
}

export function set(proje, id, changes) {
  const data = load();
  const t = data.tasks.find((x) => x.proje === proje && x.id === id);
  if (!t) throw new Error(`Görev yok: ${proje}/${id}`);
  for (const [k, v] of Object.entries(changes)) {
    if (!ALANLAR.includes(k)) throw new Error(`Geçersiz alan: ${k}`);
    if (k === 'durum' && !DURUMLAR.includes(v)) throw new Error(`Geçersiz durum: ${v} (${DURUMLAR.join('|')})`);
    t[k] = k === 'review_tur' ? Number(v) : v;
  }
  save(data);
  return t;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...a] = process.argv.slice(2);
  try {
    if (cmd === 'add') {
      console.log(`${add(a[0], JSON.parse(fs.readFileSync(a[1], 'utf8')))} story eklendi.`);
    } else if (cmd === 'set') {
      const changes = Object.fromEntries(a.slice(2).map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
      console.log(JSON.stringify(set(a[0], a[1], changes)));
    } else if (cmd === 'list') {
      for (const t of load().tasks.filter((x) => !a[0] || x.proje === a[0])) console.log(`${t.proje}/${t.id}\t${t.durum}\t${t.branch || '-'}\t${t.baslik}`);
    } else {
      console.error('Kullanım: add <proje> <stories.json> | set <proje> <id> k=v... | list [proje]');
      process.exit(2);
    }
  } catch (err) {
    console.error('Hata:', err.message);
    process.exit(1);
  }
}
