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
  async entra(senha){const r=await pede('login',{senha});if(r.tk)this.tk=r.tk;return r.erro==='partida'?'O banco de dados precisa do script atualizado. Abra a página "Preparar o banco de dados".':avisoDe(r)},
  async confere(){if(!this.tk)return false;const r=await pede('acesso',{tk:this.tk});if(r.ok)return true;if(r.erro!=='rede')this.tk='';return false},
  async sai(){const tk=this.tk;this.tk='';await pede('sair',{tk})}
};
const telaSenha=er=>`<section class="b rosa"><div class="duo"><div><h1>Área do professor</h1><form class="painel" id="fsenha"><label>Senha<input type="password" id="senha" autocomplete="current-password" required></label>${er?`<p class="erro" role="alert">${er}</p>`:''}<button class="p">Entrar</button></form><p style="margin-top:14px"><a href="./" style="color:inherit">Voltar ao simulador</a></p></div><div><p>Estudantes não precisam desta área. Para jogar, usem o código da partida na página inicial.</p><p>Esqueceu a senha? Quem tem a conta do Supabase cria outra em <a href="banco.html" style="color:inherit">Preparar o banco de dados</a>.</p></div></div></section>`;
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
