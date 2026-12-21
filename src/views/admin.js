import { html } from '../html.js';
import { formatRangeDe } from '../newsletter.js';
import { formatDateDe, formatDateTimeDe, truncate } from '../text.js';
import { layout, notices } from './layout.js';

const yes = (ok, label) => html`<span class="chip ${ok ? 'ok' : 'warn'}">${ok ? '✓' : '✗'} ${label}</span>`;

export function adminPage(view, d) {
  const { config } = view;
  const body = html`<h1>Admin</h1>
  ${notices({ notice: d.notice, error: d.error })}

  <section class="admin-block">
    <h2>Status</h2>
    <p class="chips">
      ${yes(d.status.dip, 'DIP-API-Key')}
      ${yes(d.status.agenda, 'Tagesordnung (Vorschau)')}
      ${yes(d.status.claude, `Claude (${config.claudeModel})`)}
      ${yes(d.status.summaries, `Vorschau-Zusammenfassungen (${config.summaryModel})`)}
      ${yes(d.status.mail, 'E-Mail-Versand')}
      ${yes(d.status.database === 'postgres', d.status.database === 'postgres' ? 'Postgres' : 'PGlite (nur lokal!)')}
      ${yes(d.status.scheduler, 'Zeitplan')}
    </p>
    <p>${d.counts.users} Konten · ${d.counts.subscribers} Newsletter-Abos (bestätigt)${d.counts.waiting ? ` · ${d.counts.waiting} unbestätigt` : ''} · ${d.counts.articles} Artikel · ${d.counts.comments} Kommentare</p>
    <p class="meta">Vorschau: ${d.counts.summaries} Drucksachen zusammengefasst, zusammen ${d.counts.summary_input.toLocaleString('de-DE')} Token rein und ${d.counts.summary_output.toLocaleString('de-DE')} raus.</p>
  </section>

  <section class="admin-block">
    <h2>Besucher</h2>
    <p><a class="button secondary" href="/admin/statistik">Statistik ansehen →</a></p>
    <p class="meta">Ohne Cookies und ohne fremde Dienste gezählt.${config.plausible.domain ? ` Zusätzlich aktiv: Plausible (${config.plausible.domain}).` : ''}${config.seo.googleVerification ? ' Google Search Console ist verbunden.' : ' Tipp: GOOGLE_SITE_VERIFICATION setzen und die Seite in der Google Search Console anmelden – dort stehen die Suchbegriffe.'}</p>
  </section>

  <section class="admin-block">
    <h2>Aktionen</h2>
    <div class="admin-actions">
      <form method="post" action="/admin/tick"><button type="submit">Jetzt aktualisieren</button><p class="meta">Holt neue Beschlüsse aus DIP und die Tagesordnung der nächsten Sitzungstage, schreibt fällige Artikel, verschickt sonntags den Newsletter.</p></form>
      <form method="post" action="/admin/artikel" class="stack">
        <label for="date">Artikel für Sitzungstag erzeugen</label>
        <input id="date" name="date" type="date" required value="${d.suggestedDate || ''}">
        <label class="check"><input type="checkbox" name="force" value="1"> vorhandenen Artikel neu schreiben</label>
        <button type="submit">Erzeugen</button>
        <p class="meta">Läuft im Hintergrund (einige Minuten); das Ergebnis steht unten unter „Protokoll“.</p>
      </form>
      <div class="stack">
        <p><strong>Newsletter</strong></p>
        <p class="meta">Geht sonntags ab ${d.letter.hour} Uhr an alle bestätigten Abos: eine E-Mail mit den Sitzungstagen der Woche. Wochen ohne Sitzung bleiben still.</p>
        ${d.letter.due
          ? html`<form method="post" action="/admin/newsletter"><button type="submit" class="secondary">Woche vom ${formatRangeDe(d.letter.from, d.letter.to)} jetzt versenden</button></form>
            <p class="meta">Diese Woche hat Artikel, die noch nicht verschickt wurden.</p>`
          : ''}
        ${d.counts.waiting
          ? html`<p class="meta">${d.counts.waiting === 1 ? 'Eine Person hat' : `${d.counts.waiting} Personen haben`} den Newsletter bestellt, aber ihre Adresse nicht bestätigt, und ${d.counts.waiting === 1 ? 'bekommt' : 'bekommen'} ihn darum nicht.${d.status.mail ? '' : ' Wer sich angemeldet hat, solange der E-Mail-Versand nicht eingerichtet war, konnte gar nicht bestätigen. Sobald er eingerichtet ist, kannst du hier den Bestätigungslink schicken.'}</p>
            ${d.status.mail && d.toConfirm
              ? html`<form method="post" action="/admin/bestaetigungen"><button type="submit" class="secondary">Bestätigungslink an ${d.toConfirm === 1 ? 'eine Person' : `${d.toConfirm} Personen`} senden</button></form>
                <p class="meta">Die E-Mail sagt, warum sie erst jetzt kommt. Wer in der letzten Woche schon einen Link bekommen hat, bekommt keinen zweiten.</p>`
              : ''}`
          : ''}
      </div>
    </div>
  </section>

  <section class="admin-block">
    <h2>Sitzungstage der letzten ${config.lookbackDays + 4} Tage</h2>
    ${d.days.length
      ? html`<table><thead><tr><th>Tag</th><th>Beschlüsse</th><th>davon im Detail</th><th>Artikel</th></tr></thead><tbody>${d.days.map(
          (x) => html`<tr><td>${formatDateDe(x.sitting_date)}</td><td>${x.n}</td><td>${x.in_depth}</td><td>${x.slug ? html`<a href="/artikel/${x.slug}">ansehen</a>` : '–'}</td></tr>`,
        )}</tbody></table>`
      : html`<p class="meta">Noch keine Beschlüsse abgerufen.</p>`}
  </section>

  <section class="admin-block">
    <h2>Artikel</h2>
    ${d.articles.length
      ? html`<table><thead><tr><th>Sitzungstag</th><th>Titel</th><th>Status</th><th>Newsletter</th><th>Kosten</th><th></th></tr></thead><tbody>${d.articles.map(
          (a) => html`<tr>
            <td>${formatDateDe(a.sitting_date, { weekday: false })}</td>
            <td><a href="/artikel/${a.slug}">${truncate(a.title, 70)}</a></td>
            <td>${a.status === 'published' ? 'sichtbar' : html`<span class="chip warn">ausgeblendet</span>`}</td>
            <td>${a.mailed_at ? formatDateTimeDe(a.mailed_at) : '–'}</td>
            <td class="meta">${a.usage ? `${a.usage.calls} Aufrufe${a.usage.runs > 1 ? ` in ${a.usage.runs} Fassungen` : ''}, ${Math.round((a.usage.input || 0) / 1000)}k/${Math.round((a.usage.output || 0) / 1000)}k Token` : ''}</td>
            <td>
              <form method="post" action="/admin/artikel/${a.id}/${a.status === 'published' ? 'ausblenden' : 'einblenden'}" class="inline"><button class="link" type="submit">${a.status === 'published' ? 'ausblenden' : 'einblenden'}</button></form>
            </td>
          </tr>`,
        )}</tbody></table>`
      : html`<p class="meta">Noch keine.</p>`}
  </section>

  <section class="admin-block">
    <h2>Neueste Kommentare</h2>
    ${d.comments.length
      ? html`<ul class="admin-comments">${d.comments.map(
          (c) => html`<li><p><strong>${c.display_name}</strong> <span class="meta">(${c.email}) zu <a href="/artikel/${c.slug}#kommentar-${c.id}">${truncate(c.title, 60)}</a>, ${formatDateTimeDe(c.created_at)}</span></p>
            <p>${truncate(c.body, 300)}</p>
            <form method="post" action="/kommentare/${c.id}/loeschen" class="inline"><button class="link danger" type="submit">löschen</button></form></li>`,
        )}</ul>`
      : html`<p class="meta">Keine.</p>`}
  </section>

  <section class="admin-block">
    <h2>Protokoll</h2>
    ${d.jobs.length
      ? html`<table class="jobs"><thead><tr><th>Start</th><th>Aufgabe</th><th>Ergebnis</th></tr></thead><tbody>${d.jobs.map(
          (j) => html`<tr class="${j.ok === false ? 'failed' : ''}"><td>${formatDateTimeDe(j.started_at)}</td><td>${j.kind}</td><td><pre>${j.ok == null ? 'läuft …\n' : ''}${j.summary}</pre></td></tr>`,
        )}</tbody></table>`
      : html`<p class="meta">Noch nichts gelaufen.</p>`}
  </section>`;
  return layout(view, { title: 'Admin', body, noindex: true });
}

// --- statistics -------------------------------------------------------------------
// The page answers four questions, in this order: is the site growing, how do
// people find it, what do they read, and does anybody stay (accounts,
// newsletter). Every figure says what it counts; percentages come with the
// count behind them.

const fmt = (n) => new Intl.NumberFormat('de-DE').format(n || 0);
const count = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const pct = (n, total) => {
  if (!total || !n) return '0 %';
  const p = Math.round((n / total) * 100);
  return p < 1 ? 'unter 1 %' : `${p} %`;
};

// "18 % mehr", "etwa gleich viele", or nothing to compare with yet.
function change(now, before) {
  if (!before || !before.visits) return null;
  const p = Math.round(((now - before.visits) / before.visits) * 100);
  if (Math.abs(p) < 5) return { short: '± 0 %', text: 'etwa so viele wie' };
  return p > 0 ? { short: `+${p} %`, text: `${p} % mehr als` } : { short: `−${-p} %`, text: `${-p} % weniger als` };
}

const STATIC_PAGES = {
  '/': 'Startseite',
  '/archiv': 'Archiv',
  '/vorschau': 'Vorschau',
  '/bundestag-erklaert': 'Grundlagen',
  '/mitmachen': 'Mitmachen',
  '/ueber': 'Über uns',
  '/registrieren': 'Registrieren',
  '/anmelden': 'Anmelden',
  '/impressum': 'Impressum',
  '/datenschutz': 'Datenschutz',
  '/passwort-vergessen': 'Passwort vergessen',
};

function pageName(p) {
  if (p.title) {
    return html`<a href="${p.key}">${truncate(p.title, 90)}</a><span class="meta stat-sub">${p.decision ? 'ein einzelner Beschluss aus dem Artikel vom ' : 'Artikel vom '}${formatDateDe(p.sittingDate, { weekday: false })}</span>`;
  }
  return html`<a href="${p.key}">${STATIC_PAGES[p.key] || p.key}</a>`;
}

function summary(report) {
  const { totals, days, channels, pages, people } = report;
  const out = [];
  if (!totals.visits) {
    out.push(`In den letzten ${days} Tagen wurde noch kein Besuch gezählt.`);
  } else {
    const c = change(totals.visits, totals.before);
    out.push(
      `${count(totals.visits, 'Besuch', 'Besuche')} in den letzten ${days} Tagen${c ? `, ${c.text} in den ${days} Tagen davor (${fmt(totals.before.visits)})` : ''}.`,
    );
    const main = channels.filter((x) => x.visits).slice(0, 3).map((x) => `${pct(x.visits, totals.visits)} ${x.phrase}`);
    if (main.length) out.push(`Davon kamen ${main.length > 1 ? `${main.slice(0, -1).join(', ')} und ${main[main.length - 1]}` : main[0]}.`);
    const read = pages.find((p) => p.title && !p.decision);
    if (read) out.push(`Am meisten gelesen: „${read.title}“ (${count(read.visitors, 'Besuch', 'Besuche')}).`);
  }
  out.push(
    `${people.accounts === 1 ? 'Ein neues Konto' : `${fmt(people.accounts)} neue Konten`} und ${people.subscribed === 1 ? 'ein neues Newsletter-Abo' : `${fmt(people.subscribed)} neue Newsletter-Abos`} in dieser Zeit.`,
  );
  return out;
}

function meter(part, total) {
  // Width as an attribute, not a style: the page's CSP allows no inline styles.
  const w = total ? Math.max(part ? 0.8 : 0, (part / total) * 100) : 0;
  return html`<svg class="meter" width="100%" height="10" aria-hidden="true" focusable="false"><rect class="meter-track" width="100%" height="10" rx="5"></rect>${w ? html`<rect class="meter-fill" width="${w.toFixed(1)}%" height="10" rx="5"></rect>` : ''}</svg>`;
}

export function statsPage(view, { days, report }) {
  const { series, totals, channels, people } = report;
  const max = Math.max(1, ...series.map((r) => r.visitors));
  const dayLabel = (d) => formatDateDe(d, { weekday: false });
  const c = change(totals.visits, totals.before);
  const search = channels.find((x) => x.key === 'suche');
  const devices = report.devices.reduce((n, d) => n + d.visitors, 0);
  const body = html`<p class="meta"><a href="/admin">← Admin</a></p>
  <h1>Statistik</h1>
  <p class="range-nav">${[7, 30, 90, 365].map((n) => html`<a class="chip${n === days ? ' ok' : ''}" href="/admin/statistik?tage=${n}"${n === days ? html` aria-current="page"` : ''}>${n} Tage</a>`)}</p>

  <div class="stats-summary">${summary(report).map((s) => html`<p>${s}</p>`)}</div>

  <div class="stat-tiles">
    <div class="stat-tile"><span class="stat-value">${fmt(totals.visits)}</span><span class="stat-label">Besuche</span><span class="stat-sub">${c ? `${c.short} zu den ${days} Tagen davor` : `noch kein Vergleich mit den ${days} Tagen davor`}</span></div>
    <div class="stat-tile"><span class="stat-value">${totals.visits ? (totals.views / totals.visits).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : '–'}</span><span class="stat-label">Seiten pro Besuch</span><span class="stat-sub">${count(totals.views, 'Seitenaufruf', 'Seitenaufrufe')} insgesamt</span></div>
    <div class="stat-tile"><span class="stat-value">${pct(search.visits, totals.visits)}</span><span class="stat-label">kamen über Suchmaschinen</span><span class="stat-sub">${count(search.visits, 'Besuch', 'Besuche')}</span></div>
    <div class="stat-tile"><span class="stat-value">${fmt(people.subscribed)}</span><span class="stat-label">neue Newsletter-Abos</span><span class="stat-sub">${fmt(people.subscribers)} bestätigte Abos insgesamt${people.waiting ? `, ${fmt(people.waiting)} unbestätigt` : ''}</span></div>
  </div>
  <p class="meta">Ein <strong>Besuch</strong> ist eine Person an einem Tag: Wer an drei Tagen kommt, zählt dreimal. Gerade auf der Seite (letzte 30 Minuten): ${fmt(totals.live)}.</p>

  <section class="admin-block">
    <h2>Besuche pro Tag</h2>
    <div class="bars-chart">
      <p class="bars-hint meta" hidden>Zeiger auf einen Balken, antippen oder Pfeiltasten: die Zahlen des Tages.</p>
      <p class="bars-tip" hidden aria-live="polite"></p>
      <svg class="bars" viewBox="0 0 ${series.length * 10} 100" preserveAspectRatio="none" role="img" aria-label="Besuche pro Tag vom ${dayLabel(report.from)} bis ${dayLabel(report.today)}, höchstens ${fmt(max)} an einem Tag">
        ${series.map((r, i) => {
          const h = r.visitors ? Math.max(1.5, (r.visitors / max) * 100) : 0;
          const visits = count(r.visitors, 'Besuch', 'Besuche');
          const views = count(r.views, 'Aufruf', 'Aufrufe');
          return html`<g data-day="${formatDateDe(r.day)}" data-visits="${visits}" data-views="${views}"><rect class="bar-hit" x="${i * 10}" y="0" width="10" height="100"></rect><rect class="bar" x="${i * 10 + 1.5}" y="${(100 - h).toFixed(2)}" width="7" height="${h.toFixed(2)}" rx="1"></rect><title>${dayLabel(r.day)}: ${visits}, ${views}</title></g>`;
        })}
      </svg>
    </div>
    <p class="bars-axis meta"><span>${dayLabel(report.from)}</span><span>höchster Tag: ${count(max, 'Besuch', 'Besuche')}</span><span>${dayLabel(report.today)}</span></p>
    <details class="bars-table">
      <summary>Alle Tage als Tabelle</summary>
      <table><thead><tr><th>Tag</th><th class="num">Besuche</th><th class="num">Aufrufe</th></tr></thead><tbody>${[...series].reverse().map(
        (r) => html`<tr><td>${formatDateDe(r.day)}</td><td class="num">${fmt(r.visitors)}</td><td class="num">${fmt(r.views)}</td></tr>`,
      )}</tbody></table>
    </details>
  </section>

  <section class="admin-block">
    <h2>Wie Leute herfinden</h2>
    <p class="meta">Jeder Besuch zählt einmal, nach dem ersten Link, über den er kam.</p>
    <ul class="meters">${channels.map(
      (x) => html`<li><span class="meter-name">${x.label}<span class="meta stat-sub">${x.note}</span></span>${meter(x.visits, totals.visits)}<span class="meter-figure"><strong>${pct(x.visits, totals.visits)}</strong> <span class="meta">${count(x.visits, 'Besuch', 'Besuche')}</span></span></li>`,
    )}</ul>
    ${report.sources.length
      ? html`<details class="bars-table" open>
      <summary>Woher genau</summary>
      <table><thead><tr><th>Quelle</th><th>Art</th><th class="num">Besuche</th></tr></thead><tbody>${report.sources.map(
        (r) => html`<tr><td>${r.key}</td><td class="meta">${r.channel}</td><td class="num">${fmt(r.visits)}</td></tr>`,
      )}</tbody></table>
    </details>`
      : ''}
    <p class="meta">Wonach in Suchmaschinen gesucht wurde, steht nicht hier, sondern nur in der <a href="https://search.google.com/search-console" target="_blank" rel="noopener">Google Search Console ↗</a>.${devices ? ` Geräte: ${report.devices.map((d) => `${pct(d.visitors, devices)} ${d.key}`).join(', ')}.` : ''}</p>
  </section>

  <section class="admin-block">
    <h2>Was gelesen wird</h2>
    ${report.pages.length
      ? html`<table class="stats-pages"><thead><tr><th>Seite</th><th class="num">Besuche</th></tr></thead><tbody>${report.pages.map(
          (p) => html`<tr><td>${pageName(p)}</td><td class="num">${fmt(p.visitors)}</td></tr>`,
        )}</tbody></table>`
      : html`<p class="meta">Noch keine Daten.</p>`}
  </section>

  <section class="admin-block">
    <h2>Wer bleibt</h2>
    <table><tbody>
      <tr><td>Neue Konten in diesen ${days} Tagen</td><td class="num">${fmt(people.accounts)}</td></tr>
      <tr><td>Neue Newsletter-Abos (Adresse bestätigt)</td><td class="num">${fmt(people.subscribed)}</td></tr>
      <tr><td>Bestätigte Newsletter-Abos insgesamt</td><td class="num">${fmt(people.subscribers)}</td></tr>
      ${people.waiting ? html`<tr><td>Newsletter gewünscht, Adresse noch nicht bestätigt</td><td class="num">${fmt(people.waiting)}</td></tr>` : ''}
    </tbody></table>
    ${people.waiting ? html`<p class="meta">Wer seine Adresse nicht bestätigt hat, bekommt keinen Newsletter. Im <a href="/admin">Admin-Bereich</a> kannst du ihnen den Bestätigungslink schicken, sobald der E-Mail-Versand eingerichtet ist.</p>` : ''}
  </section>
  <p class="meta">Gezählt wird ohne Cookies und ohne fremde Dienste; Bots und Admins werden nicht mitgezählt. Rohdaten werden nach gut einem Jahr gelöscht.</p>`;
  return layout(view, { title: 'Statistik', body, noindex: true, scripts: ['stats'] });
}
