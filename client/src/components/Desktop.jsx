import Icon from '../icons.jsx';
import { Checkbox, Logo, Badge, SourceLabel, EmptyState, HelpCard } from './common.jsx';
import { GroupedList, DoneList, ReminderBanner } from './lists.jsx';
import { TimetableGrid, TodayClasses } from './Schedule.jsx';
import {
  SOURCES, WEEKDAYS, addDays, ago, dayKey, diffDays, durationLabel, isActive, isOverdue, keyParts, longDate, reminderLabel, shortDate, timeStr, toMinutes, todayKey, weekStart,
} from '../utils.js';

function Sidebar({ user, onLogout, allTasks, sources, filters, setFilters, onAdd, onConnections, stats, permission, onEnableNotifications, helpOpen, onHideHelp, onShowHelp, onShowOverdue, onShowList }) {
  const order = ['moodle', 'teams', 'mel', 'manual'];
  const count = (k) => allTasks.filter((t) => t.source === k && !t.cancelled).length;
  const src = Object.fromEntries((sources || []).map((s) => [s.kind, s]));
  return (
    <aside className="sidebar">
      <Logo sub={stats.program} />
      <button className="btn btn-primary btn-block" onClick={onAdd}><Icon name="plus" size={18} />Даалгавар нэмэх</button>
      <div className="stats stats-3">
        <button className={`stat stat-danger ${stats.overdue ? '' : 'is-zero'}`} onClick={onShowOverdue} title="Хугацаа нь өнгөрсөн, дуусаагүй даалгавар"><b>{stats.overdue}</b><span>Хоцорсон</span></button>
        <button className="stat stat-red" onClick={onShowList}><b>{stats.today}</b><span>Өнөөдөр</span></button>
        <button className="stat stat-blue" onClick={onShowList}><b>{stats.week}</b><span>Энэ 7 хоног</span></button>
      </div>
      {helpOpen && <HelpCard onClose={onHideHelp} />}
      <div className="week-progress">
        <div className="field-row"><strong>Энэ 7 хоногийн явц</strong><span className="link strong">{stats.weekDone}/{stats.weekTotal} дууссан</span></div>
        <div className="progress"><span style={{ width: `${stats.weekTotal ? (stats.weekDone / stats.weekTotal) * 100 : 0}%` }} /></div>
      </div>
      <div className="side-label">ЭХ СУРВАЛЖ</div>
      <ul className="src-filter">
        {order.map((k) => (
          <li key={k}>
            <Checkbox size="sm" checked={filters[k]} color={SOURCES[k].color} label={`${SOURCES[k].name} шүүх`} onChange={(v) => setFilters({ ...filters, [k]: v })} />
            <i className="dot" style={{ background: SOURCES[k].color }} />
            <span>{k === 'manual' ? 'Гараар нэмсэн' : SOURCES[k].short}</span>
            <small>{count(k)}</small>
          </li>
        ))}
      </ul>
      <button className="link side-link" onClick={onConnections}><Icon name="link" size={15} />Холболт тохируулах</button>
      {!helpOpen && <button className="link help-link" onClick={onShowHelp}><Icon name="info" size={15} />Хэрхэн ашиглах вэ?</button>}
      {permission !== 'granted' && permission !== 'unsupported' && (
        <div className="sync-card perm">
          <div className="sync-title"><Icon name="bell" size={15} />Мэдэгдэл унтраалттай</div>
          <small className="muted">Хугацаа дуусахаас өмнө сануулга авахын тулд зөвшөөрнө үү.</small>
          <button className="link strong" onClick={onEnableNotifications} disabled={permission === 'denied'}>{permission === 'denied' ? 'Хөтчийн тохиргооноос зөвшөөрнө үү' : 'Идэвхжүүлэх →'}</button>
        </div>
      )}
      <div className="spacer-v" />
      <div className="user-box">
        <span className="avatar" aria-hidden="true">{(user?.name || '?').trim().charAt(0).toUpperCase()}</span>
        <span className="user-meta"><b>{user?.name}</b><small>{user?.email}</small></span>
        <button className="icon-btn ghost sm" onClick={onLogout} aria-label="Гарах" title="Гарах"><Icon name="logout" size={17} /></button>
      </div>
    </aside>
  );
}

function Chip({ task, onOpen }) {
  const s = SOURCES[task.source];
  return (
    <button className={`ev ${task.done || task.cancelled ? 'ev-done' : ''}`} style={{ background: task.done ? 'var(--gray-100)' : s.tint, color: task.done ? 'var(--muted)' : s.color }} onClick={(e) => { e.stopPropagation(); onOpen(task); }} title={`${timeStr(task.due)} ${task.title}`}>
      <i style={{ background: s.color }} />{timeStr(task.due) !== '23:59' && <b className="ev-time">{timeStr(task.due)}</b>}<span className="ev-title">{task.title}</span>
    </button>
  );
}

// Сарын хуанли — нүд бүрт эхний 2 даалгавар карт хэлбэрээр, бусад нь «+N бусад»
function EventCard({ task, onOpen }) {
  const s = SOURCES[task.source];
  const late = isOverdue(task);
  return (
    <button className={`ev-card ${task.done || task.cancelled ? 'is-done' : ''} ${late ? 'is-late' : ''}`} onClick={(e) => { e.stopPropagation(); onOpen(task); }} title={task.title}>
      <span className="ev-card-title"><i style={{ background: late ? 'var(--red, #c62828)' : s.color }} />{task.title}</span>
      <span className="ev-card-time">{timeStr(task.due)} · {s.short}</span>
    </button>
  );
}

function MonthGrid({ month, tasks, selected, setSelected, onOpen }) {
  const first = `${month.y}-${String(month.m).padStart(2, '0')}-01`;
  const start = weekStart(first);
  const today = todayKey();
  const byDay = {};
  for (const t of tasks) if (!t.cancelled) (byDay[dayKey(t.due)] ||= []).push(t);
  // Сарын сүүлийн долоо хоног хүртэл л харуулна (5 эсвэл 6 мөр)
  const lastDay = addDays(`${month.m === 12 ? month.y + 1 : month.y}-${String(month.m === 12 ? 1 : month.m + 1).padStart(2, '0')}-01`, -1);
  const rows = Math.ceil((diffDays(start, lastDay) + 1) / 7);
  const days = Array.from({ length: rows * 7 }, (_, i) => addDays(start, i));
  return (
    <div className="month2">
      <div className="month2-head">{WEEKDAYS.map((w) => <div key={w}>{w}</div>)}</div>
      <div className="month2-grid" style={{ gridTemplateRows: `repeat(${rows}, minmax(104px, auto))` }}>
        {days.map((k) => {
          const p = keyParts(k);
          const list = (byDay[k] || []).sort((a, b) => a.due.localeCompare(b.due));
          const cls = ['m2-cell', p.m !== month.m && 'out', k === selected && 'sel', k === today && 'is-today', p.wd >= 5 && 'wkend'].filter(Boolean).join(' ');
          return (
            <div key={k} role="button" tabIndex={0} className={cls} onClick={() => setSelected(k)} onKeyDown={(e) => e.key === 'Enter' && setSelected(k)} aria-label={longDate(k)}>
              <header><time dateTime={k} className="m2-num">{p.d}</time>{list.length > 0 && <small className="m2-count">{list.filter(isActive).length || ''}</small>}</header>
              <div className="m2-events">
                {list.slice(0, 2).map((t) => <EventCard key={t.id} task={t} onOpen={onOpen} />)}
                {list.length > 2 && <span className="m2-more">+{list.length - 2} бусад</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WeekView({ anchor, tasks, selected, setSelected, onOpen }) {
  const start = weekStart(anchor);
  const today = todayKey();
  return (
    <div className="week card">
      {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((k) => {
        const list = tasks.filter((t) => dayKey(t.due) === k).sort((a, b) => a.due.localeCompare(b.due));
        const p = keyParts(k);
        return (
          <div key={k} className={`week-col ${k === selected ? 'sel' : ''}`} onClick={() => setSelected(k)}>
            <div className="week-col-head"><small>{WEEKDAYS[p.wd]}</small><span className={`num ${k === today ? 'today' : ''}`}>{p.d}</span></div>
            {list.map((t) => <Chip key={t.id} task={t} onOpen={onOpen} />)}
          </div>
        );
      })}
    </div>
  );
}

function RightPanel({ tasks, selected, onToggle, onOpen, next, classes, onOpenClass, onShowSchedule, showDay }) {
  const dayTasks = tasks.filter((t) => dayKey(t.due) === selected && !t.cancelled).sort((a, b) => a.due.localeCompare(b.due));
  const upcoming = tasks.filter((t) => isActive(t) && new Date(t.due) > Date.now() && t.id !== next?.id).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 4);
  const overdue = tasks.filter(isOverdue).sort((a, b) => a.due.localeCompare(b.due));
  return (
    <aside className="right-panel">
      <ReminderBanner task={next} compact onOpen={onOpen} />
      {overdue.length > 0 && (
        <div className="rp-card overdue-box">
          <div className="panel-head"><strong className="danger-text">Хоцорсон ({overdue.length})</strong><small className="muted">хугацаа өнгөрсөн</small></div>
          <ul className="rp-list">
            {overdue.slice(0, 4).map((t) => (
              <li key={t.id} onClick={() => onOpen(t)}>
                <Checkbox checked={t.done} label={`${t.title} дууссан`} onChange={() => onToggle(t)} />
                <div className="task-main"><strong>{t.title}</strong><small className="muted">{shortDate(dayKey(t.due))} · {timeStr(t.due)} · {t.course}</small></div>
              </li>
            ))}
          </ul>
        </div>
      )}
      <TodayClasses classes={classes} onOpen={onOpenClass} onShowAll={onShowSchedule} />
      {showDay && (
        <section className="rp-card">
          <div className="panel-head"><strong>{longDate(selected)}</strong><small className="muted">{dayTasks.length} даалгавар</small></div>
          {dayTasks.length === 0 && <p className="muted small">Энэ өдөр даалгавар алга.</p>}
          <ul className="rp-list">
            {dayTasks.map((t) => (
              <li key={t.id} onClick={() => onOpen(t)}>
                <Checkbox checked={t.done} label={`${t.title} дууссан`} onChange={() => onToggle(t)} />
                <div className="task-main"><strong className={t.done ? 'struck' : ''}>{t.title}</strong><small className="muted">{timeStr(t.due)} · {t.course}</small></div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="rp-card">
        <div className="panel-head"><strong>Ойртож буй хугацаа</strong></div>
        {upcoming.length === 0 && <p className="muted small">Ойрын хугацаанд даалгавар алга.</p>}
        <ul className="rp-list">
          {upcoming.map((t) => (
            <li key={t.id} onClick={() => onOpen(t)}>
              <Checkbox checked={t.done} label={`${t.title} дууссан`} onChange={() => onToggle(t)} />
              <div className="task-main">
                <strong>{t.title}</strong>
                <small className="muted"><i className="src-dot" style={{ background: SOURCES[t.source].color }} />{shortDate(dayKey(t.due))} · {timeStr(t.due)}</small>
              </div>
              <Badge task={t} />
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}

const VIEWS = ['Хуваарь', '7 хоног', 'Сар', 'Жагсаалт'];
function ViewSwitch({ view, setView }) {
  return (
    <div className="segmented">
      {VIEWS.map((v) => <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>{v}</button>)}
    </div>
  );
}

export default function Desktop(props) {
  const { tasks, allTasks, view, setView, page, setPage, month, setMonth, selected, setSelected, search, setSearch, onOpen, onToggle, next, classes, onOpenClass, onAddClass, onImportClasses } = props;
  const weekMinutes = classes.reduce((s, c) => s + toMinutes(c.end) - toMinutes(c.start), 0);
  const today = todayKey();
  const shiftMonth = (n) => {
    if (view === '7 хоног') { const k = addDays(selected, 7 * n); setSelected(k); const p = keyParts(k); setMonth({ y: p.y, m: p.m }); return; }
    let { y, m } = month; m += n; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; }
    setMonth({ y, m });
  };
  const goToday = () => { const p = keyParts(today); setMonth({ y: p.y, m: p.m }); setSelected(today); };

  let main;
  if (page === 'connections') main = props.connections;
  else if (page === 'done') {
    main = (
      <div className="main-inner">
        <div className="cal-head"><button className="icon-btn outline" onClick={() => setPage('calendar')} aria-label="Буцах"><Icon name="chevronLeft" size={18} /></button><h1>Дууссан</h1></div>
        <div className="list-wrap"><DoneList tasks={allTasks} onToggle={onToggle} onOpen={onOpen} /></div>
      </div>
    );
  } else if (view === 'Хуваарь') {
    main = (
      <div className="main-inner">
        <div className="cal-head">
          <div>
            <h1>Хичээлийн хуваарь</h1>
            <small className="muted">{classes.length ? `7 хоногт ${classes.length} хичээл · ${durationLabel(weekMinutes)}` : 'Хуваарь хоосон байна'}</small>
          </div>
          <div className="spacer" />
          <button className="btn btn-outline btn-sm" onClick={onImportClasses}><Icon name="upload" size={15} />CSV импорт</button>
          <button className="btn btn-primary btn-sm" onClick={() => onAddClass()}><Icon name="plus" size={15} />Хичээл нэмэх</button>
        </div>
        <div className="toolbar">
          <ViewSwitch view={view} setView={setView} />
          <small className="muted">Хоосон нүдэн дээр дарж тухайн цагт хичээл нэмнэ</small>
        </div>
        {classes.length === 0
          ? <div className="card"><EmptyState title="Хуваариа оруулаарай" text="Хичээлээ нэг нэгээр нь нэмэх эсвэл CSV файлаар семестрийн хуваариа нэг дор оруулна." action={<div className="imp-actions"><button className="btn btn-outline btn-sm" onClick={onImportClasses}><Icon name="upload" size={15} />CSV импорт</button><button className="btn btn-primary btn-sm" onClick={() => onAddClass()}><Icon name="plus" size={15} />Хичээл нэмэх</button></div>} /></div>
          : <TimetableGrid classes={classes} tasks={allTasks} onOpenClass={onOpenClass} onAddAt={onAddClass} onPickDay={setSelected} />}
      </div>
    );
  } else {
    main = (
      <div className="main-inner">
        <div className="cal-head cal-head2">
          <div className="date-badge" aria-hidden="true"><small>{keyParts(today).m}-р сар</small><b>{keyParts(today).d}</b></div>
          <div className="cal-title">
            <h1>{view === 'Жагсаалт' ? 'Миний даалгаврууд' : view === '7 хоног' ? `${keyParts(weekStart(selected)).m}-р сарын ${keyParts(weekStart(selected)).d} – ${keyParts(addDays(weekStart(selected), 6)).d}` : `${month.y} оны ${month.m}-р сар`}</h1>
            <small className="muted">{view === 'Жагсаалт' ? `${tasks.filter(isActive).length} идэвхтэй даалгавар · хугацаагаар эрэмбэлсэн` : view === '7 хоног' ? '7 хоногийн харагдац' : `${month.m}/1 – ${month.m}/${keyParts(addDays(`${month.m === 12 ? month.y + 1 : month.y}-${String(month.m === 12 ? 1 : month.m + 1).padStart(2, '0')}-01`, -1)).d}`}</small>
          </div>
          <div className="spacer" />
          {view !== 'Жагсаалт' && (
            <div className="btn-group" role="group" aria-label="Хугацаа шилжүүлэх">
              <button onClick={() => shiftMonth(-1)} aria-label="Өмнөх"><Icon name="chevronLeft" size={16} /></button>
              <button className="txt" onClick={goToday}>Өнөөдөр</button>
              <button onClick={() => shiftMonth(1)} aria-label="Дараах"><Icon name="chevronRight" size={16} /></button>
            </div>
          )}
          <label className="search"><Icon name="search" size={16} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Даалгавар, хичээлээр хайх" aria-label="Даалгавар хайх" /></label>
        </div>
        <div className="toolbar">
          <ViewSwitch view={view} setView={setView} />
          <button className="link" onClick={() => setPage('done')}>Дууссан даалгаврууд →</button>
        </div>
        <div className="view-fade" key={view}>
        {view === 'Сар' && <MonthGrid month={month} tasks={tasks} selected={selected} setSelected={setSelected} onOpen={onOpen} />}
        {view === '7 хоног' && <WeekView anchor={selected} tasks={tasks} selected={selected} setSelected={setSelected} onOpen={onOpen} />}
        {view === 'Жагсаалт' && <div className="list-wrap">{allTasks.length === 0 ? <EmptyState title="Эхний даалгавраа нэмээрэй" text="Хичээлийн даалгавар, шалгалтаа нэмбэл хугацаагаар нь эрэмбэлж, дуусахаас өмнө сануулна." action={<button className="btn btn-primary btn-sm" onClick={props.onAdd}><Icon name="plus" size={15} />Даалгавар нэмэх</button>} /> : search && tasks.length === 0 ? <EmptyState title="Илэрц олдсонгүй" text={`«${search}» гэсэн даалгавар алга.`} /> : <GroupedList tasks={tasks.filter(isActive).sort((a, b) => a.due.localeCompare(b.due))} onToggle={onToggle} onOpen={onOpen} />}</div>}
        </div>
      </div>
    );
  }

  return (
    <div className="desktop">
      <Sidebar {...props} onConnections={() => setPage('connections')} onShowOverdue={() => { setPage('calendar'); setView('Жагсаалт'); setSearch(''); }} onShowList={() => { setPage('calendar'); setView('Жагсаалт'); }} />
      <main className="desk-main">{main}</main>
      {page !== 'connections' && <RightPanel tasks={allTasks.filter((t) => props.filters[t.source])} selected={selected} onToggle={onToggle} onOpen={onOpen} next={next} classes={classes} onOpenClass={onOpenClass} showDay={view === 'Сар' || view === '7 хоног'} onShowSchedule={view === 'Хуваарь' ? null : () => { setPage('calendar'); setView('Хуваарь'); }} />}
    </div>
  );
}

export { diffDays };
