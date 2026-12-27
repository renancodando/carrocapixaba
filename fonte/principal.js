// Porta de entrada. RNCWEB
import { Jogo } from './jogo/jogo.js';
import { Progresso } from './jogo/progresso.js';
import { Comandos } from './entrada/comandos.js';

const progresso = new Progresso(), comandos = new Comandos(progresso.ajustes);
const jogo = new Jogo(document.getElementById('tela'), progresso, comandos);
window.fuga = jogo;
await jogo.iniciar((f, t) => { document.title = `${Math.round(f * 100)}% ${t}`; });
document.title = 'pronto';
