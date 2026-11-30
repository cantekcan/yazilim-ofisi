// Büyük girdiyi Groq'un dar limitine sığacak parçalara böler.

function splitUnit(unit, max) {
  if (unit.length <= max) return [unit];
  const header = unit.startsWith('diff --git') ? unit.slice(0, unit.indexOf('\n') + 1) : '';
  const budget = Math.max(max - header.length, Math.floor(max / 2));
  const out = [];
  let cur = '';
  for (const line of unit.slice(header.length).split('\n')) {
    let l = line + '\n';
    while (l.length > budget) {
      if (cur) {
        out.push(cur);
        cur = '';
      }
      out.push(l.slice(0, budget));
      l = l.slice(budget);
    }
    if (cur.length + l.length > budget) {
      out.push(cur);
      cur = '';
    }
    cur += l;
  }
  if (cur) out.push(cur);
  // Her parçada hangi dosyaya ait olduğu görünsün.
  return out.map((c) => header + c);
}

/**
 * Metni en çok `max` karakterlik parçalara böler.
 * Diff ise önce dosya sınırlarından (diff --git), sonra satırlardan bölünür.
 */
export function chunkText(text, max = 10000) {
  if (text.length <= max) return [text];
  const units = /^diff --git /m.test(text) ? text.split(/(?=^diff --git )/m) : [text];
  const pieces = units.flatMap((u) => splitUnit(u, max));
  const chunks = [];
  let cur = '';
  for (const p of pieces) {
    if (cur && cur.length + p.length > max) {
      chunks.push(cur);
      cur = '';
    }
    cur += p;
  }
  if (cur) chunks.push(cur);
  return chunks;
}
