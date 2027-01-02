/* ===== Motor do simulador: ações, cartas e algoritmo de preços =====
   Retorno de cada ação em uma rodada (trimestre):
   r = Selic do trimestre + prêmio de risco
     + soma(sensibilidade da ação × força do fator nas cartas) × intensidade
     + eco da rodada anterior (o mercado prolonga ou corrige o movimento)
     + oscilação geral do mercado + oscilação própria da empresa
   Tudo sai do código da rodada: o mesmo código dá o mesmo resultado em qualquer aparelho. */
const FAT = {
  M:['Mercado otimista','Medo no mercado'], D:['Dólar mais caro','Dólar mais barato'],
  J:['Juros em alta','Juros em queda'], P:['Petróleo mais caro','Petróleo mais barato'],
  F:['Minério de ferro mais caro','Minério de ferro mais barato'], G:['Grãos mais caros','Grãos mais baratos'],
  C:['Famílias gastando mais','Famílias gastando menos'], E:['Energia escassa','Energia farta']
};
// nomes dos fatores no arquivo baralho.json e letra usada aqui
const NOMEF={mercado:'M',dolar:'D',juros:'J',petroleo:'P',minerio:'F',graos:'G',consumo:'C',energia:'E'};
/* As empresas e as cartas ficam em baralho.json. Edite por editor.html, não por aqui. */
let ACOES=[],CARTAS=[],VIES=[],BAR=null,IMP='2';
const num=v=>typeof v==='number'&&isFinite(v);
// devolve a lista de problemas do arquivo; vazia quando está tudo certo
function valida(B){
  const er=[];if(!B||!Array.isArray(B.empresas)||!Array.isArray(B.cartas))return ['O arquivo precisa ter as listas "empresas" e "cartas".'];
  const cods=new Set(),ids=new Set();
  const fs=(o,mx,q)=>{for(const k in o||{}){if(!NOMEF[k])er.push(`${q}: o fator "${k}" não existe.`);else if(!num(o[k])||Math.abs(o[k])>mx)er.push(`${q}: o fator "${k}" deve ficar entre -${mx} e ${mx}.`)}};
  for(const a of B.empresas){const q='Empresa '+(a.codigo||a.nome||'sem nome');if(!a.codigo||!a.nome)er.push(q+': falta o código ou o nome.');if(cods.has(a.codigo))er.push(q+': código repetido.');cods.add(a.codigo);if(!num(a.preco)||a.preco<=0)er.push(q+': o preço deve ser maior que zero.');fs(a.sensibilidade,10,q)}
  for(const c of B.cartas){const q='Carta '+(c.titulo||'sem título');if(!c.id||!c.titulo||!c.texto||!c.porque)er.push(q+': preencha título, notícia e explicação.');if(ids.has(c.id))er.push(q+': identificador repetido.');ids.add(c.id);if(!['bom','ruim','misto'].includes(c.tom))er.push(q+': escolha o tipo de impacto.');fs(c.fatores,3,q);
    for(const t in c.empresas||{}){if(!cods.has(t))er.push(`${q}: a empresa ${t} não existe.`);else if(!num(c.empresas[t])||Math.abs(c.empresas[t])>40)er.push(`${q}: o efeito em ${t} deve ficar entre -40 e 40.`)}
    if(!num(c.selic||0)||Math.abs(c.selic||0)>3)er.push(q+': a Selic pode mudar no máximo 3 pontos.')}
  const jogo=B.empresas.filter(a=>a.emJogo).length;
  if(jogo<4||jogo>30)er.push('Deixe de 4 a 30 empresas em jogo.');
  if(B.cartas.length<10)er.push('O baralho precisa de pelo menos 10 cartas.');
  return er;
}
const letras=o=>Object.fromEntries(Object.entries(o||{}).map(([k,v])=>[NOMEF[k],v]));
const lerEmp=a=>({t:a.codigo,n:a.nome,set:a.setor||'',cid:a.cidade||'',p:a.preco,d:a.descricao||'',s:letras(a.sensibilidade)});
const lerCarta=c=>({id:c.id,t:c.titulo,x:c.texto,q:c.porque,tom:c.tom,i:c.figura,g:c.tema||c.id,f:letras(c.fatores),a:c.empresas||{},selic:c.selic||0});
function prepara(B){
  BAR=B;ACOES=B.empresas.filter(a=>a.emJogo).map(lerEmp);CARTAS=B.cartas.map(lerCarta);
  // viés médio do baralho, descontado para que nenhuma ação seja melhor só por causa das cartas
  VIES=ACOES.map(a=>CARTAS.reduce((s,c)=>s+efeito(a,c),0)/CARTAS.length*NC);
  IMP=b32(hash(JSON.stringify([ACOES,CARTAS])),1); // impressão digital do baralho, vai no código da partida
}
// roteiro do professor: fica fora do cálculo e do que vai para os aparelhos das equipes
const ROTEIRO=['contexto','impactos','pergunta'];
const completa=(B,orig)=>{for(const c of B.cartas){const o=orig.cartas.find(x=>x.id===c.id);if(o&&ROTEIRO.every(k=>c[k]===undefined))for(const k of ROTEIRO)c[k]=o[k]}return B};
const semRoteiro=B=>({...B,cartas:B.cartas.map(c=>{const d={...c};for(const k of ROTEIRO)delete d[k];return d})});
// quem mais sobe e quem mais cai com a carta, na média e sem contar o acaso
function efeitos(c){const l=ACOES.map(a=>[a.n,efeito(a,c)]).sort((x,y)=>y[1]-x[1]);return{sobem:l.filter(x=>x[1]>=2).slice(0,4).map(x=>x[0]),caem:l.filter(x=>x[1]<=-2).reverse().slice(0,4).map(x=>x[0])}}
// texto do baralho.json: um item por bloco, fácil de ler e comparar
function texto(B){const it=o=>'    {\n'+Object.entries(o).map(([k,v])=>'      '+JSON.stringify(k)+': '+(v&&typeof v==='object'?'{'+Object.entries(v).map(([a,b])=>JSON.stringify(a)+': '+b).join(', ')+'}':JSON.stringify(v))).join(',\n')+'\n    }';
  return `{\n  "versao": 1,\n  "cotacoesDe": ${JSON.stringify(B.cotacoesDe||'')},\n  "empresas": [\n${B.empresas.map(it).join(',\n')}\n  ],\n  "cartas": [\n${B.cartas.map(it).join(',\n')}\n  ]\n}\n`}
const SELIC0 = 13.75, ALF = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 32 sinais, sem 0, 1, I e O
const PROB = [.5, .38, .12]; // chance de sair 1, 2 ou 3 cartas
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;h=Math.imul(h,3266489909);return(h^h>>>16)>>>0}
function dado(s){let a=hash(s);return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const sino=r=>{let s=0;for(let i=0;i<12;i++)s+=r();return s-6}; // aproxima a curva normal só com somas
const b32=(n,k)=>{let s='';while(k--){s=ALF[n%32]+s;n=Math.floor(n/32)}return s};
const limpa=s=>String(s||'').toUpperCase().replace(/[^0-9A-Z]/g,'').replace(/O/g,'Q').replace(/[01I]/g,'');
const sorte=k=>{const a=new Uint8Array(k);crypto.getRandomValues(a);return[...a].map(x=>ALF[x%32]).join('')};
// códigos: partida (5 sinais), rodada (6) e resultado (7). Os últimos sinais conferem erros de digitação
function novaPartida(rod){const c=sorte(2)+ALF[rod]+IMP;return c+b32(hash('p'+c),1)}
function lePartida(s){const c=limpa(s);if(c.length!==5||b32(hash('p'+c.slice(0,4)),1)!==c[4])return null;const rod=ALF.indexOf(c[2]);return rod>=3&&rod<=12?{cod:c,rod,outro:c[3]!==IMP}:null}
const confRod=(p,n,c)=>b32(hash(p+'r'+n+c),2);
const novaRodada=(p,n)=>{const c=sorte(4);return c+confRod(p,n,c)};
const validaRodada=(p,n,s)=>{const c=limpa(s);return c.length===6&&confRod(p,n,c.slice(0,4))===c.slice(4)?c:null};
function codResultado(p,n,v){const u=Math.min(Math.round(v),33554431),c=b32((u+hash(p+'m'+n))%33554432,5);return c+b32(hash(p+'v'+n+c),2)}
function leResultado(p,n,s){const c=limpa(s);if(c.length!==7||b32(hash(p+'v'+n+c.slice(0,5)),2)!==c.slice(5))return null;let m=0;for(const x of c.slice(0,5))m=m*32+ALF.indexOf(x);return(m-hash(p+'m'+n)%33554432+33554432)%33554432}
function efeito(ac,c){let v=c.a&&c.a[ac.t]||0;for(const k in c.f)v+=(ac.s[k]||0)*c.f[k];return v}
const NC=PROB[0]+2*PROB[1]+3*PROB[2];
const centavo=x=>Math.max(.01,Math.round(x*100)/100);
// refaz a partida inteira a partir dos códigos já liberados
// cot[n]: cotações no fim da negociação da rodada n, quando houve
function mundo(p,cods,cot={}){
  let selic=SELIC0, pr=ACOES.map(a=>a.p), eco=ACOES.map(()=>0), usadas=new Set();
  const fim=(n,pr)=>ACOES.map((a,i)=>cot[n]&&cot[n][a.t]||pr[i]);
  const R=[{n:1,cartas:[],pr,fim:fim(1,pr),va:pr.map(()=>0),pq:pr.map(()=>[]),selic,rf:0}];
  cods.forEach((cod,k)=>{
    const r=dado(p+'|'+(k+2)+'|'+cod), x=r(), q=x<PROB[0]?1:x<PROB[0]+PROB[1]?2:3, cartas=[];
    for(let j=0;j<q;j++){
      let op=CARTAS.filter(c=>!usadas.has(c.id)&&!cartas.some(d=>d.g===c.g));
      if(!op.length)op=CARTAS;
      const c=op[Math.floor(r()*op.length)];usadas.add(c.id);cartas.push({...c,forca:Math.round((.75+r()*.5)*100)/100});
    }
    const rf=Math.pow(1+selic/100,.25)-1, ab=R[k].fim, mk=sino(r)*2, ek=(r()-.5)*.7, va=[],pq=[],novo=[],choque=[];
    ACOES.forEach((a,i)=>{
      const m={};let ch=0;
      const soma=(l,v)=>{m[l]=(m[l]||0)+v;ch+=v};
      for(const c of cartas){
        for(const f in c.f)if(a.s[f])soma(FAT[f][c.f[f]>0?0:1],a.s[f]*c.f[f]*c.forca);
        if(c.a&&c.a[a.t])soma(c.t,c.a[a.t]*c.forca);
      }
      const ec=eco[i]*ek, ruido=mk*a.s.M/3.5+sino(r)*3.5;
      const base=rf*100+.3*a.s.M-VIES[i];
      // metade do que a negociação afastou do preço de referência volta na rodada seguinte
      const volta=(pr[i]/ab[i]-1)*50;
      let y=base+ch+ec+ruido+volta;
      y=Math.max(-55,Math.min(45,Math.round(y*100)/100));
      novo.push(centavo(ab[i]*(1+y/100)));
      va.push(novo[i]/ab[i]-1);choque.push(ch);
      const o=Object.entries(m);if(Math.abs(ec)>=1.5)o.push([ec*eco[i]>0?'Continuação da rodada anterior':'Correção da rodada anterior',ec]);
      if(Math.abs(volta)>=1)o.push(['Ajuste depois da negociação',volta]);
      o.push(['Oscilação do dia a dia',ruido],['Rendimento normal do período',base]);
      pq.push(o.filter(e=>Math.abs(e[1])>=1).sort((u,v)=>Math.abs(v[1])-Math.abs(u[1])).slice(0,4));
    });
    eco=choque;pr=novo;
    for(const c of cartas)selic+=c.selic||0;
    selic=Math.max(2,Math.min(25,selic));
    R.push({n:k+2,cartas,pr,fim:fim(k+2,pr),va,pq,selic,rf});
  });
  return R;
}
if(typeof module!=='undefined')module.exports={valida,prepara,texto,mundo,novaPartida,lePartida,novaRodada,validaRodada,codResultado,leResultado,get ACOES(){return ACOES},get CARTAS(){return CARTAS}};
