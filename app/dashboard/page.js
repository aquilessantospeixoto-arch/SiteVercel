'use client';

import {useEffect, useMemo, useState} from 'react';
import {PRODUCTS, productKeys} from '../../lib/products.mjs';

const NAVIGATION = [
  {id: 'overview', icon: '▣', label: 'Visão geral'},
  {id: 'create', icon: '✦', label: 'Gerar licenças'},
  {id: 'licenses', icon: '⚿', label: 'Gerenciar keys'},
  {id: 'users', icon: '♙', label: 'Usuários e bans'},
];
const PAGE_TITLES = {
  overview: 'Visão geral',
  create: 'Gerar licenças',
  licenses: 'Gerenciar keys',
  users: 'Usuários e banimentos',
};
const dateLabel = (date) => date ? new Date(date).toLocaleString('pt-BR') : '—';

export default function Dashboard() {
  const [password, setPassword] = useState('');
  const [logged, setLogged] = useState(false);
  const [error, setError] = useState('');
  const [keys, setKeys] = useState([]);
  const [days, setDays] = useState('30');
  const [count, setCount] = useState('1');
  const [custom, setCustom] = useState('');
  const [note, setNote] = useState('');
  const [created, setCreated] = useState([]);
  const [busy, setBusy] = useState(false);
  const [users, setUsers] = useState([]);
  const [product, setProduct] = useState('menu');
  const [passwordUser, setPasswordUser] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState('');
  const [section, setSection] = useState('overview');
  const [query, setQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const visibleKeys = productKeys(keys, product);
  const productLabel = PRODUCTS[product].label;
  const activated = visibleKeys.filter(k => k.redeemed_at).length;
  const available = visibleKeys.filter(k => !k.redeemed_at && k.status === 'active').length;
  const revoked = visibleKeys.filter(k => k.status === 'revoked').length;
  const recentKeys = visibleKeys.slice(0, 5);
  const filteredKeys = useMemo(() => visibleKeys.filter(k => {
    const searchMatches = !query.trim() || [k.license_key, k.username, k.note]
      .some(value => String(value || '').toLowerCase().includes(query.trim().toLowerCase()));
    const statusMatches = filterStatus === 'all' ||
      (filterStatus === 'revoked' && k.status === 'revoked') ||
      (filterStatus === 'activated' && k.status === 'active' && !!k.redeemed_at) ||
      (filterStatus === 'available' && k.status === 'active' && !k.redeemed_at);
    return searchMatches && statusMatches;
  }), [visibleKeys, query, filterStatus]);

  function selectProduct(value) {
    if (busy) return;
    setProduct(value);
    setCreated([]);
    setCustom('');
    setNote('');
    setError('');
    setQuery('');
    setFilterStatus('all');
  }

  function navigate(next) {
    if (!NAVIGATION.some(item => item.id === next)) return;
    setSection(next);
    setError('');
    if (window.location.hash !== '#' + next) window.history.pushState(null, '', '#' + next);
    window.scrollTo({top: 0, behavior: 'auto'});
  }

  async function api(path, method = 'GET', body) {
    const response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: {'Content-Type': 'application/json'},
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Falha na requisição');
    return data;
  }

  async function load() {
    try {
      const data = await api('/api/admin/keys');
      setKeys(data.keys || []);
      setLogged(true);
      try {
        const accounts = await api('/api/admin/accounts');
        setUsers(accounts.users || []);
      } catch (e) { setError(e.message); }
    } catch (e) { setLogged(false); }
  }

  useEffect(() => { load(); }, []);
  useEffect(() => {
    function syncHash() {
      const next = window.location.hash.slice(1);
      setSection(NAVIGATION.some(item => item.id === next) ? next : 'overview');
    }
    syncHash();
    window.addEventListener('hashchange', syncHash);
    window.addEventListener('popstate', syncHash);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('popstate', syncHash);
    };
  }, []);

  async function login(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/login', 'POST', {password});
      setPassword('');
      await load();
    } catch (e) { setError(e.message); }
  }

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/admin/keys', 'POST', {
        days: days === 'lifetime' ? null : Number(days),
        count: Number(count), key: custom, note, product,
      });
      setCreated(data.keys);
      setCustom('');
      await load();
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function banUser(username, banned) {
    const reason = banned ? '' : prompt('Qual o motivo do banimento de ' + username + '?');
    if (!banned && (reason === null || reason.trim().length < 3)) return;
    setError('');
    try {
      await api('/api/admin/accounts', 'PATCH', {username, action: banned ? 'unban' : 'ban', reason});
      await load();
    } catch (e) { setError(e.message); }
  }

  async function saveAccountPassword(e) {
    e.preventDefault();
    setPasswordBusy(true);
    setPasswordNotice('');
    try {
      await api('/api/admin/account-password', 'POST', {username: passwordUser, password: newPassword});
      setPasswordNotice('Senha definida para ' + passwordUser + '. As sessões anteriores foram encerradas.');
      setPasswordUser('');
    } catch (e) { setPasswordNotice(e.message); }
    finally { setNewPassword(''); setPasswordBusy(false); }
  }

  async function action(id, act) {
    if (act === 'delete' && !confirm('Excluir definitivamente esta licença?')) return;
    setError('');
    try {
      await api('/api/admin/keys', act === 'delete' ? 'DELETE' : 'PATCH',
        act === 'delete' ? {id, product} : {id, action: act, product});
      await load();
    } catch (e) { setError(e.message); }
  }

  async function logout() {
    try { await api('/api/logout', 'POST'); setLogged(false); }
    catch (e) { setError(e.message); }
  }

  function copy(text) { navigator.clipboard.writeText(text).catch(() => setError('Não foi possível copiar.')); }
  function statusLabel(k) { return k.status === 'revoked' ? 'Revogada' : k.redeemed_at ? 'Ativada' : 'Disponível'; }
  function statusClass(k) { return k.status === 'revoked' ? 'red' : k.redeemed_at ? 'blue' : 'green'; }

  if (!logged) return (
    <main className="center">
      <form className="panel login" onSubmit={login}>
        <div className="logo"><img src="/logo-fw.png" alt="FW" className="px-logo" /></div>
        <h1>Painel administrativo</h1>
        <p>Entre com a senha configurada na Vercel.</p>
        <label htmlFor="admin-password">Senha de administrador</label>
        <input id="admin-password" type="password" autoComplete="current-password" value={password}
          onChange={e => setPassword(e.target.value)} placeholder="Sua senha" required />
        <button className="btn">Entrar no painel</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </main>
  );

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><img src="/logo-fw.png" alt="FW Auth" className="px-logo" /></div>
        <div className="sidebar-group">
          <p className="sidebar-caption">PAINEL</p>
          <nav aria-label="Navegação do painel">
            {NAVIGATION.map(item => (
              <a key={item.id} href={'#' + item.id}
                className={'nav-item' + (section === item.id ? ' selected' : '')}
                aria-current={section === item.id ? 'page' : undefined}
                onClick={e => { e.preventDefault(); navigate(item.id); }}>
                <span className="nav-symbol" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>
        </div>
        <button className="ghost logout" onClick={logout}>Sair da conta</button>
      </aside>

      <main className="content">
        <header className="top">
          <div>
            <p className="eyebrow">FW AUTH / {PAGE_TITLES[section].toUpperCase()}</p>
            <h1>{PAGE_TITLES[section]}</h1>
            <p>{section === 'users' ? 'Gerencie contas, acessos e banimentos.' :
              'Gerencie licenças do ' + productLabel + ' em seu painel.'}</p>
          </div>
          <div className="avatar"><img src="/logo-fw.png" alt="FW" className="px-logo" /></div>
        </header>
        {error && <p className="error" role="alert">{error}</p>}

        {section !== 'users' && (
          <div className="product-tabs" role="tablist" aria-label="Produto"
            onKeyDown={e => {
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                if (busy) return;
                const next = product === 'menu' ? 'spoofer' : 'menu';
                selectProduct(next);
                document.getElementById('tab-' + next)?.focus();
              }
            }}>
            {['spoofer', 'menu'].map(value => (
              <button key={value} type="button" role="tab" id={'tab-' + value}
                aria-selected={product === value} aria-controls="product-content"
                tabIndex={product === value ? 0 : -1} disabled={busy}
                onClick={() => selectProduct(value)}>{PRODUCTS[value].label}</button>
            ))}
          </div>
        )}

        <div id="product-content">
          {section === 'overview' && (
            <>
              <section className="stats" aria-label="Estatísticas das licenças">
                <div className="panel stat"><span>Total de licenças</span><strong>{visibleKeys.length}</strong></div>
                <div className="panel stat"><span>Ativadas</span><strong>{activated}</strong></div>
                <div className="panel stat"><span>Disponíveis</span><strong>{available}</strong></div>
                <div className="panel stat"><span>Revogadas</span><strong>{revoked}</strong></div>
              </section>
              <section className="panel section">
                <div className="section-heading">
                  <div><h2>Últimas keys do {productLabel}</h2><p>Acompanhe as cinco licenças mais recentes.</p></div>
                  <button className="ghost" type="button" onClick={() => navigate('licenses')}>Ver todas</button>
                </div>
                <div className="tablewrap">
                  <table><thead><tr><th>Key</th><th>Status</th><th>Usuário</th><th>Data de criação</th></tr></thead>
                    <tbody>
                      {recentKeys.length === 0 && <tr><td colSpan={4}>Nenhuma key cadastrada para este produto.</td></tr>}
                      {recentKeys.map(k => <tr key={k.id}>
                        <td className="key">{k.license_key}</td>
                        <td><span className={'pill ' + statusClass(k)}>{statusLabel(k)}</span></td>
                        <td>{k.username || 'Não informado'}</td>
                        <td>{dateLabel(k.created_at)}</td>
                      </tr>)}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="panel section quick-actions">
                <div><h2>Gerenciamento rápido</h2><p>Crie novas licenças ou gerencie as que já existem.</p></div>
                <div className="quick-buttons">
                  <button className="btn" type="button" onClick={() => navigate('create')}>✦ Gerar keys</button>
                  <button className="ghost" type="button" onClick={() => navigate('licenses')}>⚿ Gerenciar keys</button>
                </div>
              </section>
            </>
          )}

          {section === 'create' && (
            <section className="panel section">
              <h2>✦ Gerar keys do {productLabel}</h2>
              <p>Formato automático: {PRODUCTS[product].prefix}-{days === 'lifetime' ? 'Lifetime' : ({'1':'Diaria','7':'Semanal','15':'Quinzenal','30':'Mensal','90':'Trimestral','180':'Semestral','365':'Anual'}[days] || 'Personalizada')}-ALEATORIO. A validade continua definida pela duração escolhida.</p>
              <form onSubmit={create} className="fields">
                <div><label htmlFor="license-days">Duração após resgate</label>
                  <select id="license-days" value={days} onChange={e => setDays(e.target.value)}>
                    <option value="1">1 dia</option><option value="7">Semanal — 7 dias</option>
                    <option value="15">Quinzenal — 15 dias</option><option value="30">Mensal — 30 dias</option>
                    <option value="90">Trimestral — 90 dias</option><option value="180">Semestral — 180 dias</option>
                    <option value="365">Anual — 365 dias</option><option value="3650">10 anos</option>
                    <option value="lifetime">Lifetime</option>
                  </select>
                </div>
                <div><label htmlFor="license-count">Quantidade (máx. 100)</label>
                  <input id="license-count" type="number" min="1" max="100" required value={count}
                    onChange={e => setCount(e.target.value)} /></div>
                <div><label htmlFor="license-custom">Key personalizada (opcional)</label>
                  <input id="license-custom" placeholder={PRODUCTS[product].prefix + '-MINHA-KEY-001'}
                    value={custom} onChange={e => setCustom(e.target.value)} /></div>
                <div><label htmlFor="license-note">Observação</label>
                  <input id="license-note" placeholder="Cliente VIP" value={note}
                    onChange={e => setNote(e.target.value)} /></div>
                <button className="btn" disabled={busy}>{busy ? 'Criando...' : 'Criar licenças'}</button>
              </form>
              {created.length > 0 && <div className="result" role="status">
                <b>{created.length} key(s) do {productLabel} gerada(s):</b>
                <textarea readOnly aria-label="Keys geradas" value={created.join('\n')} />
                <div className="quick-buttons">
                  <button type="button" className="ghost" onClick={() => copy(created.join('\n'))}>Copiar todas</button>
                  <button type="button" className="ghost" onClick={() => navigate('licenses')}>Ver keys cadastradas</button>
                </div>
              </div>}
            </section>
          )}

          {section === 'licenses' && (
            <section className="panel section">
              <div className="section-heading">
                <h2>⚿ Licenças do {productLabel} <span className="counter">{visibleKeys.length}</span></h2>
                <button className="btn section-action" type="button" onClick={() => navigate('create')}>✦ Gerar nova key</button>
              </div>
              <div className="filters">
                <div><label htmlFor="search-keys">Pesquisar key ou usuário</label>
                  <input id="search-keys" value={query} placeholder="Pesquisar keys..."
                    onChange={e => setQuery(e.target.value)} /></div>
                <div><label htmlFor="filter-status">Filtrar status</label>
                  <select id="filter-status" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                    <option value="all">Todos os status</option>
                    <option value="available">Disponíveis</option>
                    <option value="activated">Ativadas</option>
                    <option value="revoked">Revogadas</option>
                  </select></div>
              </div>
              <p className="table-count">Exibindo {filteredKeys.length} de {visibleKeys.length} licenças</p>
              <div className="tablewrap">
                <table><thead><tr>
                  <th>Key</th><th>Usuário</th><th>IP de ativação</th><th>Ativada em</th>
                  <th>Duração</th><th>Status</th><th>HWID</th><th>Expiração</th><th>Ações</th>
                </tr></thead><tbody>
                  {filteredKeys.length === 0 && <tr><td colSpan={9}>Nenhuma key encontrada para este filtro.</td></tr>}
                  {filteredKeys.map(k => <tr key={k.id}>
                    <td className="key">{k.license_key}<button type="button" title="Copiar key"
                      aria-label={'Copiar key ' + k.license_key} onClick={() => copy(k.license_key)}>⧉</button></td>
                    <td>{k.username || 'Não informado'}</td>
                    <td>{k.activation_ip || '—'}</td>
                    <td>{dateLabel(k.redeemed_at)}</td>
                    <td>{k.duration_days === null ? 'Lifetime' : k.duration_days + ' dias'}</td>
                    <td><span className={'pill ' + statusClass(k)}>{statusLabel(k)}</span></td>
                    <td>{k.hwid_bound ? 'Vinculado' : 'Livre'}</td>
                    <td>{dateLabel(k.expires_at)}</td>
                    <td className="actions">
                      <button type="button" onClick={() => action(k.id, k.status === 'revoked' ? 'enable' : 'revoke')}>
                        {k.status === 'revoked' ? 'Ativar' : 'Revogar'}</button>
                      <button type="button" onClick={() => action(k.id, 'reset-hwid')}>Reset HWID</button>
                      <button type="button" className="danger" onClick={() => action(k.id, 'delete')}>Excluir</button>
                    </td>
                  </tr>)}
                </tbody></table>
              </div>
            </section>
          )}

          {section === 'users' && (
            <section className="panel section">
              <h2>♙ Usuários e banimentos — todos os produtos</h2>
              <p>Para contas antigas, defina a senha de entrada do loader pelo botão Definir senha.</p>
              {passwordNotice && <p role="status">{passwordNotice}</p>}
              {passwordUser && <form onSubmit={saveAccountPassword} className="panel section password-form">
                <h3>Definir senha de {passwordUser}</h3>
                <label htmlFor="account-password">Nova senha (8–128 caracteres)</label>
                <input id="account-password" type="password" autoComplete="new-password"
                  minLength={8} maxLength={128} required value={newPassword}
                  onChange={e => setNewPassword(e.target.value)} disabled={passwordBusy} />
                <div className="quick-buttons">
                  <button className="btn" disabled={passwordBusy}>{passwordBusy ? 'Salvando...' : 'Salvar senha'}</button>
                  <button type="button" className="ghost" disabled={passwordBusy}
                    onClick={() => { setPasswordUser(''); setNewPassword(''); }}>Cancelar</button>
                </div>
              </form>}
              <p>O IP e o horário são registrados na primeira ativação. Informe os clientes sobre a coleta e defina um prazo de retenção adequado.</p>
              <div className="tablewrap"><table><thead><tr>
                <th>Usuário</th><th>Keys</th><th>Última ativação</th><th>Status</th><th>Motivo</th><th>Ação</th>
              </tr></thead><tbody>
                {users.length === 0 && <tr><td colSpan={6}>Nenhum usuário cadastrado.</td></tr>}
                {users.map(u => <tr key={u.id}>
                  <td>{u.username}</td><td>{u.licenses}</td><td>{dateLabel(u.last_activation)}</td>
                  <td><span className={'pill ' + (u.banned ? 'red' : 'green')}>{u.banned ? 'Banido' : 'Ativo'}</span></td>
                  <td>{u.ban_reason || '—'}</td>
                  <td className="actions"><button type="button" onClick={() => banUser(u.username, u.banned)}>
                    {u.banned ? 'Desbanir' : 'Banir'}</button>
                    <button type="button" disabled={passwordBusy} onClick={() => {
                      setPasswordUser(u.username); setNewPassword(''); setPasswordNotice('');
                    }}>Definir senha</button></td>
                </tr>)}
              </tbody></table></div>
            </section>
          )}
        </div>
        <footer>FW Auth • API disponível em /api/redeem e /api/validate</footer>
      </main>
    </div>
  );
}
