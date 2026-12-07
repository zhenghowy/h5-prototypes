(function () {
  'use strict'

  var E = window.Engine
  var CHAPTERS = window.CHAPTERS
  var STORAGE_KEY = 'discipline.state.v1'
  var STARTER_SECONDS = 300

  var app = document.getElementById('app')
  var modalRoot = document.getElementById('modal-root')
  var toastEl = document.getElementById('toast')
  var bottomNav = document.getElementById('bottom-nav')

  var state = load()
  var route = { name: 'home' }
  var lastRoute = ''
  var lesson = { chapter: 0, step: 0 }
  var tool = null
  var timer = null
  var modalTimer = null
  var modalConfirm = null
  var modalStarterSaved = false
  var pendingLesson = null
  var logDraft = { trigger: '', intensity: 3, need: '', action: '', note: '' }
  var toastTimer = null

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return E.createState()
      var result = E.validateImport(raw)
      return result.ok ? result.state : E.createState()
    } catch (error) {
      return E.createState()
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      return true
    } catch (error) {
      toast('存储空间不足，暂时无法保存')
      return false
    }
  }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    })
  }

  function toast(message) {
    toastEl.textContent = message
    toastEl.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show')
    }, 2200)
  }

  function currentRoute() {
    var name = (location.hash || '').replace(/^#\/?/, '').split('/')[0]
    return ['home', 'lesson', 'tool', 'log', 'plan', 'about'].indexOf(name) >= 0 ? name : 'home'
  }

  function go(name) {
    if (name === 'tool') tool = freshTool()
    if (currentRoute() === name) {
      render()
      window.scrollTo(0, 0)
    } else {
      location.hash = '#/' + name
    }
  }

  function onRouteChange() {
    stopTimer()
    var name = currentRoute()
    if (name === 'tool' && lastRoute !== 'tool') tool = freshTool()
    if (name === 'lesson' && lastRoute !== 'lesson') {
      if (pendingLesson) {
        lesson = pendingLesson
        pendingLesson = null
      } else {
        lesson.chapter = E.firstIncomplete(state)
        lesson.step = 0
      }
    }
    lastRoute = name
    route = { name: name }
    render()
    window.scrollTo(0, 0)
  }

  function render() {
    if (route.name === 'lesson') renderLesson()
    else if (route.name === 'tool') renderTool()
    else if (route.name === 'log') renderLog()
    else if (route.name === 'plan') renderPlan()
    else if (route.name === 'about') renderAbout()
    else renderHome()
    updateNav(route.name)
  }

  function updateNav(name) {
    var active = name === 'lesson' ? 'home' : name
    Array.prototype.forEach.call(bottomNav.querySelectorAll('[data-nav]'), function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === active)
    })
  }

  /* ---------- 首页 ---------- */

  function renderHome() {
    var progress = E.getProgress(state)
    var continueLabel = progress.courseDone
      ? '再看一遍最后一节'
      : (progress.done === 0 ? '开始第 1 节' : '继续第 ' + (progress.nextIndex + 1) + ' 节')
    var chapterHtml = CHAPTERS.map(function (chapter, index) {
      var done = E.isChapterDone(state, index)
      var unlocked = E.isChapterUnlocked(state, index)
      var status = done ? '已完成' : (unlocked ? '可学习' : '完成上一节后解锁')
      return '' +
        '<button class="chapter ' + (done ? 'done ' : '') + (unlocked ? '' : 'locked') + '"' +
        ' data-act="open-chapter" data-index="' + index + '"' + (unlocked ? '' : ' disabled') + '>' +
        '<span class="chapter-index">' + (done ? '✓' : String(index + 1).padStart(2, '0')) + '</span>' +
        '<span class="chapter-main">' +
        '<span class="chapter-kicker">' + esc(chapter.kicker) + ' · ' + chapter.minutes + ' 分钟</span>' +
        '<span class="chapter-title">' + esc(chapter.title) + '</span>' +
        '<span class="chapter-status">' + status + '</span>' +
        '</span>' +
        '<span class="chapter-arrow">' + (unlocked ? '→' : '·') + '</span>' +
        '</button>'
    }).join('')

    var minimum = state.plan.minimum
      ? '<p class="soft-quote">' + esc(state.plan.minimum) + '</p>'
      : '<p class="muted small">还没有写最小动作。先定一个累的时候也做得到的版本。</p>'

    app.innerHTML = '' +
      '<section class="hero">' +
      '<p class="kicker">8 节 · 约 40 分钟 · 纯本地</p>' +
      '<h1><span>开始</span><span>一点点</span></h1>' +
      '<p class="lead">自律不是把自己管死。先用 8 节练习，把目标拆成能开始的小动作，再把它们放回你的生活。</p>' +
      '</section>' +

      '<section class="card progress-card">' +
      '<div class="progress-top"><span>课程进度</span><strong>' + progress.done + ' / ' + progress.total + '</strong></div>' +
      '<div class="bar"><span style="width:' + progress.percent + '%"></span></div>' +
      '<button class="btn btn-primary" data-act="continue">' + continueLabel + '</button>' +
      '</section>' +

      '<button class="dark-card" data-act="open-tool">' +
      '<span class="dark-eyebrow">现在卡住了？</span>' +
      '<span class="dark-title">不用等状态好了，先做 5 分钟</span>' +
      '<span class="dark-meta">选卡点 → 拿一个最小动作 → 计时 → 记录</span>' +
      '<span class="dark-cta">打开工具 →</span>' +
      '</button>' +

      '<section class="card today-card">' +
      '<div class="today-head"><span>今天的一小步</span><button class="link-btn" data-act="edit-minimum">修改</button></div>' +
      minimum +
      '<p class="muted small">做到最小动作就算完成。状态好时再加量。</p>' +
      '</section>' +

      '<section class="section">' +
      '<div class="section-head"><h2>课程</h2><span>按顺序解锁</span></div>' +
      '<div class="chapter-list">' + chapterHtml + '</div>' +
      '</section>' +

      '<section class="note-card">' +
      '<p>这是一个自助式心理教育工具，不提供诊断或治疗。数据只保存在这台设备的浏览器里。</p>' +
      '<button class="link-btn" data-act="about">了解理念与边界 →</button>' +
      '</section>'
  }

  /* ---------- 课程 ---------- */

  function openChapter(index) {
    if (!E.isChapterUnlocked(state, index)) {
      toast('先完成上一节')
      return
    }
    lesson.chapter = index
    lesson.step = 0
    pendingLesson = currentRoute() === 'lesson' ? null : { chapter: index, step: 0 }
    go('lesson')
  }

  function renderLesson() {
    var chapter = CHAPTERS[lesson.chapter]
    if (!chapter) {
      app.innerHTML = '<section class="card empty"><p>没有找到这一节。</p><button class="btn btn-primary" data-act="home">回首页</button></section>'
      return
    }
    if (!E.isChapterUnlocked(state, lesson.chapter)) {
      app.innerHTML = '<section class="card empty"><h2>这一节还没有解锁</h2><p>按顺序完成上一节，再回来。</p><button class="btn btn-primary" data-act="home">回首页</button></section>'
      return
    }

    var step = chapter.steps[lesson.step] || chapter.steps[0]
    var isLast = lesson.step === chapter.steps.length - 1
    var dots = chapter.steps.map(function (item, index) {
      return '<span class="dot ' + (index === lesson.step ? 'on' : (index < lesson.step ? 'past' : '')) + '"></span>'
    }).join('')

    app.innerHTML = '' +
      '<section class="lesson">' +
      '<div class="lesson-top">' +
      '<button class="link-btn" data-act="home">← 返回</button>' +
      '<span class="lesson-count">' + (lesson.step + 1) + ' / ' + chapter.steps.length + '</span>' +
      '</div>' +
      '<div class="dots">' + dots + '</div>' +
      '<p class="kicker">' + esc(chapter.kicker) + '</p>' +
      '<h1 class="lesson-h1">' + esc(chapter.title) + '</h1>' +
      '<div class="card lesson-card">' + renderStep(step) + '</div>' +
      '<div class="lesson-footer">' +
      '<button class="btn btn-ghost" data-act="lesson-prev"' + (lesson.step === 0 ? ' disabled' : '') + '>上一步</button>' +
      '<button class="btn btn-primary" data-act="lesson-next">' + (isLast ? '完成本节' : '下一步') + '</button>' +
      '</div>' +
      '</section>'
  }

  function renderStep(step) {
    if (step.type === 'cover') {
      return '' +
        '<div class="cover">' +
        '<h2>' + esc(step.title) + '</h2>' +
        step.body.map(function (p) { return '<p>' + esc(p) + '</p>' }).join('') +
        (step.note ? '<p class="note">' + esc(step.note) + '</p>' : '') +
        '</div>'
    }

    if (step.type === 'read') {
      return '' +
        '<div class="read">' +
        '<h2>' + esc(step.title) + '</h2>' +
        step.body.map(function (p) { return '<p>' + esc(p) + '</p>' }).join('') +
        (step.bullets && step.bullets.length
          ? '<ul class="bullets">' + step.bullets.map(function (item) { return '<li>' + esc(item) + '</li>' }).join('') + '</ul>'
          : '') +
        (step.note ? '<p class="note">' + esc(step.note) + '</p>' : '') +
        '</div>'
    }

    if (step.type === 'choice') {
      var selected = state.answers[step.key]
      var options = step.options.map(function (option) {
        var active = selected === option.value
        return '' +
          '<button class="option ' + (active ? 'selected ' + option.tone : '') + '"' +
          ' data-act="select-option" data-key="' + esc(step.key) + '" data-value="' + esc(option.value) + '">' +
          '<span class="option-text">' + esc(option.text) + '</span>' +
          (active ? '<span class="feedback ' + option.tone + '">' + esc(option.feedback) + '</span>' : '') +
          '</button>'
      }).join('')
      return '' +
        '<div class="choice">' +
        '<h2>' + esc(step.question) + '</h2>' +
        (step.hint ? '<p class="muted small">' + esc(step.hint) + '</p>' : '') +
        '<div class="options">' + options + '</div>' +
        '</div>'
    }

    if (step.type === 'reflect') {
      return '' +
        '<div class="reflect">' +
        '<h2>' + esc(step.prompt) + '</h2>' +
        '<textarea class="textarea" rows="5" maxlength="500" placeholder="' + esc(step.placeholder || '') + '"' +
        ' data-field="reflection" data-key="' + esc(step.key) + '">' + esc(state.reflections[step.key] || '') + '</textarea>' +
        '<p class="muted small">不用写给任何人看，写给自己就好。</p>' +
        '</div>'
    }

    if (step.type === 'checklist') {
      var chosen = state.checklist[step.key] || []
      var chips = step.options.map(function (option) {
        var active = chosen.indexOf(option) >= 0
        return '<button class="chip ' + (active ? 'active' : '') + '" data-act="toggle-check"' +
          ' data-key="' + esc(step.key) + '" data-value="' + esc(option) + '">' + esc(option) + '</button>'
      }).join('')
      return '' +
        '<div class="checklist">' +
        '<h2>' + esc(step.prompt) + '</h2>' +
        (step.hint ? '<p class="muted small">' + esc(step.hint) + '</p>' : '') +
        '<div class="chips">' + chips + '</div>' +
        '</div>'
    }

    if (step.type === 'practice') {
      return '' +
        '<div class="practice">' +
        '<h2>' + esc(step.title) + '</h2>' +
        step.body.map(function (p) { return '<p>' + esc(p) + '</p>' }).join('') +
        '<button class="btn btn-warm" data-act="practice-start">' + esc(step.buttonText || '开始练习') + '</button>' +
        (step.note ? '<p class="muted small">' + esc(step.note) + '</p>' : '') +
        '</div>'
    }

    if (step.type === 'summary') {
      return '' +
        '<div class="summary">' +
        '<span class="summary-mark">本节小结</span>' +
        '<h2>' + esc(step.title) + '</h2>' +
        '<ul class="bullets">' + step.bullets.map(function (item) { return '<li>' + esc(item) + '</li>' }).join('') + '</ul>' +
        '</div>'
    }

    return '<p>未知内容类型。</p>'
  }

  function nextLessonStep() {
    var chapter = CHAPTERS[lesson.chapter]
    if (lesson.step < chapter.steps.length - 1) {
      lesson.step += 1
      render()
      window.scrollTo(0, 0)
      return
    }

    var result = E.completeChapter(state, lesson.chapter)
    save()
    if (!result.ok) {
      toast(result.error || '暂时无法完成')
      return
    }
    var isLast = lesson.chapter === CHAPTERS.length - 1
    var body = isLast
      ? '<p>8 节练习到这里就结束了。课程会一直在本地，随时可以回来重看。</p><p>下一步：写一份计划，或者把「卡住时」工具放到容易找到的地方。</p>'
      : '<p>你已经完成「' + esc(chapter.title) + '」。下一节是「' + esc(CHAPTERS[lesson.chapter + 1].title) + '」。</p><p>不用一次做完，按自己的节奏来。</p>'
    var actions = isLast
      ? [{ label: '回首页', act: 'lesson-home', ghost: true }, { label: '去写计划', act: 'lesson-plan', primary: true }]
      : [{ label: '回首页', act: 'lesson-home', ghost: true }, { label: '下一节', act: 'next-lesson', primary: true }]
    openModal({ title: '这一节完成了', body: body, actions: actions })
  }

  /* ---------- 卡住时 ---------- */

  var STUCK_TYPES = [
    { value: 'start', label: '不想开始' },
    { value: 'big', label: '太大，不知道从哪做' },
    { value: 'phone', label: '一直被手机带走' },
    { value: 'tired', label: '累了' },
    { value: 'perfect', label: '怕做不好' }
  ]

  var STUCK_ACTIONS = {
    start: {
      title: '只做 2 分钟',
      body: '设 5 分钟计时，允许时间到就停。开始比做完重要，先让身体动起来。'
    },
    big: {
      title: '只写下第一步',
      body: '把任务拆到一个 1 分钟内能完成的动作，比如打开文档、写标题、找出资料。只做那一步。'
    },
    phone: {
      title: '先把手机挪开',
      body: '把手机放到另一个房间，或者交给身边的人。回来之后，只做 5 分钟。'
    },
    tired: {
      title: '先恢复，再开始',
      body: '休息 10 分钟或直接去睡。疲惫时硬撑不是自律，恢复也是计划的一部分。'
    },
    perfect: {
      title: '先做一个最丑版本',
      body: '允许它很烂。先让东西存在，再修改。完成一个粗糙版本，比空想一个完美版本有用。'
    }
  }

  function freshTool() {
    return { stage: 'intro', type: '', remaining: 0, saved: false }
  }

  function renderTool() {
    if (!tool) tool = freshTool()
    var body = ''

    if (tool.stage === 'intro') {
      body = '' +
        '<p class="kicker">卡住时 · 大约 5 分钟</p>' +
        '<h1 class="tool-title">不用等状态好了</h1>' +
        '<p class="lead">先选你卡在哪，再拿一个足够小的动作。做完 5 分钟就可以停。</p>' +
        '<div class="steps-list">' +
        '<div class="step-item"><span>1</span><p>选一个卡点</p></div>' +
        '<div class="step-item"><span>2</span><p>拿一个最小动作</p></div>' +
        '<div class="step-item"><span>3</span><p>做 5 分钟，时间到就停</p></div>' +
        '<div class="step-item"><span>4</span><p>记录一下，不评分</p></div>' +
        '</div>' +
        '<button class="btn btn-primary" data-act="tool-start">开始</button>' +
        '<p class="muted small center">如果长期拖延伴随持续情绪低落或自伤想法，建议寻求专业帮助。</p>'
    } else if (tool.stage === 'type') {
      body = '' +
        '<p class="kicker">第 1 步 · 卡点</p>' +
        '<h1 class="tool-title">你现在卡在哪？</h1>' +
        '<div class="chips">' + STUCK_TYPES.map(function (item) {
          return '<button class="chip" data-act="tool-type" data-value="' + item.value + '">' + item.label + '</button>'
        }).join('') + '</div>'
    } else if (tool.stage === 'action') {
      var action = STUCK_ACTIONS[tool.type]
      body = '' +
        '<p class="kicker">第 2 步 · 最小动作</p>' +
        '<h1 class="tool-title">' + esc(action.title) + '</h1>' +
        '<p class="lead">' + esc(action.body) + '</p>' +
        '<button class="btn btn-primary" data-act="tool-timer">开始 5 分钟</button>' +
        '<button class="btn btn-ghost" data-act="tool-back">换一个卡点</button>'
    } else if (tool.stage === 'timer') {
      body = '' +
        '<p class="kicker">第 3 步 · 计时</p>' +
        '<h1 class="tool-title">只做这 5 分钟</h1>' +
        '<div class="countdown" id="tool-count">' + formatTime(tool.remaining) + '</div>' +
        '<p class="lead center">时间到就停，不需要做完。开始本身就算数。</p>' +
        '<button class="btn btn-ghost" data-act="tool-end">提前结束</button>'
    } else {
      body = '' +
        '<div class="done-mark">✓</div>' +
        '<h1 class="tool-title center">你已经开始了一点点</h1>' +
        '<p class="lead center">不管你做了多少，刚才那 5 分钟是真的。状态好时再加量。</p>' +
        '<div class="done-actions">' +
        '<button class="btn btn-primary" data-act="tool-done-home">回首页</button>' +
        '<button class="btn btn-ghost" data-act="tool-done-log">记录一下</button>' +
        '</div>' +
        '<p class="muted small center">下次卡住时，再来一次就好。</p>'
    }

    app.innerHTML = '<section class="tool-page">' + body + '</section>'
  }

  function formatTime(seconds) {
    var value = Math.max(0, seconds)
    var minutes = Math.floor(value / 60)
    var rest = value % 60
    return (minutes < 10 ? '0' + minutes : String(minutes)) + ':' + (rest < 10 ? '0' + rest : String(rest))
  }

  function startCountdown(elementId, seconds, onDone) {
    stopTimer()
    tool.remaining = seconds
    updateCountdown(elementId, tool.remaining)
    timer = setInterval(function () {
      tool.remaining -= 1
      if (tool.remaining <= 0) {
        stopTimer()
        tool.remaining = 0
        onDone()
        return
      }
      updateCountdown(elementId, tool.remaining)
    }, 1000)
  }

  function updateCountdown(elementId, seconds) {
    var el = document.getElementById(elementId)
    if (el) el.textContent = formatTime(seconds)
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  function finishTool() {
    stopTimer()
    if (!tool.saved) {
      E.addStarter(state)
      save()
      tool.saved = true
    }
    tool.stage = 'done'
    render()
    window.scrollTo(0, 0)
  }

  /* ---------- 记录 ---------- */

  var SITUATIONS = ['早上', '工作 / 学习', '下班后', '睡前', '周末', '其他']
  var STATES = ['累', '烦 / 焦虑', '无聊', '分心', '怕做不好', '状态还好']
  var RESULTS = [
    { value: 'did', label: '做到了' },
    { value: 'partial', label: '做了一点' },
    { value: 'skipped', label: '没做成' }
  ]
  var RESULT_LABELS = { did: '做到了', partial: '做了一点', skipped: '没做成' }

  function renderLog() {
    var stats = E.logStats(state)
    var logs = state.logs.map(function (log) {
      return '' +
        '<article class="log-item">' +
        '<div class="log-top">' +
        '<strong>' + esc(log.trigger) + '</strong>' +
        '<span class="log-time">' + timeText(log.createdAt) + '</span>' +
        '</div>' +
        '<p class="log-meta">' + esc(RESULT_LABELS[log.action] || '没做成') + ' · 阻力 ' + log.intensity +
        (log.need ? ' · ' + esc(log.need) : '') + '</p>' +
        (log.note ? '<p class="log-note">' + esc(log.note) + '</p>' : '') +
        '<button class="link-btn danger" data-act="log-delete" data-id="' + esc(log.id) + '">删除</button>' +
        '</article>'
    }).join('')

    app.innerHTML = '' +
      '<section class="page-head">' +
      '<p class="kicker">记录</p>' +
      '<h1>收集信息，不给自己打分</h1>' +
      '<p class="lead">记录不是打卡，也不是考试。它只是让你看见：什么时候容易做到，什么时候会卡住。</p>' +
      '</section>' +

      '<section class="stats">' +
      '<div class="stat"><strong>' + stats.total + '</strong><span>全部记录</span></div>' +
      '<div class="stat"><strong>' + stats.week + '</strong><span>近 7 天</span></div>' +
      '<div class="stat"><strong>' + stats.did + '</strong><span>做到了</span></div>' +
      '</section>' +

      '<section class="card">' +
      '<h2>记一条</h2>' +
      '<p class="field-label">当时的情境</p>' +
      '<div class="chips">' + SITUATIONS.map(function (item) {
        return '<button class="chip ' + (logDraft.trigger === item ? 'active' : '') + '" data-act="log-trigger" data-value="' + esc(item) + '">' + esc(item) + '</button>'
      }).join('') + '</div>' +
      '<p class="field-label">当时的状态</p>' +
      '<div class="chips">' + STATES.map(function (item) {
        return '<button class="chip ' + (logDraft.need === item ? 'active' : '') + '" data-act="log-need" data-value="' + esc(item) + '">' + esc(item) + '</button>'
      }).join('') + '</div>' +
      '<p class="field-label">阻力 <strong id="log-intensity-value">' + logDraft.intensity + '</strong> / 5</p>' +
      '<input class="range" type="range" min="1" max="5" step="1" value="' + logDraft.intensity + '" data-field="log-intensity">' +
      '<p class="field-label">结果</p>' +
      '<div class="chips">' + RESULTS.map(function (item) {
        return '<button class="chip ' + (logDraft.action === item.value ? 'active' : '') + '" data-act="log-action" data-value="' + item.value + '">' + item.label + '</button>'
      }).join('') + '</div>' +
      '<textarea class="textarea" rows="3" maxlength="300" placeholder="想补充什么就写什么，也可以留空。" data-field="log-note">' + esc(logDraft.note) + '</textarea>' +
      '<button class="btn btn-primary" data-act="log-save">保存记录</button>' +
      '</section>' +

      '<section class="section">' +
      '<div class="section-head"><h2>最近</h2><span>' + state.logs.length + ' 条</span></div>' +
      (logs ? '<div class="log-list">' + logs + '</div>' : '<div class="empty-soft">还没有记录。下一次开始或卡住时，记一条。</div>') +
      '</section>' +

      '<section class="note-card">' +
      '<p>「没做成」也值得记录。它告诉你哪个条件需要调整，而不是证明你不行。</p>' +
      '<button class="link-btn" data-act="open-tool">现在卡住了，打开工具 →</button>' +
      '</section>'
  }

  function timeText(timestamp) {
    var d = new Date(timestamp)
    var pad = function (n) { return n < 10 ? '0' + n : String(n) }
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  }

  function saveLog() {
    if (!logDraft.trigger) {
      toast('先选一个情境')
      return
    }
    if (!logDraft.action) {
      toast('选一下结果')
      return
    }
    var log = E.addLog(state, logDraft)
    if (!log) {
      toast('记录失败，请重试')
      return
    }
    save()
    logDraft = { trigger: '', intensity: 3, need: '', action: '', note: '' }
    render()
    toast('已记录')
  }

  /* ---------- 计划 ---------- */

  var REVIEWS = [
    { value: 'daily', label: '每天看一眼' },
    { value: 'weekly', label: '每周复盘' },
    { value: 'none', label: '先不定' }
  ]

  function renderPlan() {
    var plan = state.plan
    var ifThen = plan.ifThen.map(function (row, index) {
      return '' +
        '<div class="ifthen-row">' +
        '<span class="ifthen-label">如果</span>' +
        '<input class="input" value="' + esc(row.when) + '" placeholder="晚上 10 点还不想睡"' +
        ' data-field="plan-when" data-index="' + index + '">' +
        '<span class="ifthen-label">我就</span>' +
        '<input class="input" value="' + esc(row.then) + '" placeholder="把手机放到客厅，然后去洗漱"' +
        ' data-field="plan-then" data-index="' + index + '">' +
        '</div>'
    }).join('')

    app.innerHTML = '' +
      '<section class="page-head">' +
      '<p class="kicker">我的计划</p>' +
      '<h1>把行动写具体</h1>' +
      '<p class="lead">不需要写得漂亮。越具体，越容易在卡住时想起来。</p>' +
      '</section>' +

      '<section class="card">' +
      '<h2>我想稳定做</h2>' +
      '<input class="input" value="' + esc(plan.target) + '" placeholder="例如：每周运动 3 次，每次 20 分钟"' +
      ' data-field="plan-target">' +
      '<h2 class="mt">为什么是它</h2>' +
      '<textarea class="textarea" rows="3" maxlength="500" placeholder="例如：久坐之后腰背疼，也想要一点自己的时间。"' +
      ' data-field="plan-why">' + esc(plan.why) + '</textarea>' +
      '<h2 class="mt">最小动作</h2>' +
      '<input class="input" value="' + esc(plan.minimum) + '" placeholder="累的时候也做得到的版本"' +
      ' data-field="plan-minimum">' +
      '<p class="muted small">例如：穿上鞋出门走 2 分钟；读 1 页；写 1 行。</p>' +
      '</section>' +

      '<section class="card">' +
      '<h2>如果……我就……</h2>' +
      '<p class="muted small">写 1 到 3 条就够。线索要具体，动作要小。</p>' +
      ifThen +
      '<h2 class="mt">怎么复盘</h2>' +
      '<div class="chips">' + REVIEWS.map(function (item) {
        return '<button class="chip ' + (plan.review === item.value ? 'active' : '') + '" data-act="plan-review" data-value="' + item.value + '">' + item.label + '</button>'
      }).join('') + '</div>' +
      '<h2 class="mt">支持我的人</h2>' +
      '<input class="input" value="' + esc(plan.support) + '" placeholder="名字或称呼" data-field="plan-support">' +
      '<button class="btn btn-primary" data-act="plan-save">保存计划</button>' +
      '</section>' +

      '<section class="card dark-preview">' +
      '<div class="preview-head"><span>计划卡</span><button class="link-btn light" data-act="plan-copy">复制</button></div>' +
      '<pre id="plan-preview">' + esc(E.planText(state)) + '</pre>' +
      '</section>' +

      '<section class="card">' +
      '<h2>数据与隐私</h2>' +
      '<p class="muted small">所有内容只保存在这台设备的浏览器里。导出文件包含你的个人记录，请自行保管。</p>' +
      '<div class="data-actions">' +
      '<button class="btn btn-ghost" data-act="export">导出备份</button>' +
      '<button class="btn btn-ghost" data-act="import">导入备份</button>' +
      '</div>' +
      '<input id="import-file" type="file" accept="application/json,.json" hidden>' +
      '<button class="link-btn danger block" data-act="clear">清空所有数据</button>' +
      '</section>' +

      '<p class="muted small center">已完成 ' + state.completed.length + ' / 8 节 · 启动 ' + state.starterCount + ' 次</p>'
  }

  function updatePlanPreview() {
    var el = document.getElementById('plan-preview')
    if (el) el.textContent = E.planText(state)
  }

  function toggleIn(list, value) {
    var index = list.indexOf(value)
    if (index >= 0) list.splice(index, 1)
    else list.push(value)
  }

  function copyText(text, successMessage) {
    function fallback() {
      var area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      var ok = false
      try { ok = document.execCommand('copy') } catch (error) { ok = false }
      document.body.removeChild(area)
      toast(ok ? successMessage : '复制失败，请手动选择文本')
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        toast(successMessage)
      }, fallback)
    } else {
      fallback()
    }
  }

  function exportBackup() {
    var blob = new Blob([E.exportState(state)], { type: 'application/json' })
    var url = URL.createObjectURL(blob)
    var link = document.createElement('a')
    link.href = url
    link.download = 'discipline-backup-' + E.dateStr() + '.json'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    setTimeout(function () { URL.revokeObjectURL(url) }, 1000)
    toast('备份已下载')
  }

  function handleImport(file) {
    if (!file) return
    var reader = new FileReader()
    reader.onload = function () {
      var result = E.validateImport(String(reader.result))
      if (!result.ok) {
        toast(result.error || '备份无效')
        return
      }
      confirmModal({
        title: '导入备份？',
        body: '<p>这会覆盖当前设备上的练习、计划和记录。</p>',
        confirmText: '覆盖导入',
        danger: true,
        onConfirm: function () {
          state = result.state
          save()
          go('home')
          toast('已导入')
        }
      })
    }
    reader.readAsText(file)
  }

  /* ---------- 关于 ---------- */

  function renderAbout() {
    var principles = [
      { title: '自律不是自虐', body: '意志力不是一块无限电池。睡眠、情绪、任务难度和环境都会影响行动。把一次失败全归因于“意志薄弱”，既不准，也没用。' },
      { title: '先让行为发生', body: '目标太大时，先缩小启动动作。读一页、写一行、走两分钟，都算开始。稳定出现之后，再逐步加量。' },
      { title: '计划写成触发条件', body: '“如果……我就……”把决定提前做完：指定具体线索，绑定具体动作。比起模糊的愿望，它更容易执行。' },
      { title: '习惯靠线索，不只靠决心', body: '习惯由情境触发。看见线索、行为和即时奖励，才有机会在回路前端加一条岔路。' },
      { title: '断掉不是失败', body: '一次中断不等于计划作废。先做一个最小动作，记录原因，只调整一个条件。羞耻会让你躲起来，记录会让你回来。' },
      { title: '目标是自己的', body: '如果自律只剩下“应该”，遇到困难时很容易散架。找到这件事和你在意的东西的连接，动力会更稳。' }
    ]
    var notList = [
      '不承诺“21 天养成习惯”，也不承诺彻底改变。',
      '不把自律等同于硬撑、少睡觉或无限加码。',
      '不羞辱任何人的体型、收入、学历或生活状态。',
      '不替代精神科或心理治疗，也不提供危机干预。',
      '不收集、不上传你的任何数据。'
    ]
    var helpList = [
      '长期拖延已经明显影响工作、学业或生活。',
      '同时有持续的情绪低落、焦虑、失眠或自伤想法。',
      '靠酒精、药物或其他高风险方式应对压力。',
      '自己尝试多次仍无法改善，或关系已经受到严重影响。'
    ]
    var references = [
      'Gollwitzer PM, Sheeran P. Implementation intentions and goal achievement: A meta-analysis of effects and processes. Adv Exp Soc Psychol. 2006.',
      'Lally P, et al. How are habits formed: Modelling habit formation in the real world. Eur J Soc Psychol. 2010.',
      'Deci EL, Ryan RM. The "what" and "why" of goal pursuits: Human needs and the self-determination of behavior. Psychol Inq. 2000.',
      'Terry ML, Leary MR. Self-compassion, self-regulation, and health. Self and Identity. 2011.',
      'Wood W, Neal DT. A new look at habits and the habit-goal interface. Psychol Rev. 2007.',
      'Steel P. The nature of procrastination: A meta-analytic and theoretical review. Psychol Bull. 2007.',
      'Hagger MS, et al. A multilab preregistered replication of the ego-depletion effect. Perspect Psychol Sci. 2016.'
    ]

    app.innerHTML = '' +
      '<section class="page-head">' +
      '<p class="kicker">关于</p>' +
      '<h1>这个练习相信什么</h1>' +
      '<p class="lead">不是把你训练成机器，而是让你更清楚自己要什么，并让行动更容易发生。</p>' +
      '</section>' +
      '<section class="card principles">' + principles.map(function (item, index) {
        return '<div class="principle"><span>' + (index + 1) + '</span><div><h2>' + esc(item.title) + '</h2><p>' + esc(item.body) + '</p></div></div>'
      }).join('') + '</section>' +
      '<section class="card">' +
      '<h2>它不做什么</h2>' +
      '<ul class="bullets">' + notList.map(function (item) { return '<li>' + esc(item) + '</li>' }).join('') + '</ul>' +
      '</section>' +
      '<section class="card">' +
      '<h2>什么时候该找专业帮助</h2>' +
      '<ul class="bullets">' + helpList.map(function (item) { return '<li>' + esc(item) + '</li>' }).join('') + '</ul>' +
      '<p class="note">如果需要，精神科、心理治疗或当地心理援助热线都可以是起点。求助不是失败。</p>' +
      '</section>' +
      '<section class="card">' +
      '<h2>数据</h2>' +
      '<p>本页面不联网、不登录、不上传。练习、计划和记录只写入当前浏览器的 localStorage，清理浏览器数据会一并删除，建议定期导出备份。</p>' +
      '</section>' +
      '<section class="card references">' +
      '<h2>参考来源</h2>' +
      '<ol>' + references.map(function (item) { return '<li>' + esc(item) + '</li>' }).join('') + '</ol>' +
      '</section>' +
      '<button class="btn btn-primary" data-act="home">回首页</button>'
  }

  /* ---------- 弹窗 ---------- */

  function openModal(options) {
    var actions = options.actions || []
    var actionsHtml = actions.map(function (action) {
      var cls = action.primary ? 'btn btn-primary' : (action.danger ? 'btn btn-danger' : 'btn btn-ghost')
      return '<button class="' + cls + '" data-act="' + action.act + '">' + esc(action.label) + '</button>'
    }).join('')
    modalRoot.innerHTML = '' +
      '<div class="modal-mask" data-act="modal-mask">' +
      '<div class="modal" role="dialog" aria-modal="true">' +
      '<h2>' + esc(options.title || '') + '</h2>' +
      '<div class="modal-body">' + (options.body || '') + '</div>' +
      (actionsHtml ? '<div class="modal-actions">' + actionsHtml + '</div>' : '') +
      '</div>' +
      '</div>'
    document.body.classList.add('modal-open')
  }

  function closeModal() {
    modalRoot.innerHTML = ''
    document.body.classList.remove('modal-open')
    modalConfirm = null
    if (modalTimer) {
      clearInterval(modalTimer)
      modalTimer = null
    }
  }

  function confirmModal(options) {
    modalConfirm = options.onConfirm || null
    openModal({
      title: options.title,
      body: options.body,
      actions: [
        { label: options.cancelText || '取消', act: 'modal-close' },
        { label: options.confirmText || '确定', act: 'modal-confirm', danger: !!options.danger }
      ]
    })
  }

  function openStarterModal() {
    modalStarterSaved = false
    var remaining = STARTER_SECONDS
    openModal({
      title: '5 分钟启动',
      body: '<p class="center muted">只做 5 分钟。时间到就停，不需要做完。</p>' +
        '<div class="countdown" id="modal-starter-count">' + formatTime(remaining) + '</div>',
      actions: [{ label: '结束', act: 'practice-finish' }]
    })
    modalTimer = setInterval(function () {
      remaining -= 1
      var el = document.getElementById('modal-starter-count')
      if (remaining <= 0) {
        finishPractice()
        return
      }
      if (el) el.textContent = formatTime(remaining)
    }, 1000)
  }

  function finishPractice() {
    if (!modalStarterSaved) {
      E.addStarter(state)
      save()
      modalStarterSaved = true
    }
    closeModal()
    toast('5 分钟完成')
  }

  /* ---------- 事件 ---------- */

  document.addEventListener('click', function (event) {
    var nav = event.target.closest('[data-nav]')
    if (nav) {
      go(nav.getAttribute('data-nav'))
      return
    }

    var el = event.target.closest('[data-act]')
    if (!el) return
    var act = el.getAttribute('data-act')
    var ds = el.dataset

    if (act === 'modal-mask') {
      if (event.target === el) closeModal()
      return
    }
    if (act === 'modal-close') {
      closeModal()
      return
    }
    if (act === 'modal-confirm') {
      var callback = modalConfirm
      closeModal()
      if (callback) callback()
      return
    }

    if (act === 'home') { closeModal(); go('home'); return }
    if (act === 'about') { go('about'); return }
    if (act === 'open-tool') { go('tool'); return }
    if (act === 'edit-minimum') { go('plan'); return }
    if (act === 'continue') { openChapter(E.firstIncomplete(state)); return }
    if (act === 'open-chapter') { openChapter(Number(ds.index)); return }

    if (act === 'lesson-prev') {
      if (lesson.step > 0) {
        lesson.step -= 1
        render()
        window.scrollTo(0, 0)
      }
      return
    }
    if (act === 'lesson-next') { nextLessonStep(); return }
    if (act === 'select-option') {
      E.setAnswer(state, ds.key, ds.value)
      save()
      render()
      return
    }
    if (act === 'toggle-check') {
      var chosen = (state.checklist[ds.key] || []).slice()
      toggleIn(chosen, ds.value)
      E.setChecklist(state, ds.key, chosen)
      save()
      render()
      return
    }
    if (act === 'practice-start') { openStarterModal(); return }
    if (act === 'practice-finish') { finishPractice(); return }
    if (act === 'next-lesson') { closeModal(); openChapter(lesson.chapter + 1); return }
    if (act === 'lesson-home') { closeModal(); go('home'); return }
    if (act === 'lesson-plan') { closeModal(); go('plan'); return }

    if (act === 'tool-start') { tool.stage = 'type'; render(); window.scrollTo(0, 0); return }
    if (act === 'tool-type') {
      tool.type = ds.value
      tool.stage = 'action'
      render()
      return
    }
    if (act === 'tool-back') { tool.stage = 'type'; render(); return }
    if (act === 'tool-timer') {
      tool.stage = 'timer'
      tool.remaining = STARTER_SECONDS
      render()
      window.scrollTo(0, 0)
      startCountdown('tool-count', STARTER_SECONDS, finishTool)
      return
    }
    if (act === 'tool-end') { finishTool(); return }
    if (act === 'tool-done-home') { go('home'); return }
    if (act === 'tool-done-log') { go('log'); return }

    if (act === 'log-trigger') { logDraft.trigger = ds.value; render(); return }
    if (act === 'log-need') { logDraft.need = logDraft.need === ds.value ? '' : ds.value; render(); return }
    if (act === 'log-action') { logDraft.action = ds.value; render(); return }
    if (act === 'log-save') { saveLog(); return }
    if (act === 'log-delete') {
      confirmModal({
        title: '删除这条记录？',
        body: '<p>删除后无法恢复。</p>',
        confirmText: '删除',
        danger: true,
        onConfirm: function () {
          E.deleteLog(state, ds.id)
          save()
          render()
          toast('已删除')
        }
      })
      return
    }

    if (act === 'plan-review') { state.plan.review = ds.value; save(); render(); return }
    if (act === 'plan-save') { save(); toast('计划已保存'); return }
    if (act === 'plan-copy') { copyText(E.planText(state), '计划卡已复制'); return }
    if (act === 'export') { exportBackup(); return }
    if (act === 'import') {
      var input = document.getElementById('import-file')
      if (input) input.click()
      return
    }
    if (act === 'clear') {
      confirmModal({
        title: '清空所有数据？',
        body: '<p>练习进度、计划和记录都会被删除，无法恢复。建议先导出备份。</p>',
        confirmText: '全部清空',
        danger: true,
        onConfirm: function () {
          state = E.createState()
          save()
          go('home')
          toast('已清空')
        }
      })
      return
    }
  })

  document.addEventListener('input', function (event) {
    var el = event.target.closest('[data-field]')
    if (!el) return
    var field = el.getAttribute('data-field')
    var index = Number(el.getAttribute('data-index'))

    if (field === 'reflection') {
      state.reflections[el.getAttribute('data-key')] = el.value
    } else if (field === 'plan-target') {
      state.plan.target = el.value
      updatePlanPreview()
    } else if (field === 'plan-why') {
      state.plan.why = el.value
      updatePlanPreview()
    } else if (field === 'plan-minimum') {
      state.plan.minimum = el.value
      updatePlanPreview()
    } else if (field === 'plan-when') {
      state.plan.ifThen[index].when = el.value
      updatePlanPreview()
    } else if (field === 'plan-then') {
      state.plan.ifThen[index].then = el.value
      updatePlanPreview()
    } else if (field === 'plan-support') {
      state.plan.support = el.value
      updatePlanPreview()
    } else if (field === 'log-note') {
      logDraft.note = el.value
    } else if (field === 'log-intensity') {
      logDraft.intensity = Number(el.value)
      var logValue = document.getElementById('log-intensity-value')
      if (logValue) logValue.textContent = el.value
    }
  })

  document.addEventListener('change', function (event) {
    var el = event.target.closest('[data-field]')
    if (el) {
      var field = el.getAttribute('data-field')
      if (field === 'reflection' || field.indexOf('plan-') === 0) {
        save()
      }
      return
    }
    if (event.target.id === 'import-file') {
      var file = event.target.files && event.target.files[0]
      event.target.value = ''
      handleImport(file)
    }
  })

  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') closeModal()
  })

  window.addEventListener('hashchange', onRouteChange)

  route = { name: currentRoute() }
  lastRoute = route.name
  if (route.name === 'tool') tool = freshTool()
  if (route.name === 'lesson') lesson.chapter = E.firstIncomplete(state)
  render()
})()
