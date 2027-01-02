-- Simulador da Bolsa: banco de dados da partida.
-- Cole tudo no SQL Editor do Supabase e clique em Run. Pode rodar de novo sem perder nada.
-- No fim aparece a senha da área do professor. Anote: ela não fica guardada em lugar nenhum.
-- As tabelas ficam fechadas. A página só conversa com a função "bolsa", que confere a chave de cada aparelho.
create schema if not exists bolsa_dados;
revoke all on schema bolsa_dados from public;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists bolsa_dados.partida (
  cod text primary key, chave text not null, rod int not null, bar jsonb not null,
  cods jsonb not null default '[]', cot jsonb not null default '{}', fase text not null default 'aberta',
  ref jsonb not null default '{}', neg_fim timestamptz, ver bigint not null default 1, criada timestamptz not null default now());
create table if not exists bolsa_dados.equipe (
  id bigint generated always as identity primary key, cod text not null references bolsa_dados.partida on delete cascade,
  nome text not null, chave text not null, cart jsonb not null default '{}', fech int not null default 0);
create unique index if not exists equipe_nome on bolsa_dados.equipe (cod, lower(nome));
create table if not exists bolsa_dados.oferta (
  id bigint generated always as identity primary key, cod text not null references bolsa_dados.partida on delete cascade,
  eq bigint not null references bolsa_dados.equipe on delete cascade, lado text not null, t text not null, q int not null, p numeric not null);
create index if not exists oferta_cod on bolsa_dados.oferta (cod);
create table if not exists bolsa_dados.negocio (
  id bigint generated always as identity primary key, cod text not null references bolsa_dados.partida on delete cascade,
  rodada int not null, t text not null, q int not null, p numeric not null, de text not null, para text not null);
create index if not exists negocio_cod on bolsa_dados.negocio (cod, rodada);
-- área do professor: senha embaralhada, acessos abertos, tentativas erradas e baralho publicado
create table if not exists bolsa_dados.senha (um boolean primary key default true check (um), h text not null);
create table if not exists bolsa_dados.acesso (h text primary key, ate timestamptz not null);
create table if not exists bolsa_dados.erro_senha (em timestamptz not null default now());
create table if not exists bolsa_dados.baralho (um boolean primary key default true check (um), b jsonb not null);
alter table bolsa_dados.senha enable row level security;
alter table bolsa_dados.acesso enable row level security;
alter table bolsa_dados.erro_senha enable row level security;
alter table bolsa_dados.baralho enable row level security;
alter table bolsa_dados.partida enable row level security;
alter table bolsa_dados.equipe enable row level security;
alter table bolsa_dados.oferta enable row level security;
alter table bolsa_dados.negocio enable row level security;

-- cria uma senha nova. Só quem entra no painel do Supabase consegue chamar
create or replace function bolsa_dados.nova_senha() returns text language plpgsql set search_path = '' as $$
declare s text := ''; b bytea := extensions.gen_random_bytes(12);
begin
  for i in 0..11 loop
    if i in (4, 8) then s := s || '-'; end if;
    s := s || substr('23456789abcdefghjkmnpqrstuvwxyz2', get_byte(b, i) % 32 + 1, 1);
  end loop;
  insert into bolsa_dados.senha(h) values (extensions.crypt(s, extensions.gen_salt('bf', 10))) on conflict (um) do update set h = excluded.h;
  delete from bolsa_dados.acesso; delete from bolsa_dados.erro_senha;
  return 'Senha da área do professor: ' || s;
end $$;
revoke all on function bolsa_dados.nova_senha() from public;

create or replace function public.bolsa(acao text, d jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c text := d->>'cod'; h text := encode(sha256(convert_to(coalesce(d->>'chave',''),'UTF8')),'hex');
  m bolsa_dados.partida; e bolsa_dados.equipe; o bolsa_dados.oferta; comp bolsa_dados.equipe; vend bolsa_dados.equipe;
  prof boolean := false; n int; r text; q0 int; cx0 numeric; lq int; lc numeric; tot numeric; dono boolean; tk text; v_q int; v_p numeric; v_t text; x numeric;
begin
  -- área do professor
  if acao = 'baralho' then return jsonb_build_object('b', (select b from bolsa_dados.baralho)); end if;
  if acao = 'login' then
    delete from bolsa_dados.erro_senha where em < now() - interval '10 minutes';
    if (select count(*) from bolsa_dados.erro_senha) >= 20 then return '{"erro":"espera"}'; end if;
    if not exists (select 1 from bolsa_dados.senha s where s.h = extensions.crypt(left(coalesce(d->>'senha',''), 72), s.h)) then
      insert into bolsa_dados.erro_senha default values; return '{"erro":"senha"}';
    end if;
    tk := encode(extensions.gen_random_bytes(24), 'hex');
    delete from bolsa_dados.acesso where ate < now();
    insert into bolsa_dados.acesso values (encode(sha256(convert_to(tk,'UTF8')),'hex'), now() + interval '12 hours');
    return jsonb_build_object('tk', tk);
  end if;
  dono := exists (select 1 from bolsa_dados.acesso where bolsa_dados.acesso.h = encode(sha256(convert_to(coalesce(d->>'tk',''),'UTF8')),'hex') and ate > now());
  if acao in ('acesso','sair','salvar_baralho','trocar_senha','criar') and not dono then return '{"erro":"acesso"}'; end if;
  if acao = 'acesso' then return '{"ok":true}'; end if;
  if acao = 'sair' then delete from bolsa_dados.acesso where bolsa_dados.acesso.h = encode(sha256(convert_to(d->>'tk','UTF8')),'hex'); return '{"ok":true}'; end if;
  if acao = 'salvar_baralho' then
    if length(d->>'b') > 200000 or jsonb_typeof(d->'b'->'cartas') is distinct from 'array' or jsonb_typeof(d->'b'->'empresas') is distinct from 'array' then return '{"erro":"dados"}'; end if;
    insert into bolsa_dados.baralho(b) values (d->'b') on conflict (um) do update set b = excluded.b;
    return '{"ok":true}';
  end if;
  if acao = 'trocar_senha' then
    if length(d->>'nova') not between 10 and 72 then return '{"erro":"curta"}'; end if;
    if not exists (select 1 from bolsa_dados.senha s where s.h = extensions.crypt(left(coalesce(d->>'senha',''), 72), s.h)) then return '{"erro":"senha"}'; end if;
    update bolsa_dados.senha set h = extensions.crypt(d->>'nova', extensions.gen_salt('bf', 10)) where um;
    delete from bolsa_dados.acesso where bolsa_dados.acesso.h <> encode(sha256(convert_to(d->>'tk','UTF8')),'hex');
    return '{"ok":true}';
  end if;
  if acao = 'criar' then
    delete from bolsa_dados.partida where criada < now() - interval '7 days';
    if (select count(*) from bolsa_dados.partida) >= 300 then return '{"erro":"cheio"}'; end if;
    if c !~ '^[2-9A-Z]{4}$' or length(d->>'chave') < 12 or (d->>'rod')::int not between 3 and 12 or length(d->>'bar') > 200000 then return '{"erro":"dados"}'; end if;
    insert into bolsa_dados.partida(cod, chave, rod, bar) values (c, h, (d->>'rod')::int, d->'bar') on conflict do nothing;
    if not found then return '{"erro":"repetido"}'; end if;
    return '{"ok":true}';
  end if;

  -- quem só consulta não trava a partida; quem muda algo espera a vez
  if acao = 'estado' then select * into m from bolsa_dados.partida where cod = c;
  else select * into m from bolsa_dados.partida where cod = c for update; end if;
  if m.cod is null then return '{"erro":"partida"}'; end if;
  n := jsonb_array_length(m.cods) + 1; r := n::text;

  if acao = 'entrar' then
    if length(d->>'chave') < 12 or length(trim(d->>'nome')) not between 1 and 28 then return '{"erro":"dados"}'; end if;
    if m.fase = 'fim' then return '{"erro":"terminou"}'; end if;
    if (select count(*) from bolsa_dados.equipe where cod = c) >= 40 then return '{"erro":"cheio"}'; end if;
    insert into bolsa_dados.equipe(cod, nome, chave) values (c, trim(d->>'nome'), h) on conflict do nothing returning * into e;
    if e.id is null then return '{"erro":"nome"}'; end if;
    update bolsa_dados.partida set ver = ver + 1 where cod = c;
    return jsonb_build_object('id', e.id, 'rod', m.rod, 'bar', m.bar);
  end if;

  if d ? 'eq' then
    select * into e from bolsa_dados.equipe where id = (d->>'eq')::bigint and cod = c and chave = h;
    if e.id is null then return '{"erro":"equipe"}'; end if;
  elsif m.chave = h then prof := true;
  else return '{"erro":"chave"}'; end if;

  if acao = 'estado' then
    if (d->>'ver')::bigint = m.ver then
      return jsonb_build_object('ver', m.ver, 'resta', greatest(0, ceil(extract(epoch from m.neg_fim - now()))));
    end if;
    return jsonb_build_object('ver', m.ver, 'rod', m.rod, 'cods', m.cods, 'cot', m.cot, 'fase', m.fase, 'ref', m.ref,
      'resta', greatest(0, ceil(extract(epoch from m.neg_fim - now()))),
      'bar', case when d ? 'bar' then m.bar end,
      'cart', e.cart, 'fech', e.fech,
      'eqs', (select coalesce(jsonb_agg(case when prof or m.fase = 'fim'
          then jsonb_build_object('id', id, 'n', nome, 'fech', fech, 'cart', cart)
          else jsonb_build_object('n', nome, 'fech', fech) end order by id), '[]') from bolsa_dados.equipe where cod = c),
      'ofs', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'eq', g.nome, 'lado', f.lado, 't', f.t, 'q', f.q, 'p', f.p) order by f.id), '[]')
        from bolsa_dados.oferta f join bolsa_dados.equipe g on g.id = f.eq where f.cod = c),
      'neg', (select coalesce(jsonb_agg(jsonb_build_object('t', t, 'q', q, 'p', p, 'de', de, 'para', para) order by id desc), '[]')
        from bolsa_dados.negocio where cod = c and rodada = n));
  end if;

  -- ações do professor
  if acao in ('avancar','negociar','encerrar','fim','remover','apagar') then
    if not prof then return '{"erro":"chave"}'; end if;
    if acao = 'apagar' then delete from bolsa_dados.partida where cod = c; return '{"ok":true}'; end if;
    if acao = 'remover' then delete from bolsa_dados.equipe where id = (d->>'id')::bigint and cod = c;
    else
      if (d->>'rodada')::int <> n then return '{"erro":"rodada"}'; end if;
      if acao = 'negociar' then
        if m.fase <> 'aberta' or n >= m.rod then return '{"erro":"fase"}'; end if;
        update bolsa_dados.partida set fase = 'negocia', ref = d->'ref', neg_fim = now() + make_interval(secs => least(900, greatest(30, (d->>'seg')::int))) where cod = c;
      else
        if m.fase = 'negocia' then -- a cotação final é o preço do último negócio de cada ação
          update bolsa_dados.partida set cot = jsonb_set(cot, array[r], (select coalesce(jsonb_object_agg(t, p), '{}') from
            (select distinct on (t) t, p from bolsa_dados.negocio where cod = c and rodada = n order by t, id desc) u)) where cod = c;
        end if;
        delete from bolsa_dados.oferta where cod = c;
        if acao = 'encerrar' then
          if m.fase <> 'negocia' then return '{"erro":"fase"}'; end if;
          update bolsa_dados.partida set fase = 'pos', neg_fim = null where cod = c;
        elsif acao = 'avancar' then
          if n >= m.rod or (d->>'rc') !~ '^[2-9A-Z]{6}$' then return '{"erro":"fase"}'; end if;
          update bolsa_dados.partida set cods = cods || to_jsonb(d->>'rc'), fase = 'aberta', neg_fim = null where cod = c;
        else
          if n < m.rod then return '{"erro":"fase"}'; end if;
          update bolsa_dados.partida set fase = 'fim' where cod = c;
        end if;
      end if;
    end if;
    update bolsa_dados.partida set ver = ver + 1 where cod = c;
    return '{"ok":true}';
  end if;

  -- ações das equipes
  if e.id is null then return '{"erro":"equipe"}'; end if;
  if acao = 'salvar' then -- carteira da rodada, comprada ou vendida ao preço cotado
    if (d->>'rodada')::int <> n then return '{"erro":"rodada"}'; end if;
    if e.fech >= n or not (m.fase = 'aberta' or (m.fase = 'negocia' and not e.cart ? r)) then return '{"erro":"fechada"}'; end if;
    if jsonb_typeof(d->'q') is distinct from 'object' or length(d->>'q') > 2000 or (d->>'cx')::numeric not between 0 and 1e9
      or exists (select 1 from jsonb_each_text(d->'q') u where u.value !~ '^[0-9]{1,9}$') then return '{"erro":"dados"}'; end if;
    update bolsa_dados.equipe set cart = jsonb_set(cart, array[r], jsonb_build_object('q', d->'q', 'cx', round((d->>'cx')::numeric, 2))),
      fech = case when (d->>'fechar')::boolean then n else fech end where id = e.id;
    update bolsa_dados.partida set ver = ver + 1 where cod = c;
    return '{"ok":true}';
  end if;

  if acao in ('ofertar','aceitar','cancelar') then
    if m.fase <> 'negocia' or now() >= m.neg_fim then return '{"erro":"encerrada"}'; end if;
    if acao = 'cancelar' then delete from bolsa_dados.oferta where id = (d->>'id')::bigint and eq = e.id;
    else
      if not e.cart ? r then return '{"erro":"carteira"}'; end if;
      if acao = 'aceitar' then
        select * into o from bolsa_dados.oferta where id = (d->>'id')::bigint and cod = c;
        if o.id is null then return '{"erro":"saiu"}'; end if;
        if o.eq = e.id then return '{"erro":"propria"}'; end if;
        v_t := o.t; v_q := o.q; v_p := o.p;
      else
        v_t := d->>'t'; v_q := (d->>'q')::int; v_p := round((d->>'p')::numeric, 2); x := (m.ref->>v_t)::numeric;
        if x is null or v_q not between 1 and 10000000 or d->>'lado' not in ('venda','compra') then return '{"erro":"dados"}'; end if;
        if v_p < ceil(x * 90 - 0.000001) / 100 or v_p > floor(x * 110 + 0.000001) / 100 then return '{"erro":"faixa"}'; end if;
        if (select count(*) from bolsa_dados.oferta where eq = e.id) >= 20 then return '{"erro":"muitas"}'; end if;
      end if;
      -- o que a equipe tem livre, fora o que já prometeu em ofertas abertas
      q0 := coalesce((e.cart->r->'q'->>v_t)::int, 0); cx0 := (e.cart->r->>'cx')::numeric;
      select coalesce(sum(f.q) filter (where f.lado = 'venda' and f.t = v_t), 0), coalesce(sum(round(f.q * f.p, 2)) filter (where f.lado = 'compra'), 0)
        into lq, lc from bolsa_dados.oferta f where f.eq = e.id;
      tot := round(v_q * v_p, 2);
      if (acao = 'ofertar' and d->>'lado' = 'venda') or (acao = 'aceitar' and o.lado = 'compra') then
        if q0 - lq < v_q then return '{"erro":"acoes"}'; end if;
      elsif cx0 - lc < tot then return '{"erro":"dinheiro"}'; end if;
      if acao = 'ofertar' then
        insert into bolsa_dados.oferta(cod, eq, lado, t, q, p) values (c, e.id, d->>'lado', v_t, v_q, v_p);
      else
        select * into comp from bolsa_dados.equipe where id = case when o.lado = 'venda' then e.id else o.eq end;
        select * into vend from bolsa_dados.equipe where id = case when o.lado = 'venda' then o.eq else e.id end;
        update bolsa_dados.equipe set cart = jsonb_set(jsonb_set(cart, array[r,'cx'], to_jsonb((cart->r->>'cx')::numeric - tot)),
          array[r,'q',v_t], to_jsonb(coalesce((cart->r->'q'->>v_t)::int, 0) + v_q)) where id = comp.id;
        update bolsa_dados.equipe set cart = jsonb_set(jsonb_set(cart, array[r,'cx'], to_jsonb((cart->r->>'cx')::numeric + tot)),
          array[r,'q',v_t], to_jsonb((cart->r->'q'->>v_t)::int - v_q)) where id = vend.id;
        delete from bolsa_dados.oferta where id = o.id;
        insert into bolsa_dados.negocio(cod, rodada, t, q, p, de, para) values (c, n, v_t, v_q, v_p, vend.nome, comp.nome);
      end if;
    end if;
    update bolsa_dados.partida set ver = ver + 1 where cod = c;
    return '{"ok":true}';
  end if;
  return '{"erro":"acao"}';
end $$;
revoke all on function public.bolsa(text, jsonb) from public;
grant execute on function public.bolsa(text, jsonb) to anon, authenticated;
notify pgrst, 'reload schema';
select 'Pronto! ' || case when exists (select 1 from bolsa_dados.senha) then 'A senha do professor continua a mesma.' else bolsa_dados.nova_senha() end as resultado;
