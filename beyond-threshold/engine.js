(function (global) {
  'use strict'

  var VERSION = 1
  var CHAPTER_COUNT = 8
  var MAX_LOGS = 300
  var KINDS = ['focus', 'review', 'note']

  function pad(value) {
    return value < 10 ? '0' + value : String(value)
  }

  function dateStr(date) {
    var d = date || new Date()
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
  }

  function isObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value)
  }

  function uniqueInts(list, max) {
    var seen = {}
    var out = []
    ;(Array.isArray(list) ? list : []).forEach(function (item) {
      var n = Number(item)
      if (Number.isInteger(n) && n >= 0 && n < max && !seen[n]) {
        seen[n] = true
        out.push(n)
      }
    })
    return out.sort(function (a, b) { return a - b })
  }

  function stringList(value, limit) {
    if (!Array.isArray(value)) return []
    return value.filter(function (item) {
      return typeof item === 'string' && item.trim()
    }).map(function (item) {
      return item.trim().slice(0, 60)
    }).slice(0, limit || 20)
  }

  function createState(now) {
    return {
      version: VERSION,
      startedAt: dateStr(now),
      currentChapter: 0,
      completed: [],
      answers: {},
      reflections: {},
      checklist: {},
      plan: {
        goal: '',
        intention: '',
        question: '',
        anchorTime: '',
        anchorPlace: '',
        disciplines: [],
        motto: ''
      },
      logs: []
    }
  }

  function normalizePlan(raw) {
    var plan = isObject(raw) ? raw : {}
    var goals = ['focus', 'review', 'both', 'unsure']
    return {
      goal: goals.indexOf(plan.goal) >= 0 ? plan.goal : '',
      intention: typeof plan.intention === 'string' ? plan.intention.slice(0, 120) : '',
      question: typeof plan.question === 'string' ? plan.question.slice(0, 160) : '',
      anchorTime: ['morning', 'noon', 'evening', 'flexible'].indexOf(plan.anchorTime) >= 0 ? plan.anchorTime : '',
      anchorPlace: typeof plan.anchorPlace === 'string' ? plan.anchorPlace.slice(0, 80) : '',
      disciplines: stringList(plan.disciplines, 8),
      motto: typeof plan.motto === 'string' ? plan.motto.slice(0, 120) : ''
    }
  }

  function normalizeLog(raw) {
    if (!isObject(raw)) return null
    var createdAt = Number(raw.createdAt)
    if (!Number.isFinite(createdAt)) return null
    var kind = KINDS.indexOf(raw.kind) >= 0 ? raw.kind : 'note'
    var title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 40) : ''
    if (!title) return null
    var minutes = Number(raw.minutes)
    return {
      id: typeof raw.id === 'string' ? raw.id : String(createdAt),
      createdAt: createdAt,
      kind: kind,
      title: title,
      minutes: Number.isFinite(minutes) ? Math.min(180, Math.max(0, Math.round(minutes))) : 0,
      note: typeof raw.note === 'string' ? raw.note.slice(0, 600) : ''
    }
  }

  function normalizeState(raw) {
    var base = createState()
    if (!isObject(raw)) return base

    var state = createState()
    state.startedAt = typeof raw.startedAt === 'string' && raw.startedAt ? raw.startedAt : base.startedAt
    state.completed = uniqueInts(raw.completed, CHAPTER_COUNT)
    state.currentChapter = Number.isInteger(raw.currentChapter)
      ? Math.min(CHAPTER_COUNT - 1, Math.max(0, raw.currentChapter))
      : 0
    state.answers = isObject(raw.answers) ? Object.assign({}, raw.answers) : {}
    state.reflections = isObject(raw.reflections) ? Object.assign({}, raw.reflections) : {}
    state.checklist = {}
    if (isObject(raw.checklist)) {
      Object.keys(raw.checklist).forEach(function (key) {
        state.checklist[key] = stringList(raw.checklist[key])
      })
    }
    state.plan = normalizePlan(raw.plan)
    state.logs = (Array.isArray(raw.logs) ? raw.logs : [])
      .map(normalizeLog)
      .filter(Boolean)
      .slice(0, MAX_LOGS)
    return state
  }

  function isChapterDone(state, index) {
    return state.completed.indexOf(index) >= 0
  }

  function isChapterUnlocked(state, index) {
    if (index === 0) return true
    return isChapterDone(state, index - 1)
  }

  function firstIncomplete(state) {
    for (var i = 0; i < CHAPTER_COUNT; i += 1) {
      if (!isChapterDone(state, i)) return i
    }
    return CHAPTER_COUNT - 1
  }

  function getProgress(state) {
    var done = state.completed.length
    return {
      done: done,
      total: CHAPTER_COUNT,
      percent: Math.round((done / CHAPTER_COUNT) * 100),
      nextIndex: firstIncomplete(state),
      courseDone: done >= CHAPTER_COUNT
    }
  }

  function setAnswer(state, key, value) {
    state.answers[key] = value
    return state
  }

  function setReflection(state, key, value) {
    state.reflections[key] = String(value || '')
    return state
  }

  function setChecklist(state, key, values) {
    state.checklist[key] = stringList(values)
    return state
  }

  function completeChapter(state, index) {
    if (index < 0 || index >= CHAPTER_COUNT) {
      return { ok: false, error: '章节不存在', nextIndex: firstIncomplete(state) }
    }
    if (!isChapterUnlocked(state, index)) {
      return { ok: false, error: '先完成上一节', nextIndex: firstIncomplete(state) }
    }
    if (!isChapterDone(state, index)) {
      state.completed = uniqueInts(state.completed.concat([index]), CHAPTER_COUNT)
    }
    state.currentChapter = Math.min(CHAPTER_COUNT - 1, index + 1)
    return { ok: true, nextIndex: firstIncomplete(state) }
  }

  function addLog(state, entry) {
    var now = Date.now()
    var log = normalizeLog({
      id: String(now) + '-' + Math.random().toString(36).slice(2, 7),
      createdAt: now,
      kind: entry && entry.kind,
      title: entry && entry.title,
      minutes: entry && entry.minutes,
      note: entry && entry.note
    })
    if (!log) return null
    state.logs.unshift(log)
    state.logs = state.logs.slice(0, MAX_LOGS)
    return log
  }

  function deleteLog(state, id) {
    state.logs = state.logs.filter(function (log) {
      return log.id !== id
    })
    return state
  }

  function logStats(state, now) {
    var current = now || Date.now()
    var weekAgo = current - 7 * 24 * 60 * 60 * 1000
    var week = state.logs.filter(function (log) {
      return log.createdAt >= weekAgo
    })
    var focusMinutes = state.logs.reduce(function (sum, log) {
      return sum + (log.minutes || 0)
    }, 0)

    var days = {}
    state.logs.forEach(function (log) {
      days[dateStr(new Date(log.createdAt))] = true
    })
    var streak = 0
    var cursor = new Date(current)
    if (!days[dateStr(cursor)]) cursor.setDate(cursor.getDate() - 1)
    while (days[dateStr(cursor)]) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    }

    return {
      total: state.logs.length,
      week: week.length,
      focus: state.logs.filter(function (log) { return log.kind === 'focus' }).length,
      focusMinutes: focusMinutes,
      streak: streak
    }
  }

  function planText(state) {
    var goals = {
      focus: '先练专注',
      review: '先练倒序复盘',
      both: '专注和复盘都练',
      unsure: '还没想好，先试试'
    }
    var times = { morning: '早晨', noon: '午间', evening: '睡前', flexible: '不固定' }
    var plan = state.plan
    var lines = [
      '我的门槛练习计划',
      '我想先练：' + (goals[plan.goal] || '还没想好'),
      '我的意图：' + (plan.intention || '还没填写'),
      '我带着的问题：' + (plan.question || '还没填写'),
      '固定时间：' + (times[plan.anchorTime] || '还没选择'),
      '固定地点：' + (plan.anchorPlace || '还没填写'),
      '这一周的三条内修戒律：' + (plan.disciplines.length ? plan.disciplines.join('、') : '还没选择'),
      '提醒自己的一句话：' + (plan.motto || '还没填写'),
      '',
      '门槛练习 · 本地生成'
    ]
    return lines.join('\n')
  }

  function exportState(state) {
    return JSON.stringify(state)
  }

  function validateImport(raw) {
    var data = raw
    if (typeof raw === 'string') {
      try {
        data = JSON.parse(raw)
      } catch (error) {
        return { ok: false, error: '不是有效的备份内容' }
      }
    }
    if (!isObject(data)) return { ok: false, error: '备份内容格式不对' }
    if (data.version !== VERSION) return { ok: false, error: '备份版本不匹配' }
    return { ok: true, state: normalizeState(data) }
  }

  global.Engine = {
    VERSION: VERSION,
    CHAPTER_COUNT: CHAPTER_COUNT,
    createState: createState,
    normalizeState: normalizeState,
    dateStr: dateStr,
    isChapterDone: isChapterDone,
    isChapterUnlocked: isChapterUnlocked,
    firstIncomplete: firstIncomplete,
    getProgress: getProgress,
    setAnswer: setAnswer,
    setReflection: setReflection,
    setChecklist: setChecklist,
    completeChapter: completeChapter,
    addLog: addLog,
    deleteLog: deleteLog,
    logStats: logStats,
    planText: planText,
    exportState: exportState,
    validateImport: validateImport
  }
})(window)
