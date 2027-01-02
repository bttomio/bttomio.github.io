/* ===== Negociação entre equipes =====
   Cada equipe publica ofertas de compra ou venda. Quando alguém aceita, o negócio fecha
   e o preço dele passa a ser a cotação da ação. As equipes do computador usam as mesmas regras. */
const LIMITE=.1, TEMPO=180; // variação máxima em relação ao preço de referência; duração em segundos
const arred=x=>Math.round(x*100)/100;
function abrePregao(pr,nome){
  const ref=Object.fromEntries(ACOES.map((a,i)=>[a.t,pr[i]])),nomes=['Capivaras','Quero-Quero','Gralha Azul','Bugios','Tainhas'].filter(n=>n!==nome);
  const g={ref,ult:{},neg:[],ofs:[],prox:1,seg:TEMPO,sel:ACOES[0].t,fim:false};
  // cada equipe do computador tem uma carteira e a própria opinião sobre quanto vale cada ação
  g.robos=nomes.map(n=>{const q={},vale={};for(const a of ACOES){if(Math.random()<.6)q[a.t]=Math.max(2,Math.round(4000+Math.random()*9000)/ref[a.t]|0);vale[a.t]=ref[a.t]*(1+(Math.random()+Math.random()-1)*.09)}return{nome:n,q,cx:40000,vale}});
  for(let k=0;k<90;k++)robos(g,null);
  return g;
}
const faixa=(g,t)=>[Math.ceil(g.ref[t]*(1-LIMITE)*100-1e-6)/100,Math.floor(g.ref[t]*(1+LIMITE)*100+1e-6)/100];
// o que a equipe ainda pode usar, descontado o que já prometeu em ofertas abertas
function livre(g,c,eq,t){let q=c.q[t]||0,cx=c.cx;for(const o of g.ofs)if(o.eq===eq){if(o.lado==='compra')cx-=o.p*o.q;else if(o.t===t)q-=o.q}return{q,cx:arred(cx)}}
// devolve uma mensagem de erro, ou nada quando deu certo
function oferece(g,o,c){
  if(g.fim)return 'A negociação já terminou.';
  const [lo,hi]=faixa(g,o.t),l=livre(g,c,o.eq,o.t);o.p=arred(o.p);
  if(!Number.isInteger(o.q)||o.q<1)return 'Digite a quantidade de ações.';
  if(!(o.p>=lo&&o.p<=hi))return `O preço precisa ficar entre R$ ${lo.toFixed(2).replace('.',',')} e R$ ${hi.toFixed(2).replace('.',',')}.`;
  if(o.lado==='venda'&&l.q<o.q)return `A equipe só tem ${l.q} ações livres para vender.`;
  if(o.lado==='compra'&&l.cx<o.q*o.p)return 'Falta dinheiro na Selic para essa compra.';
  g.ofs.push({...o,id:g.prox++,seg:g.seg});
}
function aceita(g,id,c,eq){
  const o=g.ofs.find(x=>x.id===id);if(!o||g.fim)return 'Outra equipe foi mais rápida: essa oferta já saiu.';
  if(o.eq===eq)return 'A oferta é da própria equipe.';
  const l=livre(g,c,eq,o.t),tot=arred(o.p*o.q),vende=o.lado==='venda';
  if(vende?l.cx<tot:l.q<o.q)return vende?'Falta dinheiro na Selic para essa compra.':'A equipe não tem ações suficientes.';
  const dono=o.eq===g.eu?.nome?g.eu:g.robos.find(r=>r.nome===o.eq),comp=vende?c:dono,vend=vende?dono:c;
  comp.cx=arred(comp.cx-tot);vend.cx=arred(vend.cx+tot);
  comp.q[o.t]=(comp.q[o.t]||0)+o.q;vend.q[o.t]-=o.q;if(!vend.q[o.t])delete vend.q[o.t];
  g.ofs=g.ofs.filter(x=>x!==o);g.ult[o.t]=o.p;
  g.neg.unshift({t:o.t,p:o.p,q:o.q,de:vend===c?eq:o.eq,para:comp===c?eq:o.eq});
}
// uma jogada de uma equipe do computador. eu: a equipe do estudante, ou nada na preparação
function robos(g,eu){
  const r=g.robos[Math.floor(Math.random()*g.robos.length)],meu=eu&&eu.nome;
  g.ofs=g.ofs.filter(o=>o.eq===meu||o.seg-g.seg<75);
  // ofertas do estudante são olhadas primeiro
  const boas=g.ofs.filter(o=>o.eq!==r.nome&&(o.lado==='venda'?o.p<=r.vale[o.t]*.995:o.p>=r.vale[o.t]*1.005)).sort((a,b)=>(b.eq===meu)-(a.eq===meu));
  for(const o of boas.slice(0,3)){
    if(o.eq!==meu&&Math.random()<.5)continue;
    g.eu=eu;const er=aceita(g,o.id,r,r.nome);delete g.eu;
    if(!er){for(const x of g.robos)x.vale[o.t]+=(o.p-x.vale[o.t])*.2;return} // todos aprendem com o último negócio
  }
  if(g.ofs.filter(o=>o.eq===r.nome).length>8)return;
  // dá preferência à ação que o estudante está olhando
  const a=eu&&Math.random()<.6?ACOES.find(x=>x.t===g.sel):ACOES[Math.floor(Math.random()*ACOES.length)],[lo,hi]=faixa(g,a.t),v=r.vale[a.t];
  const lado=(r.q[a.t]||0)&&Math.random()<.5?'venda':'compra',p=Math.min(hi,Math.max(lo,v*(lado==='venda'?1+Math.random()*.03:1-Math.random()*.03)));
  let q=Math.max(1,Math.round((1500+Math.random()*4000)/p));if(lado==='venda')q=Math.min(q,livre(g,r,r.nome,a.t).q);
  oferece(g,{eq:r.nome,lado,t:a.t,q,p},r);
}
