// The weekly economy table from BullDozer, the sister statistics site
// (azenha.ai/bulldozer/economy/), for the "economy behind it" box on ticker
// pages. Keeps the last copy when BullDozer does not answer.
import { writeFile } from 'node:fs/promises';

const URL_JSON = 'https://azenha.ai/bulldozer/data/economy.json';
const OUT = new URL('../src/data/bulldozer-economy.json', import.meta.url);

try {
  const res = await fetch(URL_JSON, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(String(res.status));
  const d = await res.json();
  if (!Array.isArray(d.rows) || d.rows.length < 30) throw new Error('unexpected shape');
  await writeFile(OUT, JSON.stringify(d) + '\n');
  console.log(`✓ BullDozer economy: ${d.rows.length} economies, as of ${d.asOf}`);
} catch (e) {
  console.warn(`– BullDozer economy unavailable (${e.message}); keeping the last copy`);
}
