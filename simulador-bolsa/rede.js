/* ===== Ligação com o banco de dados (Supabase) =====
   A chave abaixo é a pública: ela só permite chamar a função "bolsa", que confere a chave de cada aparelho. */
const BANCO={url:'https://oxypxhdrnkduqsmnlueb.supabase.co',chave:'sb_publishable_PHkm_YWpq6ywTrycZEM94g_7ODgO1-K'};
const ERROS={partida:'Não existe partida com esse código. Confira com o professor.',nome:'Já existe uma equipe com esse nome nesta partida. Escolha outro.',terminou:'Essa partida já terminou.',cheio:'A partida já tem o número máximo de equipes.',encerrada:'A negociação já terminou.',saiu:'Outra equipe foi mais rápida: essa oferta já saiu.',propria:'A oferta é da própria equipe.',acoes:'A equipe não tem ações livres suficientes para vender.',dinheiro:'Falta dinheiro na Selic para essa compra.',faixa:'O preço está fora do limite desta rodada.',muitas:'A equipe já tem ofertas demais. Retire alguma antes.',carteira:'Sua carteira ainda está sendo enviada. Tente de novo.',senha:'Senha incorreta.',espera:'Muitas tentativas erradas. Espere 10 minutos.',acesso:'O acesso expirou. Entre de novo com a senha.',curta:'A nova senha precisa ter pelo menos 10 caracteres.',rede:'Sem conexão com a partida. Confira a internet e tente de novo.'};
// devolve a resposta do banco; em falha, {erro}
async function pede(acao,d,ms=12000){
  try{
    const c=new AbortController(),t=setTimeout(()=>c.abort(),ms);
    const r=await fetch(BANCO.url+'/rest/v1/rpc/bolsa',{method:'POST',headers:{apikey:BANCO.chave,'Content-Type':'application/json'},body:JSON.stringify({acao,d}),signal:c.signal});
    clearTimeout(t);if(!r.ok)return {erro:'rede',status:r.status};return await r.json();
  }catch(x){return {erro:'rede'}}
}
const avisoDe=r=>r.erro?ERROS[r.erro]||'Não deu certo. Tente de novo.':'';
const segredo=()=>{const a=new Uint8Array(20);crypto.getRandomValues(a);return[...a].map(x=>(x%36).toString(36)).join('')};
// acesso do professor: o banco dá um código de 12 horas a quem acerta a senha e o exige para criar partidas e salvar cartas
const CHP='simulador-bolsa-prof';
const prof={
  get tk(){try{return localStorage.getItem(CHP)||''}catch(x){return ''}},
  set tk(v){try{v?localStorage.setItem(CHP,v):localStorage.removeItem(CHP)}catch(x){}},
  async entra(senha){const r=await pede('login',{senha});if(r.tk)this.tk=r.tk;return r.erro==='rede'?'O banco de dados não respondeu. Confira a internet e veja "Antes da aula", abaixo.':r.erro==='partida'?'O banco de dados precisa do script atualizado. Abra a página "Preparar o banco de dados".':avisoDe(r)},
  async confere(){if(!this.tk)return false;const r=await pede('acesso',{tk:this.tk});if(r.ok)return true;if(r.erro!=='rede')this.tk='';return false},
  async sai(){const tk=this.tk;this.tk='';await pede('sair',{tk})}
};
// o que o professor faz antes da aula; aparece na área e também na tela da senha, porque com o banco pausado não dá para entrar
const PAINEL='https://supabase.com/dashboard/project/'+BANCO.url.slice(8).split('.')[0];
const ANTES=`<h3>Um ou dois dias antes</h3><ol><li>Confira se o banco de dados está ativo. O plano gratuito do Supabase pausa o projeto depois de cerca de uma semana com pouco uso.<br><button type="button" data-conferir style="margin:8px 8px 4px 0">Conferir a ligação</button><b role="status"></b></li><li>Se aparecer "Banco ativo", está tudo pronto.</li><li>Se não responder, abra o <a href="${PAINEL}" target="_blank" rel="noopener" style="color:inherit">painel do Supabase</a> com a conta do projeto. Quem não tem essa conta deve avisar o responsável pelo simulador.</li><li>No projeto pausado, toque em "Resume project" (ou "Restore project") e confirme. As cartas e a senha continuam lá.</li><li>Espere alguns minutos e toque de novo em "Conferir a ligação".</li></ol><p>O Supabase avisa o dono da conta por e-mail cerca de uma semana antes de pausar. Um projeto pausado por mais de um ano não pode mais ser reativado pelo painel.</p>
<h3>No dia, 15 minutos antes</h3><ol><li>Confira a ligação mais uma vez e entre na área do professor.</li><li>Abra o simulador em um celular, na rede que os estudantes vão usar, para ver se a página carrega.</li><li>Leia no guia os roteiros das cartas.</li><li>Ligue o projetor e crie a partida. Use o mesmo aparelho e navegador até o fim.</li><li>Peça que as equipes escolham um nome sem usar nomes de estudantes.</li></ol>
<h3>Se a internet falhar</h3><p>Se você já tiver entrado na área, tente criar a partida: quando a conexão falha, aparece o botão "Criar partida sem conexão". Nesse modo, os códigos são lidos em voz alta e não há negociação entre as equipes. Os celulares ainda precisam abrir a página uma vez.</p>`;
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-conferir]');if(!b)return;const s=b.nextElementSibling;b.disabled=true;s.textContent='Conferindo…';const r=await pede('acesso',{});b.disabled=false;s.textContent=r.erro==='acesso'?'Banco ativo.':r.erro==='partida'?'O banco precisa do script atualizado.':'O banco não respondeu. Siga os próximos passos.'});
const telaSenha=er=>`<section class="b rosa"><div class="duo"><div><h1>Área do professor</h1><form class="painel" id="fsenha"><label>Senha<input type="password" id="senha" autocomplete="current-password" required></label>${er?`<p class="erro" role="alert">${er}</p>`:''}<button class="p">Entrar</button></form><p style="margin-top:14px"><a href="./" style="color:inherit">Voltar ao simulador</a></p></div><div><p>Estudantes não precisam desta área. Para jogar, usem o código da partida na página inicial.</p><p>Esqueceu a senha? Quem tem a conta do Supabase cria outra em <a href="banco.html" style="color:inherit">Preparar o banco de dados</a>.</p></div></div></section><section class="b"><details class="guia"${er?' open':''}><summary><b>Antes da aula</b>: como conferir e reativar o banco de dados</summary>${ANTES}</details></section>`;
// refaz a carteira e o histórico de uma equipe a partir do que está no banco
function refaz(cart,R,n,cap){
  let q={},cx=cap;const hist=[cap],c2=x=>Math.round(x*100)/100;
  const vale=pr=>c2(cx+ACOES.reduce((t,a,i)=>t+(q[a.t]||0)*pr[i],0));
  for(let r=1;r<=n;r++){
    if(r>1){cx=c2(cx*(1+R[r-1].rf));hist.push(vale(R[r-1].pr))}
    const c=cart&&cart[r];if(c){q={};for(const t in c.q)if(c.q[t]>0)q[t]=+c.q[t];cx=+c.cx}
  }
  return {q,cx,hist,vale};
}
