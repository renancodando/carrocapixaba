// node pacote.mjs saida.bin nome=arquivo ... → um arquivo só, um pedido só. RNCWEB
import fs from 'node:fs';
import path from 'node:path';

export function empacotar(saida, itens) {
  const cab = {}, partes = [];
  let pos = 0;
  for (const [nome, dados] of Object.entries(itens)) {
    const b = Buffer.isBuffer(dados) ? dados : Buffer.from(dados.buffer ?? dados, dados.byteOffset ?? 0, dados.byteLength), sobra = (4 - (b.length % 4)) % 4;
    cab[nome] = [pos, b.length];
    partes.push(b, Buffer.alloc(sobra));
    pos += b.length + sobra;
  }
  let j = Buffer.from(JSON.stringify(cab));
  j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const t = Buffer.alloc(4);
  t.writeUInt32LE(j.length);
  fs.mkdirSync(path.dirname(saida), { recursive: true });
  fs.writeFileSync(saida, Buffer.concat([t, j, ...partes]));
  return pos + j.length + 4;
}

if (process.argv[1]?.endsWith('pacote.mjs')) {
  const [, , saida, ...l] = process.argv;
  console.log(saida, empacotar(saida, Object.fromEntries(l.map((x) => { const [n, a] = x.split('='); return [n, fs.readFileSync(a)]; }))) >> 10, 'KB');
}
