// Testler için sahte "claude -p": stdin'i okur, stream-json satırları basar.
let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
  const args = process.argv.slice(2);
  const resume = args.includes('--resume') ? args[args.indexOf('--resume') + 1] : null;
  const out = (o) => console.log(JSON.stringify(o));
  const msg = input.split('Kullanıcı mesajı:\n')[1] ?? input;
  if (msg.includes('HATA')) { console.error('sahte hata'); process.exit(3); }
  out({ type: 'system', subtype: 'init', session_id: 'sess-1' });
  out({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'mcp__yazilim-ofisi__get_office_state', input: {} }] } });
  const wait = msg.includes('YAVAS') ? 3000 : 20;
  setTimeout(() => {
    out({ type: 'assistant', message: { content: [{ type: 'text', text: `Yanıt: ${msg.trim()} | resume=${resume} | persona=${input.includes('Genel Yöneticisisin')} | ayar=${args.includes('config/yonetici-settings.json')}` }] } });
    out({ type: 'result', subtype: 'success', is_error: false, session_id: 'sess-1', result: 'bitti' });
  }, wait);
});
