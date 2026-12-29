// Porta de entrada. Só abre o jogo se o aparelho aguentar, senão explica o motivo em vez de tela preta.
import './interface/estilo.css';
import { Jogo } from './jogo/jogo.js';
import { Progresso } from './jogo/progresso.js';
import { Comandos } from './entrada/comandos.js';
import { Interface } from './interface/interface.js';
import { abertura } from './interface/telas.js';
import { Som } from './som/som.js';
import { registrar, conferir, recomecar } from './jogo/guardar.js';

function falta() {
  if (!document.createElement('canvas').getContext('webgl2')) return ['Seu navegador tá sem WebGL 2', 'Atualiza o navegador ou liga a aceleração de vídeo nas configurações dele.'];
  if (typeof DecompressionStream === 'undefined') return ['Navegador antigo demais', 'Precisa de Chrome 80, Safari 16.4 ou Firefox 113 pra cima.'];
  return null;
}

/** iPhone ignora user-scalable=no e amplia a página no toque duplo. Barra o gesto e, se escapar, solta a pinça pra pessoa conseguir voltar. */
function segurarZoom() {
  const vv = window.visualViewport, ampliada = () => (vv?.scale ?? 1) > 1.02;
  let antes = 0;
  document.addEventListener('gesturestart', (e) => { if (!ampliada()) e.preventDefault(); });
  document.addEventListener('dblclick', (e) => e.preventDefault());
  document.addEventListener('touchend', (e) => {
    if (e.timeStamp - antes < 340 && e.cancelable && !e.target.closest?.('button, input, label, a')) e.preventDefault();
    antes = e.timeStamp;
  }, { passive: false });
  vv?.addEventListener('resize', () => document.documentElement.classList.toggle('ampliada', ampliada()));
}

segurarZoom();
const nao = falta();
if (nao) { const a = abertura(); document.getElementById('painel').append(a.raiz); a.erro(...nao); } else {
  const progresso = new Progresso(), comandos = new Comandos(progresso.ajustes), jogo = new Jogo(document.getElementById('tela'), progresso, comandos), ui = new Interface(jogo, new Som(jogo));
  window.fuga = jogo;
  jogo.ui = ui;
  addEventListener('pagehide', () => progresso.gravar());
  // registrar só dps do menu na tela: guardar arquivo disputa rede com o carregamento
  conferir().catch(() => {}).then(() => ui.iniciar()).then(() => registrar(jogo.nivel.luzCor < 2048)).catch(async (e) => {
    console.error(e);
    // antes de incomodar a pessoa, limpa o que tá guardado e tenta sozinho uma vez
    if (await recomecar()) { location.reload(); return; }
    ui.ab.erro('Não deu pra abrir', navigator.onLine === false ? 'Vc tá sem internet. Na primeira vez o jogo precisa baixar o mapa.' : `Algo travou no caminho: ${e.message}`, async () => { await recomecar(); location.reload(); });
  });
}
// RNCWEB
