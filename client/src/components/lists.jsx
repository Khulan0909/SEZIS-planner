import Icon from '../icons.jsx';
import { Badge, Checkbox, EmptyState, SourceTime } from './common.jsx';
import { useState } from 'react';
import { SOURCES, countdown, dayKey, groupLabel, isOverdue, statusOf, timeStr, todayKey, shortDate } from '../utils.js';

// Утасны дизайн дээрх task карт
export function TaskCard({ task, onToggle, onOpen }) {
  const s = SOURCES[task.source];
  return (
    <article className={`task-card ${task.done ? 'is-done' : ''} ${task.cancelled ? 'is-cancelled' : ''}`} onClick={() => onOpen(task)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onOpen(task)}>
      <Checkbox checked={task.done} label={`${task.title} дууссан`} onChange={() => onToggle(task)} />
      <span className="bar" style={{ background: s.color }} />
      <div className="task-main">
        <strong className="task-title">{task.title}{task._pending && <Icon name="clock" size={13} className="pending" />}</strong>
        <small className="muted">{task.course}{task.type === 'exam' && <span className="type-tag">Шалгалт</span>}{statusOf(task) === 'doing' && <span className="type-tag doing">Хийгдэж байгаа</span>}</small>
        <span className="task-foot"><SourceTime task={task} /><Badge task={task} /></span>
      </div>
    </article>
  );
}

export function GroupedList({ tasks, onToggle, onOpen, emptyText, refs }) {
  const today = todayKey();
  const groups = [];
  for (const t of tasks) {
    const k = (!t.done && !t.cancelled && new Date(t.due).getTime() < Date.now()) || dayKey(t.due) < today ? 'overdue' : dayKey(t.due);
    let g = groups.find((x) => x.key === k);
    if (!g) groups.push((g = { key: k, label: k === 'overdue' ? 'Хоцорсон' : groupLabel(k, today), items: [] }));
    g.items.push(t);
  }
  if (!groups.length) return <EmptyState title="Хийх зүйл алга байна" text={emptyText || 'Ойрын хугацаанд дуусах даалгавар алга. Амраарай!'} />;
  return (
    <div className="groups">
      {groups.map((g) => (
        <section key={g.key} className="group" ref={(el) => refs && (refs.current[g.key] = el)}>
          <h3 className={g.key === 'overdue' ? 'danger-text' : ''}>{g.label}{g.key === 'overdue' && <small className="group-hint"> · хугацаа нь өнгөрсөн, дуусаагүй {g.items.length}</small>}</h3>
          {g.items.map((t) => <TaskCard key={t.id} task={t} onToggle={onToggle} onOpen={onOpen} />)}
        </section>
      ))}
    </div>
  );
}

export function DoneList({ tasks, onToggle, onOpen }) {
  const done = tasks.filter((t) => t.done || t.cancelled).sort((a, b) => (b.doneAt || b.due).localeCompare(a.doneAt || a.due));
  if (!done.length) return <EmptyState title="Дууссан даалгавар алга" text="Даалгаврын checkbox-ыг дарахад энд харагдана." />;
  return (
    <div className="groups">
      <section className="group">
        {done.map((t) => <TaskCard key={t.id} task={t} onToggle={onToggle} onOpen={onOpen} />)}
      </section>
    </div>
  );
}

// Хамгийн ойр task-ийн бараан баннер
export function ReminderBanner({ task, compact, onOpen }) {
  if (!task) return null;
  const s = SOURCES[task.source];
  if (compact) {
    return (
      <button className="banner banner-desk" onClick={() => onOpen(task)}>
        <span className="banner-icon"><Icon name="bell" size={18} /></span>
        <span>
          <small className="banner-kicker">Сануулга · {groupLabel(dayKey(task.due))}</small>
          <strong>{task.title} — {timeStr(task.due)} цагт {task.type === 'exam' ? 'хаагдана' : 'дуусна'}</strong>
          <small className="banner-sub">{task.course} · {s.short}</small>
        </span>
      </button>
    );
  }
  return (
    <button className="banner" onClick={() => onOpen(task)}>
      <span className="banner-icon big"><Icon name="alarm" size={22} /></span>
      <span>
        <small className="banner-kicker">{countdown(task.due)}</small>
        <strong>{task.title}</strong>
        <small className="banner-sub">{task.course} · {s.short} · {timeStr(task.due)}</small>
      </span>
    </button>
  );
}

export { shortDate };

// Жагсаалтыг төлвөөр ангилна: Хоцорсон → Хийгдэж байгаа → Эхлээгүй → Дууссан
export const STATUS_GROUPS = [
  ['overdue', 'Хоцорсон', 'Хугацаа нь өнгөрсөн, дуусаагүй'],
  ['doing', 'Хийгдэж байгаа', 'Эхэлсэн ажлууд'],
  ['todo', 'Эхлээгүй', 'Хараахан эхлээгүй'],
  ['done', 'Дууссан', 'Дуусгасан ажлууд'],
];
export const groupOf = (t) => (t.done ? 'done' : isOverdue(t) ? 'overdue' : statusOf(t));

export function StatusBoard({ tasks, onToggle, onOpen, filter, setFilter }) {
  const [showAllDone, setShowAllDone] = useState(false);
  const list = tasks.filter((t) => !t.cancelled);
  const by = { overdue: [], doing: [], todo: [], done: [] };
  for (const t of list) by[groupOf(t)].push(t);
  by.overdue.sort((a, b) => a.due.localeCompare(b.due));
  by.doing.sort((a, b) => a.due.localeCompare(b.due));
  by.todo.sort((a, b) => a.due.localeCompare(b.due));
  by.done.sort((a, b) => (b.doneAt || b.due).localeCompare(a.doneAt || a.due));
  const shown = filter === 'all' ? STATUS_GROUPS : STATUS_GROUPS.filter(([k]) => k === filter);
  return (
    <div className="status-board">
      <div className="status-tabs" role="tablist" aria-label="Төлвөөр шүүх">
        <button role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>Бүгд <b>{list.length}</b></button>
        {STATUS_GROUPS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={filter === k} className={`${filter === k ? 'on' : ''} st-tab-${k}`} onClick={() => setFilter(k)}>{label} <b>{by[k].length}</b></button>
        ))}
      </div>
      {list.length === 0 && <EmptyState title="Даалгавар алга" text="«+» товчоор эхний даалгавраа нэмээрэй." />}
      {list.length > 0 && shown.map(([k, label, hint]) => {
        let items = by[k];
        const cut = k === 'done' && filter === 'all' && !showAllDone && items.length > 5;
        if (cut) items = items.slice(0, 5);
        return (
          <section key={k} className={`group status-sec sec-${k}`}>
            <h3><span className={`sec-dot dot-${k}`} />{label} <small className="group-hint">· {by[k].length} · {hint}</small></h3>
            {by[k].length === 0
              ? <p className="muted small sec-empty">{k === 'overdue' ? 'Хоцорсон ажил алга — сайн байна!' : 'Энд даалгавар алга.'}</p>
              : items.map((t) => <TaskCard key={t.id} task={t} onToggle={onToggle} onOpen={onOpen} />)}
            {cut && <button className="link sec-more" onClick={() => setShowAllDone(true)}>Бүгдийг харах ({by[k].length}) →</button>}
          </section>
        );
      })}
    </div>
  );
}
