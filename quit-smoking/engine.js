(function (global) {
  'use strict'

  var VERSION = 1
  var CHAPTER_COUNT = 8
  var MAX_LOGS = 200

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

  function stringList(value) {
    if (!Array.isArray(value)) return []
    return value.filter(function (item) {
      return typeof item === 'string' && item.trim()
    }).map(function (item) {
      return item.trim()
    }).slice(0, 20)
  }

  function numberInRange(value, min, max, fallback) {
    var n = Number(value)
    if (!Number.isFinite(n)) return fallback
    return Math.min(max, Math.max(min, n))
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
        identity: '我从来不吸烟',
        values: [],
        triggers: [],
        ifThen: [
          { id: 'if-0', when: '', then: '' },
          { id: 'if-1', when: '', then: '' },
          { id: 'if-2', when: '', then: '' }
        ],
        support: ''
      },
      calc: {
        perDay: 20,
        years: 20,
        price: 1
      },
      logs: [],
      rescueCount: 0,
      lastRescueAt: ''
    }
  }

  function normalizePlan(raw) {
    var plan = isObject(raw) ? raw : {}
    var ifThen = Array.isArray(plan.ifThen) ? plan.ifThen : []
    return {
      goal: typeof plan.goal === 'string' ? plan.goal : '',
      identity: typeof plan.identity === 'string' && plan.identity.trim()
        ? plan.identity.trim().slice(0, 80)
        : '我从来不吸烟',
      values: stringList(plan.values),
      triggers: stringList(plan.triggers),
      ifThen: [0, 1, 2].map(function (index) {
        var row = isObject(ifThen[index]) ? ifThen[index] : {}
        return {
          id: 'if-' + index,
          when: typeof row.when === 'string' ? row.when.slice(0, 120) : '',
          then: typeof row.then === 'string' ? row.then.slice(0, 120) : ''
        }
      }),
      support: typeof plan.support === 'string' ? plan.support.slice(0, 120) : ''
    }
  }

  function normalizeLog(raw) {
    if (!isObject(raw)) return null
    var intensity = Number(raw.intensity)
    var createdAt = Number(raw.createdAt)
    if (!raw.trigger || !raw.action || !Number.isFinite(createdAt)) return null
    return {
      id: typeof raw.id === 'string' ? raw.id : String(createdAt),
      createdAt: createdAt,
      trigger: String(raw.trigger).slice(0, 40),
      intensity: Number.isInteger(intensity) && intensity >= 1 && intensity <= 5 ? intensity : 3,
      need: typeof raw.need === 'string' ? raw.need.slice(0, 40) : '',
      action: ['rode', 'viewed', 'other'].indexOf(raw.action) >= 0 ? raw.action : 'other',
      note: typeof raw.note === 'string' ? raw.note.slice(0, 300) : ''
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
    var calc = isObject(raw.calc) ? raw.calc : {}
    state.calc = {
      perDay: numberInRange(calc.perDay, 0, 200, 20),
      years: numberInRange(calc.years, 0, 80, 20),
      price: numberInRange(calc.price, 0, 100, 1)
    }
    state.logs = (Array.isArray(raw.logs) ? raw.logs : [])
      .map(normalizeLog)
      .filter(Boolean)
      .slice(0, MAX_LOGS)
    state.rescueCount = Number.isInteger(raw.rescueCount) && raw.rescueCount >= 0
      ? raw.rescueCount
      : 0
    state.lastRescueAt = typeof raw.lastRescueAt === 'string' ? raw.lastRescueAt : ''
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
      return { ok: false, error: '先完成上一章', nextIndex: firstIncomplete(state) }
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
      trigger: entry && entry.trigger,
      intensity: entry && entry.intensity,
      need: entry && entry.need,
      action: entry && entry.action,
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
    return {
      total: state.logs.length,
      week: week.length,
      rode: state.logs.filter(function (log) { return log.action === 'rode' }).length,
      viewed: state.logs.filter(function (log) { return log.action === 'viewed' }).length
    }
  }

  function addRescue(state, now) {
    state.rescueCount += 1
    state.lastRescueAt = dateStr(now)
    return state
  }

  function planText(state) {
    var goals = {
      stop: '从今天起不吸烟',
      reduce: '先减少，再慢慢停',
      control: '不再被烟控制',
      unsure: '还没想好，先观察'
    }
    var plan = state.plan
    var lines = [
      '我的不吸烟计划',
      '身份句：' + (plan.identity || '我从来不吸烟'),
      '目标：' + (goals[plan.goal] || '还没想好'),
      '我在意的：' + (plan.values.length ? plan.values.join('、') : '还没填写'),
      '高危情境：' + (plan.triggers.length ? plan.triggers.join('、') : '还没填写'),
      '如果……我就……'
    ]
    plan.ifThen.forEach(function (row, index) {
      if (row.when || row.then) {
        lines.push((index + 1) + '. 如果' + (row.when || '……') + '，我就' + (row.then || '……'))
      }
    })
    if (plan.support) lines.push('支持我的人：' + plan.support)
    lines.push('')
    lines.push('我从来不吸烟 · 本地生成')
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
    addRescue: addRescue,
    planText: planText,
    exportState: exportState,
    validateImport: validateImport
  }
})(window)
