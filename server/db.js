// SQLite cache of fetched Jira tasks.
import Database from 'better-sqlite3'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const db = new Database(join(__dirname, 'data.db'))
db.pragma('journal_mode = WAL')

db.exec(`
CREATE TABLE IF NOT EXISTS tasks (
  key TEXT PRIMARY KEY,
  summary TEXT, status TEXT, priority TEXT, assignee TEXT, assignedQC TEXT,
  qcWeight REAL, storyPoints REAL, environment TEXT, labels TEXT, project TEXT, component TEXT,
  created TEXT, updated TEXT, duedate TEXT, bugCount INTEGER,
  sprint TEXT, type TEXT, enddate TEXT, reporter TEXT, linkedTask TEXT,
  planSeconds REAL DEFAULT 0, loggedSeconds REAL DEFAULT 0,
  epic TEXT, epicName TEXT, severity TEXT
);
CREATE TABLE IF NOT EXISTS bug_backlog (
  key TEXT PRIMARY KEY,
  summary TEXT, status TEXT, priority TEXT, assignee TEXT, assignedQC TEXT,
  qcWeight REAL, storyPoints REAL, environment TEXT, labels TEXT, project TEXT, component TEXT,
  created TEXT, updated TEXT, duedate TEXT, bugCount INTEGER,
  sprint TEXT, type TEXT, enddate TEXT, reporter TEXT, linkedTask TEXT,
  planSeconds REAL DEFAULT 0, loggedSeconds REAL DEFAULT 0,
  epic TEXT, epicName TEXT, severity TEXT
);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS clear_docs (
  id TEXT PRIMARY KEY,
  project TEXT NOT NULL,
  sprint TEXT,
  quarter TEXT,
  year INTEGER,
  task_keys TEXT NOT NULL,
  thread_title TEXT NOT NULL,
  thread_url TEXT,
  content TEXT NOT NULL,
  issue_count INTEGER DEFAULT 1,
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS clear_doc_task_status (
  task_key TEXT PRIMARY KEY,
  status TEXT DEFAULT 'not_needed',
  note TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS improve_docs (
  id TEXT PRIMARY KEY,
  origin_task_key TEXT NOT NULL,
  target_task_key TEXT,
  slack_url TEXT,
  content TEXT NOT NULL,
  resolution TEXT,
  project TEXT NOT NULL,
  sprint TEXT,
  quarter TEXT,
  year INTEGER,
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS its_tickets (
  key TEXT PRIMARY KEY,
  summary TEXT,
  title TEXT,
  link TEXT,
  project TEXT,
  type TEXT,
  priority TEXT,
  status TEXT,
  status_category TEXT,
  resolution TEXT,
  assignee TEXT,
  assignee_username TEXT,
  reporter TEXT,
  labels TEXT,
  created TEXT,
  updated TEXT,
  resolved TEXT,
  component TEXT,
  classify TEXT,
  sla_first_response TEXT,
  sla_first_response_remaining TEXT,
  sla_first_response_breached INTEGER DEFAULT 0,
  sla_resolution TEXT,
  sla_resolution_remaining TEXT,
  sla_resolution_breached INTEGER DEFAULT 0,
  linked_bugs TEXT,
  quarter TEXT,
  year INTEGER,
  imported_at TEXT
);
CREATE TABLE IF NOT EXISTS non_its_feedbacks (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  project TEXT DEFAULT 'GOP',
  title TEXT NOT NULL,
  slack_url TEXT,
  slack_title TEXT,
  resolution TEXT,
  status TEXT DEFAULT 'Đã xử lý / phản hồi kết luận',
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS release_history (
  id TEXT PRIMARY KEY,
  team_name TEXT,
  task_keys TEXT,
  mention_tag TEXT,
  notification_msg TEXT,
  scope_msg TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS issues (
  id TEXT PRIMARY KEY,
  created_date TEXT NOT NULL,
  title TEXT,
  content TEXT NOT NULL,
  images TEXT DEFAULT '[]',
  links TEXT DEFAULT '[]',
  solution TEXT,
  status TEXT DEFAULT 'open',
  priority TEXT DEFAULT 'medium',
  project TEXT DEFAULT 'GOP',
  assignee TEXT,
  created_at TEXT,
  updated_at TEXT
);
CREATE TABLE IF NOT EXISTS gms_cycle_snapshots (
  cycle_key TEXT PRIMARY KEY,
  suite_id TEXT,
  pass_count INTEGER DEFAULT 0,
  fail_count INTEGER DEFAULT 0,
  not_executed_count INTEGER DEFAULT 0,
  total_cases INTEGER DEFAULT 0,
  pipeline_id INTEGER,
  git_sha TEXT,
  latest_run_at TEXT,
  latest_run_tc_count INTEGER DEFAULT 0,
  status_note TEXT,
  cases_json TEXT DEFAULT '[]',
  saved_at TEXT
);
CREATE TABLE IF NOT EXISTS gms_run_queue (
  run_id TEXT PRIMARY KEY,
  cycle_key TEXT NOT NULL,
  suite_id TEXT NOT NULL,
  suite_name TEXT,
  case_key TEXT DEFAULT 'ALL',
  tc_count INTEGER DEFAULT 0,
  pipeline_id INTEGER,
  job_id INTEGER,
  git_sha TEXT,
  status TEXT DEFAULT 'queued',
  warning_msg TEXT,
  synced INTEGER DEFAULT 0,
  created_at TEXT,
  updated_at TEXT
);
`)

try { db.exec('ALTER TABLE tasks ADD COLUMN sprint TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN type TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN enddate TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN reporter TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN linkedTask TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN storyPoints REAL;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN environment TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN sprint TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN type TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN enddate TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN reporter TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN linkedTask TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN storyPoints REAL;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN environment TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN planSeconds REAL DEFAULT 0;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN loggedSeconds REAL DEFAULT 0;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN planSeconds REAL DEFAULT 0;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN loggedSeconds REAL DEFAULT 0;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN epic TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN epicName TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE tasks ADD COLUMN severity TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN epic TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN epicName TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE bug_backlog ADD COLUMN severity TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE its_tickets ADD COLUMN sla_first_response_detail TEXT;'); } catch (e) { }
try { db.exec('ALTER TABLE its_tickets ADD COLUMN sla_resolution_detail TEXT;'); } catch (e) { }
try { db.exec("ALTER TABLE issues ADD COLUMN images TEXT DEFAULT '[]';"); } catch (e) { }
try { db.exec("ALTER TABLE gms_cycle_snapshots ADD COLUMN category TEXT DEFAULT 'regression';"); } catch (e) { }
try { db.exec('ALTER TABLE gms_cycle_snapshots ADD COLUMN blocked_count INTEGER DEFAULT 0;'); } catch (e) { }
try { db.exec("ALTER TABLE gms_run_queue ADD COLUMN batch_id TEXT DEFAULT '';"); } catch (e) { }
try { db.exec('ALTER TABLE gms_run_queue ADD COLUMN continue_on_fail INTEGER DEFAULT 0;'); } catch (e) { }

db.exec(`
CREATE TABLE IF NOT EXISTS gms_regression_tasks (
  id TEXT PRIMARY KEY,
  issue_key TEXT NOT NULL UNIQUE,
  issue_id TEXT DEFAULT '',
  summary TEXT NOT NULL,
  sprint_id INTEGER,
  sprint_name TEXT DEFAULT '',
  environment TEXT DEFAULT 'Production',
  qc_weight REAL DEFAULT 5,
  start_date TEXT DEFAULT '',
  end_date TEXT DEFAULT '',
  labels_json TEXT DEFAULT '[]',
  cycle_keys_json TEXT DEFAULT '[]',
  linked_cycles_json TEXT DEFAULT '{}',
  priority_notes TEXT DEFAULT '',
  description TEXT DEFAULT '',
  status TEXT DEFAULT 'created',
  jira_comments_json TEXT DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gms_regression_batches (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL,
  issue_key TEXT NOT NULL,
  batch_type TEXT DEFAULT 'full',
  cycle_keys_json TEXT DEFAULT '[]',
  queue_run_ids_json TEXT DEFAULT '[]',
  continue_on_fail INTEGER DEFAULT 1,
  status TEXT DEFAULT 'running',
  started_at TEXT NOT NULL,
  finished_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gms_reg_batches_task ON gms_regression_batches(task_id, started_at DESC);
`)

db.exec(`
CREATE TABLE IF NOT EXISTS gms_run_history (
  id TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'regression',
  cycle_key TEXT NOT NULL,
  suite_name TEXT DEFAULT '',
  module_label TEXT DEFAULT '',
  task_key TEXT DEFAULT '',
  trigger_source TEXT DEFAULT 'sync_detected',
  run_id TEXT DEFAULT '',
  pipeline_id INTEGER,
  git_sha TEXT DEFAULT '',
  pass_count INTEGER DEFAULT 0,
  fail_count INTEGER DEFAULT 0,
  blocked_count INTEGER DEFAULT 0,
  not_executed_count INTEGER DEFAULT 0,
  total_cases INTEGER DEFAULT 0,
  pass_rate REAL DEFAULT 0,
  duration_ms INTEGER DEFAULT 0,
  failed_cases_json TEXT DEFAULT '[]',
  note TEXT DEFAULT '',
  run_at TEXT,
  recorded_at TEXT NOT NULL,
  dedup_key TEXT
);
CREATE INDEX IF NOT EXISTS idx_gms_run_history_cat_time ON gms_run_history(category, run_at DESC);
CREATE INDEX IF NOT EXISTS idx_gms_run_history_cycle ON gms_run_history(cycle_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_gms_run_history_dedup ON gms_run_history(dedup_key);
`)

try { db.exec("ALTER TABLE gms_run_history ADD COLUMN run_scope TEXT DEFAULT 'full';"); } catch (e) { }
try { db.exec('ALTER TABLE gms_run_history ADD COLUMN executed_in_run INTEGER DEFAULT 0;'); } catch (e) { }
try { db.exec('ALTER TABLE gms_run_history ADD COLUMN run_pass_count INTEGER DEFAULT 0;'); } catch (e) { }
try { db.exec('ALTER TABLE gms_run_history ADD COLUMN run_fail_count INTEGER DEFAULT 0;'); } catch (e) { }
try { db.exec('ALTER TABLE gms_run_history ADD COLUMN run_blocked_count INTEGER DEFAULT 0;'); } catch (e) { }
try { db.exec("ALTER TABLE gms_run_history ADD COLUMN case_outcomes_json TEXT DEFAULT '[]';"); } catch (e) { }

const ISSUE_COLUMNS = 'key,summary,status,priority,assignee,assignedQC,qcWeight,storyPoints,environment,labels,project,component,created,updated,duedate,bugCount,sprint,type,enddate,reporter,linkedTask,planSeconds,loggedSeconds,epic,epicName,severity'
const ISSUE_VALUES = '@key,@summary,@status,@priority,@assignee,@assignedQC,@qcWeight,@storyPoints,@environment,@labels,@project,@component,@created,@updated,@duedate,@bugCount,@sprint,@type,@enddate,@reporter,@linkedTask,@planSeconds,@loggedSeconds,@epic,@epicName,@severity'

const insertTasks = db.prepare(`
INSERT INTO tasks (${ISSUE_COLUMNS})
VALUES (${ISSUE_VALUES})
`)

const insertBugBacklog = db.prepare(`
INSERT INTO bug_backlog (${ISSUE_COLUMNS})
VALUES (${ISSUE_VALUES})
`)

function persistIssues(table, rows, projectFilter) {
  const insert = table === 'tasks' ? insertTasks : insertBugBacklog
  const tx = db.transaction((items) => {
    if (projectFilter) {
      db.prepare(`DELETE FROM ${table} WHERE project = ?`).run(projectFilter)
    } else {
      db.prepare(`DELETE FROM ${table}`).run()
    }
    for (const r of items) {
      insert.run({
        ...r,
        storyPoints: Number(r.storyPoints) || 0,
        environment: r.environment || '',
        labels: JSON.stringify(r.labels || []),
        type: r.type || 'Task',
        enddate: r.enddate || null,
        reporter: r.reporter || '',
        linkedTask: r.linkedTask || '',
        planSeconds: Number(r.planSeconds) || 0,
        loggedSeconds: Number(r.loggedSeconds) || 0,
        epic: r.epic || '',
        epicName: r.epicName || '',
        severity: r.severity || '',
      })
    }
  })
  tx(rows)
  setMeta('lastRefresh', new Date().toISOString())
}

export function setMeta(k, v) {
  db.prepare('INSERT INTO meta (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=?').run(k, v, v)
}

export function getMeta(k) {
  return db.prepare('SELECT v FROM meta WHERE k=?').get(k)?.v || null
}

// Replace the cache with the freshly fetched set (drops stale tasks too).
export function saveTasks(tasks, projectFilter) {
  persistIssues('tasks', tasks, projectFilter)
}

export function saveBugBacklog(tasks, projectFilter) {
  persistIssues('bug_backlog', tasks, projectFilter)
}

export function getTasks() {
  return db.prepare('SELECT * FROM tasks').all().map((r) => ({ ...r, labels: JSON.parse(r.labels || '[]') }))
}

export function getTasksByKeys(keys = []) {
  const uniqueKeys = [...new Set((keys || []).filter(Boolean))]
  if (uniqueKeys.length === 0) return {}
  const placeholders = uniqueKeys.map(() => '?').join(',')
  const rows = db
    .prepare(
      `SELECT key, summary, status, priority, assignee, assignedQC, sprint, enddate, component
       FROM tasks WHERE key IN (${placeholders})`
    )
    .all(...uniqueKeys)
  const map = {}
  for (const r of rows) {
    map[r.key] = r
  }
  return map
}

export function getBugBacklog() {
  return db.prepare('SELECT * FROM bug_backlog').all().map((r) => ({ ...r, labels: JSON.parse(r.labels || '[]') }))
}

export function getClearDocs(filters = {}) {
  let query = 'SELECT * FROM clear_docs'
  const conditions = []
  const params = []

  if (filters.project) {
    conditions.push('project = ?')
    params.push(filters.project)
  }
  if (filters.quarter) {
    conditions.push('quarter = ?')
    params.push(filters.quarter)
  }
  if (filters.year) {
    conditions.push('year = ?')
    params.push(Number(filters.year))
  }
  if (filters.sprint) {
    conditions.push('sprint = ?')
    params.push(filters.sprint)
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ')
  }
  query += ' ORDER BY created_at DESC'

  const rows = db.prepare(query).all(...params)
  return rows.map((r) => ({
    id: r.id,
    project: r.project,
    sprint: r.sprint,
    quarter: r.quarter,
    year: r.year,
    taskKeys: JSON.parse(r.task_keys || '[]'),
    threadTitle: r.thread_title,
    threadUrl: r.thread_url,
    content: r.content,
    issueCount: r.issue_count || 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))
}

export function saveClearDoc(doc) {
  const stmt = db.prepare(`
    INSERT INTO clear_docs (
      id, project, sprint, quarter, year, task_keys, thread_title, thread_url, content, issue_count, created_at, updated_at
    ) VALUES (
      @id, @project, @sprint, @quarter, @year, @task_keys, @thread_title, @thread_url, @content, @issue_count, @created_at, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      project = @project,
      sprint = @sprint,
      quarter = @quarter,
      year = @year,
      task_keys = @task_keys,
      thread_title = @thread_title,
      thread_url = @thread_url,
      content = @content,
      issue_count = @issue_count,
      updated_at = @updated_at
  `)

  stmt.run({
    id: doc.id,
    project: doc.project || 'GOP',
    sprint: doc.sprint || '',
    quarter: doc.quarter || '',
    year: doc.year ? Number(doc.year) : null,
    task_keys: JSON.stringify(doc.taskKeys || []),
    thread_title: doc.threadTitle || '',
    thread_url: doc.threadUrl || '',
    content: doc.content || '',
    issue_count: Number(doc.issueCount) || 1,
    created_at: doc.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
}

export function deleteClearDoc(id) {
  return db.prepare('DELETE FROM clear_docs WHERE id = ?').run(id)
}

export function getClearDocTaskStatuses() {
  const rows = db.prepare('SELECT * FROM clear_doc_task_status').all()
  const map = {}
  for (const r of rows) {
    map[r.task_key] = { status: r.status, note: r.note, updatedAt: r.updated_at }
  }
  return map
}

export function setClearDocTaskStatus(taskKey, status = 'not_needed', note = '') {
  return db.prepare(`
    INSERT INTO clear_doc_task_status (task_key, status, note, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(task_key) DO UPDATE SET
      status = excluded.status,
      note = excluded.note,
      updated_at = excluded.updated_at
  `).run(taskKey, status, note, new Date().toISOString())
}

export function deleteClearDocTaskStatus(taskKey) {
  return db.prepare('DELETE FROM clear_doc_task_status WHERE task_key = ?').run(taskKey)
}

export function getImproveDocs(filters = {}) {
  let query = 'SELECT * FROM improve_docs'
  const conditions = []
  const params = []

  if (filters.project && filters.project !== 'all') {
    conditions.push('project = ?')
    params.push(filters.project)
  }
  if (filters.quarter && filters.quarter !== 'all') {
    conditions.push('quarter = ?')
    params.push(filters.quarter)
  }
  if (filters.year && filters.year !== 'all') {
    conditions.push('year = ?')
    params.push(Number(filters.year))
  }
  if (filters.sprint && filters.sprint !== 'all') {
    conditions.push('sprint = ?')
    params.push(filters.sprint)
  }
  if (filters.hasTargetCard === 'yes') {
    conditions.push("target_task_key IS NOT NULL AND TRIM(target_task_key) != ''")
  } else if (filters.hasTargetCard === 'no') {
    conditions.push("(target_task_key IS NULL OR TRIM(target_task_key) = '')")
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ')
  }
  query += ' ORDER BY created_at DESC'

  const rows = db.prepare(query).all(...params)
  return rows.map((r) => ({
    id: r.id,
    originTaskKey: r.origin_task_key,
    targetTaskKey: r.target_task_key || '',
    slackUrl: r.slack_url || '',
    content: r.content,
    resolution: r.resolution || '',
    project: r.project,
    sprint: r.sprint,
    quarter: r.quarter,
    year: r.year,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))
}

export function saveImproveDoc(doc) {
  const stmt = db.prepare(`
    INSERT INTO improve_docs (
      id, origin_task_key, target_task_key, slack_url, content, resolution, project, sprint, quarter, year, created_at, updated_at
    ) VALUES (
      @id, @origin_task_key, @target_task_key, @slack_url, @content, @resolution, @project, @sprint, @quarter, @year, @created_at, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      origin_task_key = @origin_task_key,
      target_task_key = @target_task_key,
      slack_url = @slack_url,
      content = @content,
      resolution = @resolution,
      project = @project,
      sprint = @sprint,
      quarter = @quarter,
      year = @year,
      updated_at = @updated_at
  `)

  stmt.run({
    id: doc.id,
    origin_task_key: doc.originTaskKey || '',
    target_task_key: doc.targetTaskKey || '',
    slack_url: doc.slackUrl || '',
    content: doc.content || '',
    resolution: doc.resolution || '',
    project: doc.project || 'GOP',
    sprint: doc.sprint || '',
    quarter: doc.quarter || '',
    year: doc.year ? Number(doc.year) : null,
    created_at: doc.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
}

export function updateImproveDocTargetCard(id, targetTaskKey) {
  return db.prepare(`
    UPDATE improve_docs
    SET target_task_key = ?, updated_at = ?
    WHERE id = ?
  `).run(targetTaskKey || '', new Date().toISOString(), id)
}

export function deleteImproveDoc(id) {
  return db.prepare('DELETE FROM improve_docs WHERE id = ?').run(id)
}

// Seed default improve docs from initial screenshot if empty
try {
  const countImprove = db.prepare('SELECT count(*) as c FROM improve_docs').get().c
  if (countImprove === 0) {
    const seedItems = [
      {
        id: 'imp_seed_1',
        originTaskKey: 'GOP-3986',
        targetTaskKey: 'GOP-4394',
        slackUrl: '',
        content: 'Lịch sử tạo/thu hồi yêu cầu Sửa cước hiển thị thừa tiền hủy, tiền hoàn dù không có hai field này khi tạo yêu cầu.',
        resolution: 'Tách card riêng để xử lý.',
        project: 'GOP',
        sprint: 'GMS 08/09/2026 - 21/09/2026',
        quarter: 'Q3',
        year: 2026,
      },
      {
        id: 'imp_seed_2',
        originTaskKey: 'GOP-3986',
        targetTaskKey: 'GOP-4395',
        slackUrl: '',
        content: 'Lịch sử yêu cầu giao nhận tận nơi bỏ trống loại yêu cầu (Hủy lấy/giao, Sửa thông tin lấy/giao), đồng thời thừa tiền hủy, tiền hoàn.',
        resolution: 'Tách card riêng để xử lý.',
        project: 'GOP',
        sprint: 'GMS 08/09/2026 - 21/09/2026',
        quarter: 'Q3',
        year: 2026,
      },
      {
        id: 'imp_seed_3',
        originTaskKey: 'GOP-4018',
        targetTaskKey: 'GOP-4363',
        slackUrl: '',
        content: 'Chuyển phơi thành công nhưng không chuyển Booking Sheet sang chuyến mới để kiểm tra và thao tác tiếp.',
        resolution: 'Tạm bypass, fix sau.',
        project: 'GOP',
        sprint: 'GMS 08/09/2026 - 21/09/2026',
        quarter: 'Q3',
        year: 2026,
      },
      {
        id: 'imp_seed_4',
        originTaskKey: 'GOP-4018',
        targetTaskKey: 'GOP-4365',
        slackUrl: '',
        content: 'Phơi nhúng trên BMS chưa cập nhật cấu hình hiển thị sau khi nhấn Làm mới; hiện phải clear cache.',
        resolution: 'Improve cơ chế đồng bộ sau.',
        project: 'GOP',
        sprint: 'GMS 08/09/2026 - 21/09/2026',
        quarter: 'Q3',
        year: 2026,
      },
      {
        id: 'imp_seed_5',
        originTaskKey: 'GOP-4348',
        targetTaskKey: '',
        slackUrl: '',
        content: 'Trạng thái cuộc gọi trong chi tiết đơn hàng chưa lấy màu nền như ngoài bảng hàng.',
        resolution: 'UI enhance sau.',
        project: 'GOP',
        sprint: 'GMS 08/09/2026 - 21/09/2026',
        quarter: 'Q3',
        year: 2026,
      },
      {
        id: 'imp_seed_6',
        originTaskKey: 'GOP-4348',
        targetTaskKey: '',
        slackUrl: '',
        content: 'Cần bổ sung cách hiển thị khi nội dung trạng thái cuộc gọi quá dài.',
        resolution: 'UI enhance sau.',
        project: 'GOP',
        sprint: 'GMS 08/09/2026 - 21/09/2026',
        quarter: 'Q3',
        year: 2026,
      },
    ]
    for (const item of seedItems) {
      saveImproveDoc(item)
    }
  }
} catch (e) {
  console.error('Error seeding improve_docs:', e)
}

const insertItsTicket = db.prepare(`
  INSERT INTO its_tickets (
    key, summary, title, link, project, type, priority, status, status_category, resolution,
    assignee, assignee_username, reporter, labels, created, updated, resolved, component,
    classify, sla_first_response, sla_first_response_remaining, sla_first_response_breached,
    sla_resolution, sla_resolution_remaining, sla_resolution_breached, linked_bugs,
    quarter, year, imported_at, sla_first_response_detail, sla_resolution_detail
  ) VALUES (
    @key, @summary, @title, @link, @project, @type, @priority, @status, @status_category, @resolution,
    @assignee, @assignee_username, @reporter, @labels, @created, @updated, @resolved, @component,
    @classify, @sla_first_response, @sla_first_response_remaining, @sla_first_response_breached,
    @sla_resolution, @sla_resolution_remaining, @sla_resolution_breached, @linked_bugs,
    @quarter, @year, @imported_at, @sla_first_response_detail, @sla_resolution_detail
  )
  ON CONFLICT(key) DO UPDATE SET
    summary = excluded.summary,
    title = excluded.title,
    link = excluded.link,
    project = excluded.project,
    type = excluded.type,
    priority = excluded.priority,
    status = excluded.status,
    status_category = excluded.status_category,
    resolution = excluded.resolution,
    assignee = excluded.assignee,
    assignee_username = excluded.assignee_username,
    reporter = excluded.reporter,
    labels = excluded.labels,
    created = excluded.created,
    updated = excluded.updated,
    resolved = excluded.resolved,
    component = excluded.component,
    classify = excluded.classify,
    sla_first_response = excluded.sla_first_response,
    sla_first_response_remaining = excluded.sla_first_response_remaining,
    sla_first_response_breached = excluded.sla_first_response_breached,
    sla_resolution = excluded.sla_resolution,
    sla_resolution_remaining = excluded.sla_resolution_remaining,
    sla_resolution_breached = excluded.sla_resolution_breached,
    linked_bugs = excluded.linked_bugs,
    quarter = excluded.quarter,
    year = excluded.year,
    imported_at = excluded.imported_at,
    sla_first_response_detail = excluded.sla_first_response_detail,
    sla_resolution_detail = excluded.sla_resolution_detail
`)

export function saveItsTickets(tickets, replace = false) {
  const tx = db.transaction((rows) => {
    if (replace) {
      db.prepare('DELETE FROM its_tickets').run()
    }
    const now = new Date().toISOString()
    for (const t of rows) {
      insertItsTicket.run({
        key: t.key,
        summary: t.summary || '',
        title: t.title || t.summary || '',
        link: t.link || `https://jira.vexere.net/browse/${t.key}`,
        project: t.project || 'ITS',
        type: t.type || 'Bug',
        priority: t.priority || 'Medium',
        status: t.status || 'Open',
        status_category: t.statusCategory || t.status_category || '',
        resolution: t.resolution || '',
        assignee: t.assignee || '',
        assignee_username: t.assigneeUsername || t.assignee_username || '',
        reporter: t.reporter || '',
        labels: JSON.stringify(t.labels || []),
        created: t.created || '',
        updated: t.updated || '',
        resolved: t.resolved || '',
        component: t.component || '',
        classify: t.classify || '',
        sla_first_response: t.slaFirstResponse || t.sla_first_response || '',
        sla_first_response_remaining: t.slaFirstResponseRemaining || t.sla_first_response_remaining || '',
        sla_first_response_breached: t.slaFirstResponseBreached ? 1 : 0,
        sla_resolution: t.slaResolution || t.sla_resolution || '',
        sla_resolution_remaining: t.slaResolutionRemaining || t.sla_resolution_remaining || '',
        sla_resolution_breached: t.slaResolutionBreached ? 1 : 0,
        linked_bugs: JSON.stringify(t.linkedBugs || t.linked_bugs || []),
        quarter: t.quarter || '',
        year: t.year ? Number(t.year) : null,
        imported_at: t.importedAt || now,
        sla_first_response_detail: JSON.stringify(t.slaFirstResponseDetail || {}),
        sla_resolution_detail: JSON.stringify(t.slaResolutionDetail || {}),
      })
    }
  })
  tx(tickets)
  setMeta('itsLastImport', new Date().toISOString())
}

export function getItsTickets() {
  const rows = db.prepare('SELECT * FROM its_tickets ORDER BY created DESC').all()
  return rows.map((r) => ({
    key: r.key,
    summary: r.summary,
    title: r.title,
    link: r.link,
    project: r.project,
    type: r.type,
    priority: r.priority,
    status: r.status,
    statusCategory: r.status_category,
    resolution: r.resolution,
    assignee: r.assignee,
    assigneeUsername: r.assignee_username,
    reporter: r.reporter,
    labels: JSON.parse(r.labels || '[]'),
    created: r.created,
    updated: r.updated,
    resolved: r.resolved,
    component: r.component,
    classify: r.classify,
    slaFirstResponse: r.sla_first_response,
    slaFirstResponseRemaining: r.sla_first_response_remaining,
    slaFirstResponseBreached: Boolean(r.sla_first_response_breached),
    slaFirstResponseDetail: JSON.parse(r.sla_first_response_detail || '{}'),
    slaResolution: r.sla_resolution,
    slaResolutionRemaining: r.sla_resolution_remaining,
    slaResolutionBreached: Boolean(r.sla_resolution_breached),
    slaResolutionDetail: JSON.parse(r.sla_resolution_detail || '{}'),
    linkedBugs: JSON.parse(r.linked_bugs || '[]'),
    quarter: r.quarter,
    year: r.year,
    importedAt: r.imported_at,
  }))
}

export function clearItsTickets() {
  return db.prepare('DELETE FROM its_tickets').run()
}

export function deleteItsTicket(key) {
  return db.prepare('DELETE FROM its_tickets WHERE key = ?').run(key)
}

// Seed initial sample ticket ITS-29638 if table is empty
try {
  const count = db.prepare('SELECT count(*) as c FROM its_tickets').get()?.c || 0
  if (count === 0) {
    saveItsTickets([{
      key: 'ITS-29638',
      title: '[ITS-29638] Thành Công - k trả đx tiền thu hộ',
      summary: 'Thành Công - k trả đx tiền thu hộ',
      link: 'https://jira.vexere.net/browse/ITS-29638',
      project: 'ITS',
      type: 'Bug',
      priority: 'Medium',
      status: 'Done',
      statusCategory: 'done',
      resolution: 'Done',
      assignee: 'Nguyễn Phú Thành (QC)',
      assigneeUsername: 'phuthanh.nguyen@vexere.com',
      reporter: 'Trần Tiến Phong (SI SaaS)',
      labels: ['Q3-2026'],
      created: 'Thu, 27 Aug 2026 08:40:13 +0700',
      updated: 'Thu, 8 Oct 2026 16:04:36 +0700',
      resolved: 'Fri, 4 Sep 2026 17:35:26 +0700',
      component: 'SaaS - GMS',
      classify: 'Feedback bug > Rule sản phẩm',
      slaFirstResponse: '5h 30m',
      slaFirstResponseRemaining: '5:30',
      slaFirstResponseBreached: false,
      slaResolution: '3d 3h',
      slaResolutionRemaining: '21:30',
      slaResolutionBreached: false,
      linkedBugs: [{ key: 'GOP-4346', link: 'https://jira.vexere.net/browse/GOP-4346', type: 'relates to' }],
      quarter: 'Q3',
      year: 2026,
    }])
  }
} catch (e) {
  console.error('Lỗi khởi tạo mẫu ITS:', e.message)
}

// Non-ITS Feedback helper methods
const insertNonItsFeedback = db.prepare(`
  INSERT INTO non_its_feedbacks (
    id, date, project, title, slack_url, slack_title, resolution, status, created_at, updated_at
  ) VALUES (
    @id, @date, @project, @title, @slack_url, @slack_title, @resolution, @status, @created_at, @updated_at
  )
  ON CONFLICT(id) DO UPDATE SET
    date = excluded.date,
    project = excluded.project,
    title = excluded.title,
    slack_url = excluded.slack_url,
    slack_title = excluded.slack_title,
    resolution = excluded.resolution,
    status = excluded.status,
    updated_at = excluded.updated_at
`)

export function saveNonItsFeedback(item) {
  const now = new Date().toISOString()
  const id = item.id || 'nif_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)
  insertNonItsFeedback.run({
    id,
    date: item.date || now.split('T')[0],
    project: item.project || 'GOP',
    title: item.title || '',
    slack_url: item.slackUrl || item.slack_url || '',
    slack_title: item.slackTitle || item.slack_title || '',
    resolution: item.resolution || '',
    status: item.status || 'Đã xử lý / phản hồi kết luận',
    created_at: item.createdAt || item.created_at || now,
    updated_at: now,
  })
  return id
}

export function getNonItsFeedbacks(filters = {}) {
  let query = 'SELECT * FROM non_its_feedbacks'
  const conditions = []
  const params = []

  if (filters.fromDate) {
    conditions.push('date >= ?')
    params.push(filters.fromDate)
  }
  if (filters.toDate) {
    conditions.push('date <= ?')
    params.push(filters.toDate)
  }
  if (filters.project) {
    conditions.push('project = ?')
    params.push(filters.project)
  }
  if (filters.status) {
    conditions.push('status = ?')
    params.push(filters.status)
  }
  if (filters.search) {
    conditions.push('(title LIKE ? OR resolution LIKE ?)')
    const s = `%${filters.search}%`
    params.push(s, s)
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ')
  }
  query += ' ORDER BY date DESC, created_at DESC'

  const rows = db.prepare(query).all(...params)
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    project: r.project,
    title: r.title,
    slackUrl: r.slack_url,
    slackTitle: r.slack_title,
    resolution: r.resolution,
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))
}

export function deleteNonItsFeedback(id) {
  return db.prepare('DELETE FROM non_its_feedbacks WHERE id = ?').run(id)
}

// Seed sample non-ITS feedback if empty
try {
  const fbCount = db.prepare('SELECT count(*) as c FROM non_its_feedbacks').get()?.c || 0
  if (fbCount === 0) {
    saveNonItsFeedback({
      id: 'fb_sample_1',
      date: '2026-07-14',
      project: 'GOP',
      title: 'Phúc Lợi — phụ phí không tự áp dụng',
      slackUrl: 'https://vexere.slack.com/archives/C018WQWPR9Q/p1784016615812979',
      slackTitle: 'Thread 5',
      resolution: 'Giải thích ngưỡng giá trị hàng và cách tính VAT theo cước tự động; Dev xác nhận logic cũ không thay đổi.',
      status: 'Đã xử lý / phản hồi kết luận',
    })
  }
} catch (e) {
  console.error('Lỗi khởi tạo mẫu non-ITS feedback:', e.message)
}

// Release History helpers
const insertReleaseHistory = db.prepare(`
  INSERT INTO release_history (id, team_name, task_keys, mention_tag, notification_msg, scope_msg, created_at)
  VALUES (@id, @team_name, @task_keys, @mention_tag, @notification_msg, @scope_msg, @created_at)
  ON CONFLICT(id) DO UPDATE SET
    team_name = excluded.team_name,
    task_keys = excluded.task_keys,
    mention_tag = excluded.mention_tag,
    notification_msg = excluded.notification_msg,
    scope_msg = excluded.scope_msg
`)

export function saveReleaseHistory(entry) {
  const id = entry.id || 'rel_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6)
  const createdAt = entry.createdAt || new Date().toISOString()
  insertReleaseHistory.run({
    id,
    team_name: entry.teamName || 'Team GMS',
    task_keys: Array.isArray(entry.taskKeys) ? entry.taskKeys.join(',') : (entry.taskKeys || ''),
    mention_tag: entry.mentionTag || '@channel',
    notification_msg: entry.notificationMsg || '',
    scope_msg: entry.scopeMsg || '',
    created_at: createdAt,
  })
  return { id, ...entry, createdAt }
}

export function getReleaseHistory(limit = 30) {
  const rows = db.prepare('SELECT * FROM release_history ORDER BY created_at DESC LIMIT ?').all(limit)
  return rows.map((r) => ({
    id: r.id,
    teamName: r.team_name,
    taskKeys: r.task_keys ? r.task_keys.split(',') : [],
    mentionTag: r.mention_tag,
    notificationMsg: r.notification_msg,
    scopeMsg: r.scope_msg,
    createdAt: r.created_at,
  }))
}

export function deleteReleaseHistory(id) {
  return db.prepare('DELETE FROM release_history WHERE id = ?').run(id)
}

// ==========================================
// Issues Management (Quản lý Vấn đề)
// ==========================================

const insertIssue = db.prepare(`
  INSERT INTO issues (
    id, created_date, title, content, images, links, solution, status, priority, project, assignee, created_at, updated_at
  ) VALUES (
    @id, @created_date, @title, @content, @images, @links, @solution, @status, @priority, @project, @assignee, @created_at, @updated_at
  )
  ON CONFLICT(id) DO UPDATE SET
    created_date = excluded.created_date,
    title = excluded.title,
    content = excluded.content,
    images = excluded.images,
    links = excluded.links,
    solution = excluded.solution,
    status = excluded.status,
    priority = excluded.priority,
    project = excluded.project,
    assignee = excluded.assignee,
    updated_at = excluded.updated_at
`)

export function saveIssue(item) {
  const now = new Date().toISOString()
  const id = item.id || 'iss_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)
  const imagesJson = Array.isArray(item.images)
    ? JSON.stringify(item.images)
    : (typeof item.images === 'string' && item.images.trim() ? item.images : '[]')
  const linksJson = Array.isArray(item.links)
    ? JSON.stringify(item.links)
    : (typeof item.links === 'string' && item.links.trim() ? item.links : '[]')

  insertIssue.run({
    id,
    created_date: item.createdDate || item.created_date || now.split('T')[0],
    title: (item.title || '').trim(),
    content: (item.content || '').trim(),
    images: imagesJson,
    links: linksJson,
    solution: (item.solution || '').trim(),
    status: item.status || 'open',
    priority: item.priority || 'medium',
    project: item.project || 'GOP',
    assignee: item.assignee || '',
    created_at: item.createdAt || item.created_at || now,
    updated_at: now,
  })

  return {
    id,
    createdDate: item.createdDate || item.created_date || now.split('T')[0],
    title: (item.title || '').trim(),
    content: (item.content || '').trim(),
    images: typeof imagesJson === 'string' ? JSON.parse(imagesJson) : imagesJson,
    links: typeof linksJson === 'string' ? JSON.parse(linksJson) : linksJson,
    solution: (item.solution || '').trim(),
    status: item.status || 'open',
    priority: item.priority || 'medium',
    project: item.project || 'GOP',
    assignee: item.assignee || '',
    createdAt: item.createdAt || item.created_at || now,
    updatedAt: now,
  }
}

export function getIssues(filters = {}) {
  let query = 'SELECT * FROM issues'
  const conditions = []
  const params = []

  if (filters.fromDate) {
    conditions.push('created_date >= ?')
    params.push(filters.fromDate)
  }
  if (filters.toDate) {
    conditions.push('created_date <= ?')
    params.push(filters.toDate)
  }
  if (filters.status && filters.status !== 'all') {
    conditions.push('status = ?')
    params.push(filters.status)
  }
  if (filters.priority && filters.priority !== 'all') {
    conditions.push('priority = ?')
    params.push(filters.priority)
  }
  if (filters.project && filters.project !== 'all') {
    conditions.push('project = ?')
    params.push(filters.project)
  }
  if (filters.search && filters.search.trim()) {
    const s = `%${filters.search.trim()}%`
    conditions.push('(title LIKE ? OR content LIKE ? OR solution LIKE ?)')
    params.push(s, s, s)
  }

  if (conditions.length > 0) {
    query += ' WHERE ' + conditions.join(' AND ')
  }
  query += ' ORDER BY created_date DESC, created_at DESC'

  const rows = db.prepare(query).all(...params)
  return rows.map((r) => {
    let parsedImages = []
    try {
      parsedImages = r.images ? JSON.parse(r.images) : []
    } catch {
      parsedImages = []
    }
    let parsedLinks = []
    try {
      parsedLinks = r.links ? JSON.parse(r.links) : []
    } catch {
      parsedLinks = []
    }
    return {
      id: r.id,
      createdDate: r.created_date,
      title: r.title || '',
      content: r.content || '',
      images: Array.isArray(parsedImages) ? parsedImages : [],
      links: Array.isArray(parsedLinks) ? parsedLinks : [],
      solution: r.solution || '',
      status: r.status || 'open',
      priority: r.priority || 'medium',
      project: r.project || 'GOP',
      assignee: r.assignee || '',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }
  })
}

export function deleteIssue(id) {
  return db.prepare('DELETE FROM issues WHERE id = ?').run(id)
}

export function getIssueStats(filters = {}) {
  const issues = getIssues(filters)
  const total = issues.length
  const openCount = issues.filter((i) => i.status === 'open' || i.status === 'in_progress').length
  const resolvedCount = issues.filter((i) => i.status === 'resolved' || i.status === 'closed').length
  const criticalCount = issues.filter((i) => i.priority === 'critical' || i.priority === 'high').length
  const resolvedRate = total > 0 ? Math.round((resolvedCount / total) * 100) : 0

  return {
    total,
    openCount,
    resolvedCount,
    criticalCount,
    resolvedRate,
  }
}

// Seed sample issues if empty
try {
  const count = db.prepare('SELECT count(*) as c FROM issues').get()?.c || 0
  if (count === 0) {
    saveIssue({
      id: 'iss_sample_1',
      createdDate: '2026-03-15',
      title: 'Môi trường Staging bị lỗi 502 khi gọi API tính giá vé nâng cấp',
      content: 'Trong đợt release tính năng mới, môi trường Staging gateway trả về 502 Bad Gateway liên tục khi user thực hiện chọn ghế VIP và tính phụ phí. Nghi ngờ xung đột service định giá.',
      links: [
        { title: 'Slack trao đổi với Backend Team', url: 'https://vexere.slack.com/archives/C018WQWPR9Q/p1784016615812979' },
        { title: 'Jira Task phát sinh', url: 'https://jira.vexere.net/browse/GOP-1425' },
        { title: 'Log Datadog ghi nhận lỗi', url: 'https://app.datadoghq.com/logs' }
      ],
      solution: 'Backend đã rollback commit cấu hình rate limit ở API Gateway. QC đã test lại 15 kịch bản đặt vé trên Staging và xác nhận hoạt động bình thường, không còn lỗi 502.',
      status: 'resolved',
      priority: 'high',
      project: 'GOP',
      assignee: 'QC',
    })
    saveIssue({
      id: 'iss_sample_2',
      createdDate: '2026-03-20',
      title: 'Thiếu tài liệu đặc tả (BRD) cho kịch bản hoàn tiền tự động qua ZaloPay',
      content: 'Khi thực hiện test case hoàn tiền vé qua ZaloPay, phát hiện kịch bản khách hủy vé sát giờ khởi hành (dưới 2 tiếng) chưa có quy chuẩn hoàn bao nhiêu % và phí giao dịch xử lý ra sao.',
      links: [
        { title: 'Thread thảo luận với Product Owner', url: 'https://vexere.slack.com/archives/C02XYZ123/p178401999999' },
        { title: 'Tài liệu Confluence cần bổ sung', url: 'https://wiki.vexere.net/pages/viewpage.action?pageId=987654' }
      ],
      solution: 'PO đã họp thống nhất với Finance và cập nhật mục 3.4 trong tài liệu Confluence. Đã tạo ticket follow-up để Dev điều chỉnh logic khấu trừ.',
      status: 'open',
      priority: 'medium',
      project: 'GOP',
      assignee: 'QC',
    })
  }
} catch (e) {
  console.error('Lỗi khởi tạo mẫu Issues:', e.message)
}

export function saveGmsCycleSnapshot(snapshot) {
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO gms_cycle_snapshots (
      cycle_key, suite_id, category, pass_count, fail_count, blocked_count, not_executed_count, total_cases,
      pipeline_id, git_sha, latest_run_at, latest_run_tc_count, status_note, cases_json, saved_at
    ) VALUES (
      @cycle_key, @suite_id, @category, @pass_count, @fail_count, @blocked_count, @not_executed_count, @total_cases,
      @pipeline_id, @git_sha, @latest_run_at, @latest_run_tc_count, @status_note, @cases_json, @saved_at
    )
    ON CONFLICT(cycle_key) DO UPDATE SET
      suite_id = @suite_id,
      category = @category,
      pass_count = @pass_count,
      fail_count = @fail_count,
      blocked_count = @blocked_count,
      not_executed_count = @not_executed_count,
      total_cases = @total_cases,
      pipeline_id = @pipeline_id,
      git_sha = @git_sha,
      latest_run_at = @latest_run_at,
      latest_run_tc_count = @latest_run_tc_count,
      status_note = @status_note,
      cases_json = @cases_json,
      saved_at = @saved_at
  `).run({
    cycle_key: snapshot.cycleKey,
    suite_id: snapshot.suiteId || '',
    category: snapshot.category || 'regression',
    pass_count: Number(snapshot.passCount) || 0,
    fail_count: Number(snapshot.failCount) || 0,
    blocked_count: Number(snapshot.blockedCount) || 0,
    not_executed_count: Number(snapshot.notExecutedCount) || 0,
    total_cases: Number(snapshot.totalCases) || 0,
    pipeline_id: snapshot.pipelineId ? Number(snapshot.pipelineId) : null,
    git_sha: snapshot.gitSha || '',
    latest_run_at: snapshot.latestRunAt || null,
    latest_run_tc_count: Number(snapshot.latestRunTcCount) || 0,
    status_note: snapshot.statusNote || '',
    cases_json: typeof snapshot.cases === 'string' ? snapshot.cases : JSON.stringify(snapshot.cases || []),
    saved_at: snapshot.savedAt || now,
  })
}

export function getGmsCycleSnapshots() {
  const rows = db.prepare('SELECT * FROM gms_cycle_snapshots ORDER BY cycle_key ASC').all()
  const map = {}
  for (const r of rows) {
    let cases = []
    try {
      cases = r.cases_json ? JSON.parse(r.cases_json) : []
    } catch {
      cases = []
    }
    map[r.cycle_key] = {
      cycleKey: r.cycle_key,
      suiteId: r.suite_id,
      category: r.category || 'regression',
      passCount: r.pass_count,
      failCount: r.fail_count,
      blockedCount: r.blocked_count || 0,
      notExecutedCount: r.not_executed_count,
      totalCases: r.total_cases,
      pipelineId: r.pipeline_id,
      gitSha: r.git_sha,
      latestRunAt: r.latest_run_at,
      latestRunTcCount: r.latest_run_tc_count,
      statusNote: r.status_note,
      cases,
      savedAt: r.saved_at,
    }
  }
  return map
}

export function saveGmsQueueItem(item) {
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO gms_run_queue (
      run_id, cycle_key, suite_id, suite_name, case_key, tc_count,
      pipeline_id, job_id, git_sha, status, warning_msg, synced, batch_id, continue_on_fail, created_at, updated_at
    ) VALUES (
      @run_id, @cycle_key, @suite_id, @suite_name, @case_key, @tc_count,
      @pipeline_id, @job_id, @git_sha, @status, @warning_msg, @synced, @batch_id, @continue_on_fail, @created_at, @updated_at
    )
    ON CONFLICT(run_id) DO UPDATE SET
      pipeline_id = @pipeline_id,
      job_id = @job_id,
      git_sha = @git_sha,
      status = @status,
      warning_msg = @warning_msg,
      synced = @synced,
      batch_id = COALESCE(NULLIF(@batch_id, ''), batch_id),
      continue_on_fail = @continue_on_fail,
      updated_at = @updated_at
  `).run({
    run_id: item.runId,
    cycle_key: item.cycleKey,
    suite_id: item.suiteId,
    suite_name: item.suiteName || '',
    case_key: item.caseKey || 'ALL',
    tc_count: Number(item.tcCount) || 1,
    pipeline_id: item.pipelineId ? Number(item.pipelineId) : null,
    job_id: item.jobId ? Number(item.jobId) : null,
    git_sha: item.gitSha || '',
    status: item.status || 'queued',
    warning_msg: item.warningMsg || '',
    synced: item.synced ? 1 : 0,
    batch_id: item.batchId || '',
    continue_on_fail: item.continueOnFail ? 1 : 0,
    created_at: item.createdAt || now,
    updated_at: now,
  })
}

export function getGmsQueueItems() {
  const rows = db.prepare('SELECT * FROM gms_run_queue ORDER BY created_at ASC').all()
  return rows.map((r) => ({
    runId: r.run_id,
    cycleKey: r.cycle_key,
    suiteId: r.suite_id,
    suiteName: r.suite_name,
    caseKey: r.case_key,
    tcCount: r.tc_count,
    pipelineId: r.pipeline_id,
    jobId: r.job_id,
    gitSha: r.git_sha,
    status: r.status,
    warningMsg: r.warning_msg,
    synced: Boolean(r.synced),
    batchId: r.batch_id || '',
    continueOnFail: Boolean(r.continue_on_fail),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))
}

export function deleteGmsQueueItem(runId) {
  return db.prepare('DELETE FROM gms_run_queue WHERE run_id = ?').run(runId)
}

export function recordGmsRunHistory(entry) {
  const now = new Date().toISOString()
  const passCount = Number(entry.passCount) || 0
  const failCount = Number(entry.failCount) || 0
  const blockedCount = Number(entry.blockedCount) || 0
  const defaultExecuted = passCount + failCount + blockedCount
  const info = db
    .prepare(
      `
      INSERT INTO gms_run_history (
        id, category, cycle_key, suite_name, module_label, task_key,
        trigger_source, run_id, pipeline_id, git_sha,
        pass_count, fail_count, blocked_count, not_executed_count, total_cases, pass_rate,
        duration_ms, failed_cases_json, note, run_at, recorded_at, dedup_key,
        run_scope, executed_in_run, run_pass_count, run_fail_count, run_blocked_count, case_outcomes_json
      ) VALUES (
        @id, @category, @cycle_key, @suite_name, @module_label, @task_key,
        @trigger_source, @run_id, @pipeline_id, @git_sha,
        @pass_count, @fail_count, @blocked_count, @not_executed_count, @total_cases, @pass_rate,
        @duration_ms, @failed_cases_json, @note, @run_at, @recorded_at, @dedup_key,
        @run_scope, @executed_in_run, @run_pass_count, @run_fail_count, @run_blocked_count, @case_outcomes_json
      )
      ON CONFLICT(dedup_key) DO NOTHING
    `
    )
    .run({
      id: entry.id,
      category: entry.category === 'task' ? 'task' : 'regression',
      cycle_key: entry.cycleKey,
      suite_name: entry.suiteName || '',
      module_label: entry.moduleLabel || '',
      task_key: entry.taskKey || '',
      trigger_source: entry.triggerSource || 'sync_detected',
      run_id: entry.runId || '',
      pipeline_id: entry.pipelineId ? Number(entry.pipelineId) : null,
      git_sha: entry.gitSha || '',
      pass_count: passCount,
      fail_count: failCount,
      blocked_count: blockedCount,
      not_executed_count: Number(entry.notExecutedCount) || 0,
      total_cases: Number(entry.totalCases) || 0,
      pass_rate: Number(entry.passRate) || 0,
      duration_ms: Number(entry.durationMs) || 0,
      failed_cases_json:
        typeof entry.failedCases === 'string'
          ? entry.failedCases
          : JSON.stringify(entry.failedCases || []),
      note: entry.note || '',
      run_at: entry.runAt || now,
      recorded_at: entry.recordedAt || now,
      dedup_key: entry.dedupKey || null,
      run_scope: entry.runScope || 'full',
      executed_in_run:
        entry.executedInRun !== undefined && entry.executedInRun !== null
          ? Number(entry.executedInRun) || 0
          : defaultExecuted,
      run_pass_count:
        entry.runPassCount !== undefined && entry.runPassCount !== null
          ? Number(entry.runPassCount) || 0
          : passCount,
      run_fail_count:
        entry.runFailCount !== undefined && entry.runFailCount !== null
          ? Number(entry.runFailCount) || 0
          : failCount,
      run_blocked_count:
        entry.runBlockedCount !== undefined && entry.runBlockedCount !== null
          ? Number(entry.runBlockedCount) || 0
          : blockedCount,
      case_outcomes_json:
        typeof entry.caseOutcomes === 'string'
          ? entry.caseOutcomes
          : JSON.stringify(entry.caseOutcomes || []),
    })
  return { inserted: info.changes > 0, id: entry.id }
}

export function updateGmsRunHistoryRows(updates = []) {
  if (!Array.isArray(updates) || updates.length === 0) return 0
  const stmt = db.prepare(`
    UPDATE gms_run_history
    SET pass_rate = @pass_rate,
        run_scope = @run_scope,
        executed_in_run = @executed_in_run,
        run_pass_count = @run_pass_count,
        run_fail_count = @run_fail_count,
        run_blocked_count = @run_blocked_count
    WHERE id = @id
  `)
  const tx = db.transaction((items) => {
    let changed = 0
    for (const u of items) {
      const res = stmt.run({
        id: u.id,
        pass_rate: Number(u.passRate) || 0,
        run_scope: u.runScope || 'full',
        executed_in_run: Number(u.executedInRun) || 0,
        run_pass_count: Number(u.runPassCount) || 0,
        run_fail_count: Number(u.runFailCount) || 0,
        run_blocked_count: Number(u.runBlockedCount) || 0,
      })
      changed += res.changes
    }
    return changed
  })
  return tx(updates)
}

export function getGmsRunHistory({
  category = 'regression',
  cycleKey = '',
  days = 30,
  fromMs = null,
  toMs = null,
  includeManual = true,
  limit = 1000,
} = {}) {
  const conditions = ['category = ?']
  const params = [category === 'task' ? 'task' : 'regression']

  if (cycleKey && cycleKey !== 'all') {
    conditions.push('cycle_key = ?')
    params.push(cycleKey)
  }

  if (!includeManual) {
    conditions.push("trigger_source != 'manual_snapshot'")
  }

  const sql = `
    SELECT * FROM gms_run_history
    WHERE ${conditions.join(' AND ')}
  `

  const rows = db
    .prepare(sql)
    .all(...params)
    .map((r) => {
      let failedCases = []
      try {
        failedCases = r.failed_cases_json ? JSON.parse(r.failed_cases_json) : []
      } catch {
        failedCases = []
      }
      let caseOutcomes = []
      try {
        caseOutcomes = r.case_outcomes_json ? JSON.parse(r.case_outcomes_json) : []
      } catch {
        caseOutcomes = []
      }
      const runAt = r.run_at || r.recorded_at
      const runAtMs = Date.parse(runAt || '') || Date.parse(r.recorded_at || '') || 0
      const passCount = Number(r.pass_count) || 0
      const failCount = Number(r.fail_count) || 0
      const blockedCount = Number(r.blocked_count) || 0
      const executedCount = passCount + failCount + blockedCount
      const passRateByExecuted =
        executedCount > 0 ? Math.round((passCount / executedCount) * 1000) / 10 : 0

      return {
        id: r.id,
        category: r.category,
        cycleKey: r.cycle_key,
        suiteName: r.suite_name,
        moduleLabel: r.module_label,
        taskKey: r.task_key,
        triggerSource: r.trigger_source,
        runId: r.run_id,
        pipelineId: r.pipeline_id,
        gitSha: r.git_sha,
        passCount,
        failCount,
        blockedCount,
        notExecutedCount: Number(r.not_executed_count) || 0,
        totalCases: Number(r.total_cases) || 0,
        executedCount,
        passRate: passRateByExecuted,
        durationMs: Number(r.duration_ms) || 0,
        failedCases,
        caseOutcomes,
        runScope: r.run_scope || 'full',
        executedInRun: Number(r.executed_in_run) || 0,
        runPassCount: Number(r.run_pass_count) || 0,
        runFailCount: Number(r.run_fail_count) || 0,
        runBlockedCount: Number(r.run_blocked_count) || 0,
        note: r.note || '',
        runAt,
        runAtMs,
        recordedAt: r.recorded_at,
      }
    })

  let effectiveFromMs = Number.isFinite(fromMs) ? fromMs : null
  const effectiveToMs = Number.isFinite(toMs) ? toMs : null
  const daysNum = Number(days)
  if (effectiveFromMs === null && effectiveToMs === null && daysNum > 0) {
    effectiveFromMs = Date.now() - daysNum * 24 * 60 * 60 * 1000
  }

  const filtered = rows.filter((r) => {
    if (effectiveFromMs !== null && r.runAtMs < effectiveFromMs) return false
    if (effectiveToMs !== null && r.runAtMs > effectiveToMs) return false
    return true
  })

  filtered.sort((a, b) => {
    if (b.runAtMs !== a.runAtMs) return b.runAtMs - a.runAtMs
    return String(b.recordedAt || '').localeCompare(String(a.recordedAt || ''))
  })

  const maxLimit = Math.max(1, Math.min(3000, Number(limit) || 1000))
  return filtered.slice(0, maxLimit)
}

export function deleteGmsRunHistory(id) {
  return db.prepare('DELETE FROM gms_run_history WHERE id = ?').run(id)
}

function mapRegressionTaskRow(r) {
  if (!r) return null
  const parseJson = (val, fallback) => {
    try {
      return val ? JSON.parse(val) : fallback
    } catch {
      return fallback
    }
  }
  return {
    id: r.id,
    issueKey: r.issue_key,
    issueId: r.issue_id || '',
    summary: r.summary,
    sprintId: r.sprint_id || null,
    sprintName: r.sprint_name || '',
    environment: r.environment || 'Production',
    qcWeight: Number(r.qc_weight) || 5,
    startDate: r.start_date || '',
    endDate: r.end_date || '',
    labels: parseJson(r.labels_json, []),
    cycleKeys: parseJson(r.cycle_keys_json, []),
    linkedCycles: parseJson(r.linked_cycles_json, {}),
    priorityNotes: r.priority_notes || '',
    description: r.description || '',
    status: r.status || 'created',
    jiraComments: parseJson(r.jira_comments_json, []),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

export function getGmsRegressionTasks() {
  return db
    .prepare('SELECT * FROM gms_regression_tasks ORDER BY created_at DESC')
    .all()
    .map(mapRegressionTaskRow)
}

export function getGmsRegressionTaskById(id) {
  return mapRegressionTaskRow(
    db.prepare('SELECT * FROM gms_regression_tasks WHERE id = ?').get(id)
  )
}

export function getGmsRegressionTaskByIssueKey(issueKey) {
  return mapRegressionTaskRow(
    db
      .prepare('SELECT * FROM gms_regression_tasks WHERE UPPER(issue_key) = UPPER(?)')
      .get(issueKey)
  )
}

export function saveGmsRegressionTask(task) {
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO gms_regression_tasks (
      id, issue_key, issue_id, summary, sprint_id, sprint_name,
      environment, qc_weight, start_date, end_date, labels_json,
      cycle_keys_json, linked_cycles_json, priority_notes, description,
      status, jira_comments_json, created_at, updated_at
    ) VALUES (
      @id, @issue_key, @issue_id, @summary, @sprint_id, @sprint_name,
      @environment, @qc_weight, @start_date, @end_date, @labels_json,
      @cycle_keys_json, @linked_cycles_json, @priority_notes, @description,
      @status, @jira_comments_json, @created_at, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      issue_key = @issue_key,
      issue_id = @issue_id,
      summary = @summary,
      sprint_id = @sprint_id,
      sprint_name = @sprint_name,
      environment = @environment,
      qc_weight = @qc_weight,
      start_date = @start_date,
      end_date = @end_date,
      labels_json = @labels_json,
      cycle_keys_json = @cycle_keys_json,
      linked_cycles_json = @linked_cycles_json,
      priority_notes = @priority_notes,
      description = @description,
      status = @status,
      jira_comments_json = @jira_comments_json,
      updated_at = @updated_at
  `).run({
    id: task.id,
    issue_key: String(task.issueKey || '').trim().toUpperCase(),
    issue_id: String(task.issueId || ''),
    summary: task.summary || '',
    sprint_id: task.sprintId ? Number(task.sprintId) : null,
    sprint_name: task.sprintName || '',
    environment: task.environment || 'Production',
    qc_weight: Number(task.qcWeight) || 5,
    start_date: task.startDate || '',
    end_date: task.endDate || '',
    labels_json: JSON.stringify(Array.isArray(task.labels) ? task.labels : []),
    cycle_keys_json: JSON.stringify(Array.isArray(task.cycleKeys) ? task.cycleKeys : []),
    linked_cycles_json: JSON.stringify(task.linkedCycles && typeof task.linkedCycles === 'object' ? task.linkedCycles : {}),
    priority_notes: task.priorityNotes || '',
    description: task.description || '',
    status: task.status || 'created',
    jira_comments_json: JSON.stringify(Array.isArray(task.jiraComments) ? task.jiraComments : []),
    created_at: task.createdAt || now,
    updated_at: now,
  })
  return getGmsRegressionTaskById(task.id)
}

export function deleteGmsRegressionTask(id) {
  db.prepare('DELETE FROM gms_regression_batches WHERE task_id = ?').run(id)
  return db.prepare('DELETE FROM gms_regression_tasks WHERE id = ?').run(id)
}

function mapRegressionBatchRow(r) {
  if (!r) return null
  const parseJson = (val, fallback) => {
    try {
      return val ? JSON.parse(val) : fallback
    } catch {
      return fallback
    }
  }
  return {
    id: r.id,
    taskId: r.task_id,
    issueKey: r.issue_key,
    batchType: r.batch_type || 'full',
    cycleKeys: parseJson(r.cycle_keys_json, []),
    queueRunIds: parseJson(r.queue_run_ids_json, []),
    continueOnFail: Boolean(r.continue_on_fail),
    status: r.status || 'running',
    startedAt: r.started_at,
    finishedAt: r.finished_at || null,
    updatedAt: r.updated_at,
  }
}

export function getGmsRegressionBatches(taskId = null) {
  if (taskId) {
    return db
      .prepare('SELECT * FROM gms_regression_batches WHERE task_id = ? ORDER BY started_at DESC')
      .all(taskId)
      .map(mapRegressionBatchRow)
  }
  return db
    .prepare('SELECT * FROM gms_regression_batches ORDER BY started_at DESC LIMIT 100')
    .all()
    .map(mapRegressionBatchRow)
}

export function getGmsRegressionBatchById(batchId) {
  return mapRegressionBatchRow(
    db.prepare('SELECT * FROM gms_regression_batches WHERE id = ?').get(batchId)
  )
}

export function saveGmsRegressionBatch(batch) {
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO gms_regression_batches (
      id, task_id, issue_key, batch_type, cycle_keys_json,
      queue_run_ids_json, continue_on_fail, status, started_at, finished_at, updated_at
    ) VALUES (
      @id, @task_id, @issue_key, @batch_type, @cycle_keys_json,
      @queue_run_ids_json, @continue_on_fail, @status, @started_at, @finished_at, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      queue_run_ids_json = @queue_run_ids_json,
      status = @status,
      finished_at = @finished_at,
      updated_at = @updated_at
  `).run({
    id: batch.id,
    task_id: batch.taskId,
    issue_key: String(batch.issueKey || '').trim().toUpperCase(),
    batch_type: batch.batchType || 'full',
    cycle_keys_json: JSON.stringify(Array.isArray(batch.cycleKeys) ? batch.cycleKeys : []),
    queue_run_ids_json: JSON.stringify(Array.isArray(batch.queueRunIds) ? batch.queueRunIds : []),
    continue_on_fail: batch.continueOnFail === false ? 0 : 1,
    status: batch.status || 'running',
    started_at: batch.startedAt || now,
    finished_at: batch.finishedAt || null,
    updated_at: now,
  })
  return getGmsRegressionBatchById(batch.id)
}

// ==========================================
// Task Acceptance (Nghiệm thu task) tables & helpers
// ==========================================
db.exec(`
CREATE TABLE IF NOT EXISTS acceptance_sessions (
  id TEXT PRIMARY KEY,
  issue_key TEXT NOT NULL,
  project TEXT DEFAULT 'GOP',
  summary TEXT DEFAULT '',
  round_number INTEGER DEFAULT 1,
  environment TEXT DEFAULT 'UAT',
  status TEXT DEFAULT 'checklist_ready',
  jira_snapshot_json TEXT DEFAULT '{}',
  custom_notes TEXT DEFAULT '',
  checklist_json TEXT DEFAULT '[]',
  summary_stats_json TEXT DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_acceptance_sessions_issue ON acceptance_sessions(issue_key, round_number DESC);
CREATE INDEX IF NOT EXISTS idx_acceptance_sessions_updated ON acceptance_sessions(updated_at DESC);

CREATE TABLE IF NOT EXISTS acceptance_bug_drafts (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  issue_key TEXT NOT NULL,
  status TEXT DEFAULT 'draft',
  selected INTEGER DEFAULT 1,
  source_item_ids_json TEXT DEFAULT '[]',
  summary TEXT DEFAULT '',
  description TEXT DEFAULT '',
  priority TEXT DEFAULT 'Medium',
  severity TEXT DEFAULT 'Minor',
  environment TEXT DEFAULT 'UAT',
  assignee_name TEXT DEFAULT '',
  assignee_display TEXT DEFAULT '',
  labels_json TEXT DEFAULT '[]',
  attachments_json TEXT DEFAULT '[]',
  jira_bug_key TEXT DEFAULT '',
  jira_bug_url TEXT DEFAULT '',
  logged_at TEXT,
  error_msg TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_acceptance_bugs_session ON acceptance_bug_drafts(session_id, created_at ASC);

CREATE TABLE IF NOT EXISTS acceptance_comments (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  issue_key TEXT NOT NULL,
  comment_type TEXT DEFAULT 'acceptance_result',
  status TEXT DEFAULT 'draft',
  body TEXT DEFAULT '',
  attachments_json TEXT DEFAULT '[]',
  jira_comment_id TEXT DEFAULT '',
  posted_by TEXT DEFAULT '',
  posted_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_acceptance_comments_session ON acceptance_comments(session_id, created_at DESC);
`)

function safeJsonParse(raw, fallback) {
  try {
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function mapAcceptanceSessionRow(r) {
  if (!r) return null
  return {
    id: r.id,
    issueKey: r.issue_key,
    project: r.project || 'GOP',
    summary: r.summary || '',
    roundNumber: Number(r.round_number) || 1,
    environment: r.environment || 'UAT',
    status: r.status || 'checklist_ready',
    jiraSnapshot: safeJsonParse(r.jira_snapshot_json, {}),
    customNotes: r.custom_notes || '',
    checklist: safeJsonParse(r.checklist_json, []),
    summaryStats: safeJsonParse(r.summary_stats_json, {}),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

function mapAcceptanceBugDraftRow(r) {
  if (!r) return null
  return {
    id: r.id,
    sessionId: r.session_id,
    issueKey: r.issue_key,
    status: r.status || 'draft',
    selected: Boolean(r.selected),
    sourceItemIds: safeJsonParse(r.source_item_ids_json, []),
    summary: r.summary || '',
    description: r.description || '',
    priority: r.priority || 'Medium',
    severity: r.severity || 'Minor',
    environment: r.environment || 'UAT',
    assigneeName: r.assignee_name || '',
    assigneeDisplay: r.assignee_display || '',
    labels: safeJsonParse(r.labels_json, []),
    attachments: safeJsonParse(r.attachments_json, []),
    jiraBugKey: r.jira_bug_key || '',
    jiraBugUrl: r.jira_bug_url || '',
    loggedAt: r.logged_at || null,
    errorMsg: r.error_msg || '',
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

function mapAcceptanceCommentRow(r) {
  if (!r) return null
  return {
    id: r.id,
    sessionId: r.session_id,
    issueKey: r.issue_key,
    commentType: r.comment_type || 'acceptance_result',
    status: r.status || 'draft',
    body: r.body || '',
    attachments: safeJsonParse(r.attachments_json, []),
    jiraCommentId: r.jira_comment_id || '',
    postedBy: r.posted_by || '',
    postedAt: r.posted_at || null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
}

export function getAcceptanceSessions(limit = 50) {
  const rows = db
    .prepare('SELECT * FROM acceptance_sessions ORDER BY updated_at DESC LIMIT ?')
    .all(Number(limit) || 50)
  return rows.map((r) => {
    const s = mapAcceptanceSessionRow(r)
    const bugs = getAcceptanceBugDrafts(s.id)
    const comments = getAcceptanceComments(s.id)
    return {
      ...s,
      bugCounts: {
        total: bugs.length,
        draft: bugs.filter((b) => b.status === 'draft').length,
        logged: bugs.filter((b) => b.status === 'logged').length,
      },
      postedCommentCount: comments.filter((c) => c.status === 'posted').length,
    }
  })
}

export function getAcceptanceSessionById(id) {
  const row = db.prepare('SELECT * FROM acceptance_sessions WHERE id = ?').get(id)
  if (!row) return null
  const session = mapAcceptanceSessionRow(row)
  return {
    ...session,
    bugDrafts: getAcceptanceBugDrafts(session.id),
    comments: getAcceptanceComments(session.id),
  }
}

export function getNextAcceptanceRoundNumber(issueKey) {
  const key = String(issueKey || '').trim().toUpperCase()
  const row = db
    .prepare('SELECT MAX(round_number) as maxRound FROM acceptance_sessions WHERE issue_key = ?')
    .get(key)
  return (Number(row?.maxRound) || 0) + 1
}

export function saveAcceptanceSession(session) {
  const now = new Date().toISOString()
  const checklist = Array.isArray(session.checklist) ? session.checklist : []
  const selectedItems = checklist.filter((i) => i.selected !== false)
  const summaryStats = session.summaryStats || {
    total: selectedItems.length,
    pass: selectedItems.filter((i) => i.status === 'pass').length,
    fail: selectedItems.filter((i) => i.status === 'fail').length,
    blocked: selectedItems.filter((i) => i.status === 'blocked').length,
    pending: selectedItems.filter((i) => !i.status || i.status === 'pending').length,
  }

  db.prepare(`
    INSERT INTO acceptance_sessions (
      id, issue_key, project, summary, round_number, environment, status,
      jira_snapshot_json, custom_notes, checklist_json, summary_stats_json, created_at, updated_at
    ) VALUES (
      @id, @issue_key, @project, @summary, @round_number, @environment, @status,
      @jira_snapshot_json, @custom_notes, @checklist_json, @summary_stats_json, @created_at, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      project = @project,
      summary = @summary,
      round_number = @round_number,
      environment = @environment,
      status = @status,
      jira_snapshot_json = @jira_snapshot_json,
      custom_notes = @custom_notes,
      checklist_json = @checklist_json,
      summary_stats_json = @summary_stats_json,
      updated_at = @updated_at
  `).run({
    id: session.id,
    issue_key: String(session.issueKey || '').trim().toUpperCase(),
    project: session.project || 'GOP',
    summary: session.summary || '',
    round_number: Number(session.roundNumber) || 1,
    environment: session.environment || 'UAT',
    status: session.status || 'checklist_ready',
    jira_snapshot_json: JSON.stringify(session.jiraSnapshot || {}),
    custom_notes: session.customNotes || '',
    checklist_json: JSON.stringify(checklist),
    summary_stats_json: JSON.stringify(summaryStats),
    created_at: session.createdAt || now,
    updated_at: now,
  })
  return getAcceptanceSessionById(session.id)
}

export function deleteAcceptanceSession(id) {
  db.prepare('DELETE FROM acceptance_bug_drafts WHERE session_id = ?').run(id)
  db.prepare('DELETE FROM acceptance_comments WHERE session_id = ?').run(id)
  return db.prepare('DELETE FROM acceptance_sessions WHERE id = ?').run(id)
}

export function getAcceptanceBugDrafts(sessionId) {
  return db
    .prepare('SELECT * FROM acceptance_bug_drafts WHERE session_id = ? ORDER BY created_at ASC')
    .all(sessionId)
    .map(mapAcceptanceBugDraftRow)
}

export function getAcceptanceBugDraftById(id) {
  return mapAcceptanceBugDraftRow(
    db.prepare('SELECT * FROM acceptance_bug_drafts WHERE id = ?').get(id)
  )
}

export function saveAcceptanceBugDraft(bug) {
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO acceptance_bug_drafts (
      id, session_id, issue_key, status, selected, source_item_ids_json,
      summary, description, priority, severity, environment,
      assignee_name, assignee_display, labels_json, attachments_json,
      jira_bug_key, jira_bug_url, logged_at, error_msg, created_at, updated_at
    ) VALUES (
      @id, @session_id, @issue_key, @status, @selected, @source_item_ids_json,
      @summary, @description, @priority, @severity, @environment,
      @assignee_name, @assignee_display, @labels_json, @attachments_json,
      @jira_bug_key, @jira_bug_url, @logged_at, @error_msg, @created_at, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      status = @status,
      selected = @selected,
      source_item_ids_json = @source_item_ids_json,
      summary = @summary,
      description = @description,
      priority = @priority,
      severity = @severity,
      environment = @environment,
      assignee_name = @assignee_name,
      assignee_display = @assignee_display,
      labels_json = @labels_json,
      attachments_json = @attachments_json,
      jira_bug_key = @jira_bug_key,
      jira_bug_url = @jira_bug_url,
      logged_at = @logged_at,
      error_msg = @error_msg,
      updated_at = @updated_at
  `).run({
    id: bug.id,
    session_id: bug.sessionId,
    issue_key: String(bug.issueKey || '').trim().toUpperCase(),
    status: bug.status || 'draft',
    selected: bug.selected === false ? 0 : 1,
    source_item_ids_json: JSON.stringify(Array.isArray(bug.sourceItemIds) ? bug.sourceItemIds : []),
    summary: bug.summary || '',
    description: bug.description || '',
    priority: bug.priority || 'Medium',
    severity: bug.severity || 'Minor',
    environment: bug.environment || 'UAT',
    assignee_name: bug.assigneeName || '',
    assignee_display: bug.assigneeDisplay || '',
    labels_json: JSON.stringify(Array.isArray(bug.labels) ? bug.labels : []),
    attachments_json: JSON.stringify(Array.isArray(bug.attachments) ? bug.attachments : []),
    jira_bug_key: bug.jiraBugKey || '',
    jira_bug_url: bug.jiraBugUrl || '',
    logged_at: bug.loggedAt || null,
    error_msg: bug.errorMsg || '',
    created_at: bug.createdAt || now,
    updated_at: now,
  })
  return getAcceptanceBugDraftById(bug.id)
}

export function deleteAcceptanceBugDraft(id) {
  return db.prepare('DELETE FROM acceptance_bug_drafts WHERE id = ?').run(id)
}

export function getAcceptanceComments(sessionId) {
  return db
    .prepare('SELECT * FROM acceptance_comments WHERE session_id = ? ORDER BY created_at DESC')
    .all(sessionId)
    .map(mapAcceptanceCommentRow)
}

export function getAcceptanceCommentById(id) {
  return mapAcceptanceCommentRow(
    db.prepare('SELECT * FROM acceptance_comments WHERE id = ?').get(id)
  )
}

export function saveAcceptanceComment(comment) {
  const now = new Date().toISOString()
  db.prepare(`
    INSERT INTO acceptance_comments (
      id, session_id, issue_key, comment_type, status, body, attachments_json,
      jira_comment_id, posted_by, posted_at, created_at, updated_at
    ) VALUES (
      @id, @session_id, @issue_key, @comment_type, @status, @body, @attachments_json,
      @jira_comment_id, @posted_by, @posted_at, @created_at, @updated_at
    )
    ON CONFLICT(id) DO UPDATE SET
      status = @status,
      body = @body,
      attachments_json = @attachments_json,
      jira_comment_id = @jira_comment_id,
      posted_by = @posted_by,
      posted_at = @posted_at,
      updated_at = @updated_at
  `).run({
    id: comment.id,
    session_id: comment.sessionId,
    issue_key: String(comment.issueKey || '').trim().toUpperCase(),
    comment_type: comment.commentType || 'acceptance_result',
    status: comment.status || 'draft',
    body: comment.body || '',
    attachments_json: JSON.stringify(Array.isArray(comment.attachments) ? comment.attachments : []),
    jira_comment_id: comment.jiraCommentId || '',
    posted_by: comment.postedBy || '',
    posted_at: comment.postedAt || null,
    created_at: comment.createdAt || now,
    updated_at: now,
  })
  return getAcceptanceCommentById(comment.id)
}

export default db



