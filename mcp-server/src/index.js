#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadEnv } from './config.js';
import { createGroq } from './groq.js';
import { generateDocs, generateStories, generateTests, reviewDiff } from './tools.js';
import { STATUSES, listProjects, readState, setAgentStatus } from './state.js';

loadEnv();
const groq = createGroq();

// stdout MCP protokolüne ayrılmıştır; günlükler yalnızca stderr'e yazılır.
const ok = (value) => ({
  content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
});
const fail = (err) => ({ isError: true, content: [{ type: 'text', text: `Hata: ${err.message}` }] });
const wrap = (fn) => async (args) => {
  try {
    return ok(await fn(args));
  } catch (err) {
    console.error(`[ofis-mcp] ${err.message}`);
    return fail(err);
  }
};

const server = new McpServer({ name: 'yazilim-ofisi', version: '0.1.0' });

server.registerTool(
  'groq_review',
  {
    description:
      'Groq ile code review. Girdi tek bir diff olmalı; büyükse otomatik parçalanır. {"sonuc":"Uygun"|"Düzeltilmeli","gerekceler":[...]} döner.',
    inputSchema: { diff: z.string().min(1).describe('git diff çıktısı') },
  },
  wrap(({ diff }) => reviewDiff(groq, diff)),
);

server.registerTool(
  'groq_tests',
  {
    description: 'Groq ile bir kaynak dosya için test senaryoları ve unit test taslağı üretir (dosya ofis klasörü içinde olmalı).',
    inputSchema: { file_path: z.string().min(1).describe('Ofis köküne göre veya mutlak dosya yolu') },
  },
  wrap(({ file_path }) => generateTests(groq, file_path)),
);

server.registerTool(
  'groq_stories',
  {
    description: 'Groq ile talebi user story ve kabul kriterlerine dönüştürür (JSON).',
    inputSchema: { request: z.string().min(1).describe('Müşteri talebi') },
  },
  wrap(({ request }) => generateStories(groq, request)),
);

server.registerTool(
  'groq_docs',
  {
    description: 'Groq ile README veya release note taslağı yazar (Teknik Yazar). Bağlam küçük olmalı: story başlıkları, dosya listesi, komutlar.',
    inputSchema: {
      kind: z.enum(['readme', 'release_note']),
      context: z.string().min(1).describe('Projeyi anlatan kısa, gerçek bilgiler'),
    },
  },
  wrap(({ kind, context }) => generateDocs(groq, kind, context)),
);

server.registerTool(
  'set_agent_status',
  {
    description: 'Bir ajanın durumunu data/office_state.json dosyasına yazar (panel canlı izler).',
    inputSchema: {
      agent: z.string().describe('Ajan id: genel-yonetici, analist, mimar, backend, frontend, qa, reviewer, devops, teknik-yazar'),
      status: z.enum(STATUSES),
      task: z.string().default('').describe('Yapılan işin kısa açıklaması'),
      project: z.string().optional(),
      branch: z.string().optional(),
    },
  },
  wrap((args) => setAgentStatus(args)),
);

server.registerTool(
  'get_office_state',
  { description: 'Ofisin güncel durumunu (tüm ajanlar) döndürür.', inputSchema: {} },
  wrap(() => readState()),
);

server.registerTool(
  'list_projects',
  { description: 'projects/ altındaki projeleri listeler.', inputSchema: {} },
  wrap(() => listProjects()),
);

await server.connect(new StdioServerTransport());
console.error('[ofis-mcp] hazır');
