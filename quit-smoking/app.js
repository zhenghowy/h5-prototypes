(function () {
  'use strict'

  var E = window.Engine
  var CHAPTERS = window.CHAPTERS
  var STORAGE_KEY = 'smoke.state.v1'
  var TOOL_SPEAK_SECONDS = 8
  var TOOL_DELAY_SECONDS = 180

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

    app.innerHTML = '' +
      '<section class="hero">' +
      '<p class="kicker">8 节 · 约 35 分钟 · 纯本地</p>' +
      '<h1><span>我从来不</span><span>吸烟</span></h1>' +
      '<p class="lead">不靠发誓，不靠硬扛。用一句自己的声音，打断自动点烟的手；再把最容易触发你的场景，一个个拆开。</p>' +
      '</section>' +

      '<section class="card progress-card">' +
      '<div class="progress-top"><span>课程进度</span><strong>' + progress.done + ' / ' + progress.total + '</strong></div>' +
      '<div class="bar"><span style="width:' + progress.percent + '%"></span></div>' +
      '<button class="btn btn-primary" data-act="continue">' + continueLabel + '</button>' +
      '</section>' +

      '<button class="dark-card" data-act="open-tool">' +
      '<span class="dark-eyebrow">现在想抽？</span>' +
      '<span class="dark-title">先说那句话，再等 3 分钟</span>' +
      '<span class="dark-meta">想抽时工具 · 8 秒身份句 → 3 分钟延迟 → 换一个动作</span>' +
      '<span class="dark-cta">打开工具 →</span>' +
      '</button>' +

      '<section class="section">' +
      '<div class="section-head"><h2>课程</h2><span>按顺序解锁</span></div>' +
      '<div class="chapter-list">' + chapterHtml + '</div>' +
      '</section>' +

      '<section class="note-card">' +
      '<p>这是一个自助式习惯改变练习，不提供诊断或治疗。数据只保存在这台设备的浏览器里。</p>' +
      '<button class="link-btn" data-act="about">了解这套方法的边界 →</button>' +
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

    if (step.type === 'calc') {
      var calc = state.calc
      var total = Math.round(calc.perDay * 365 * calc.years)
      var cost = Math.round(total * calc.price)
      return '' +
        '<div class="calc">' +
        '<h2>' + esc(step.title) + '</h2>' +
        '<p>' + esc(step.body || '') + '</p>' +
        '<div class="calc-grid">' +
        '<label class="calc-field"><span>每天大约几支</span>' +
        '<input class="input" type="number" min="0" max="200" step="1" value="' + calc.perDay + '" data-field="calc-per-day"></label>' +
        '<label class="calc-field"><span>烟龄（年）</span>' +
        '<input class="input" type="number" min="0" max="80" step="1" value="' + calc.years + '" data-field="calc-years"></label>' +
        '<label class="calc-field"><span>平均每支（元）</span>' +
        '<input class="input" type="number" min="0" max="100" step="0.5" value="' + calc.price + '" data-field="calc-price"></label>' +
        '</div>' +
        '<div class="calc-result">' +
        '<div><span>累计大约</span><strong id="calc-total">' + total.toLocaleString('zh-CN') + '</strong><span>支</span></div>' +
        '<div><span>粗算花费</span><strong id="calc-cost">' + cost.toLocaleString('zh-CN') + '</strong><span>元</span></div>' +
        '</div>' +
        (step.note ? '<p class="note">' + esc(step.note) + '</p>' : '') +
        '</div>'
    }

    if (step.type === 'speak') {
      var sentence = state.plan.identity || '我从来不吸烟'
      return '' +
        '<div class="practice">' +
        '<h2>' + esc(step.title) + '</h2>' +
        (step.body ? '<p>' + esc(step.body) + '</p>' : '') +
        '<div class="speak-sentence">“' + esc(sentence) + '”</div>' +
        '<button class="btn btn-warm" data-act="practice-speak">' + esc(step.buttonText || '开始 8 秒练习') + '</button>' +
        (step.note ? '<p class="muted small">' + esc(step.note) + '</p>' : '') +
        '</div>'
    }

    if (step.type === 'practice') {
      return '' +
        '<div class="practice">' +
        '<h2>' + esc(step.title) + '</h2>' +
        step.body.map(function (p) { return '<p>' + esc(p) + '</p>' }).join('') +
        '<button class="btn btn-warm" data-act="practice-breathe">' + esc(step.buttonText || '开始练习') + '</button>' +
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
      ? '<p>8 节练习到这里就结束了。课程会一直在本地，随时可以回来重看。</p><p>下一步：写一份计划，或者把「想抽时」工具放到容易找到的地方。</p>'
      : '<p>你已经完成「' + esc(chapter.title) + '」。下一节是「' + esc(CHAPTERS[lesson.chapter + 1].title) + '」。</p><p>不用一次做完，按自己的节奏来。</p>'
    var actions = isLast
      ? [{ label: '回首页', act: 'lesson-home', ghost: true }, { label: '去写计划', act: 'lesson-plan', primary: true }]
      : [{ label: '回首页', act: 'lesson-home', ghost: true }, { label: '下一节', act: 'next-lesson', primary: true }]
    openModal({ title: '这一节完成了', body: body, actions: actions })
  }

  /* ---------- 急救工具 ---------- */

  function freshTool() {
    return { stage: 'intro', before: 3, after: 3, remaining: 0, choice: '', saved: false }
  }

  function renderTool() {
    if (!tool) tool = freshTool()
    var sentence = state.plan.identity || '我从来不吸烟'
    var body = ''
    if (tool.stage === 'intro') {
      body = '' +
        '<p class="kicker">想抽时 · 大约 4 分钟</p>' +
        '<h1 class="tool-title">先不做决定</h1>' +
        '<p class="lead">冲动会上升，也会退去。接下来用一句身份句和三分钟延迟，给自己留出一点选择空间。</p>' +
        '<div class="steps-list">' +
        '<div class="step-item"><span>1</span><p>标一下现在想抽的强度</p></div>' +
        '<div class="step-item"><span>2</span><p>慢慢说一遍你的身份句</p></div>' +
        '<div class="step-item"><span>3</span><p>等 3 分钟，不急着行动</p></div>' +
        '<div class="step-item"><span>4</span><p>选一个不吸烟的替代动作</p></div>' +
        '</div>' +
        '<button class="btn btn-primary" data-act="tool-start">开始</button>' +
        '<p class="muted small center">如果此刻有胸痛、晕厥或严重呼吸困难，请立即联系当地紧急服务。</p>'
    } else if (tool.stage === 'before') {
      body = '' +
        '<p class="kicker">第 1 步 · 定位</p>' +
        '<h1 class="tool-title">现在想抽的强度是几级？</h1>' +
        '<div class="scale-card">' +
        '<div class="scale-value"><strong id="tool-before-value">' + tool.before + '</strong><span>/ 5</span></div>' +
        '<input class="range" type="range" min="1" max="5" step="1" value="' + tool.before + '" data-field="tool-before">' +
        '<div class="scale-labels"><span>很轻</span><span>很强</span></div>' +
        '</div>' +
        '<button class="btn btn-primary" data-act="tool-speak">下一步：说身份句</button>'
    } else if (tool.stage === 'speak') {
      body = '' +
        '<p class="kicker">第 2 步 · 说出来</p>' +
        '<h1 class="tool-title">让耳朵听见这句话</h1>' +
        '<div class="speak-sentence">“' + esc(sentence) + '”</div>' +
        '<div class="breathe-wrap"><div class="breathe-circle"><span id="speak-count">' + (tool.remaining || TOOL_SPEAK_SECONDS) + '</span></div></div>' +
        '<p class="center muted">慢慢说，清楚一点，最好让声音从口腔发出来。</p>' +
        '<button class="btn btn-primary" data-act="tool-speak-start">开始 8 秒</button>' +
        '<button class="link-btn block" data-act="tool-speak-end">说不出口，直接进入 3 分钟延迟</button>'
    } else if (tool.stage === 'delay') {
      body = '' +
        '<p class="kicker">第 3 步 · 延迟</p>' +
        '<h1 class="tool-title">三分钟后，你仍然可以选</h1>' +
        '<div class="countdown" id="delay-count">' + formatTime(tool.remaining) + '</div>' +
        '<p class="lead center">这段时间不是坐牢。站起来、喝水、洗脸、离开房间，或者只是看着倒计时。</p>' +
        '<div class="chips center-chips">' +
        '<span class="chip static">站起来走动</span>' +
        '<span class="chip static">喝水 / 洗脸</span>' +
        '<span class="chip static">离开当前房间</span>' +
        '</div>' +
        '<button class="btn btn-primary" data-act="tool-delay-next">我已经等了一会儿，继续</button>' +
        '<p class="muted small center">想继续等，就留在这个页面。</p>'
    } else if (tool.stage === 'after') {
      body = '' +
        '<p class="kicker">第 3 步 · 回来</p>' +
        '<h1 class="tool-title">现在再标一次</h1>' +
        '<p class="lead">不用追求下降。只要诚实地看一眼它现在的位置。</p>' +
        '<div class="scale-card">' +
        '<div class="scale-value"><strong id="tool-after-value">' + tool.after + '</strong><span>/ 5</span></div>' +
        '<input class="range" type="range" min="1" max="5" step="1" value="' + tool.after + '" data-field="tool-after">' +
        '<div class="scale-labels"><span>很轻</span><span>很强</span></div>' +
        '</div>' +
        '<button class="btn btn-primary" data-act="tool-after-next">选择一个替代动作</button>'
    } else if (tool.stage === 'choose') {
      var actions = ['站起来走动', '喝水 / 洗脸', '刷牙', '做 20 个深蹲', '给一个人发消息', '换一个房间', '直接去睡']
      body = '' +
        '<p class="kicker">第 4 步 · 选择</p>' +
        '<h1 class="tool-title">现在做一个小动作</h1>' +
        '<p class="lead">不用解决整个人生，只选一个三分钟内能完成的动作。</p>' +
        '<div class="chips">' + actions.map(function (label) {
          return '<button class="chip" data-act="tool-choice" data-value="' + esc(label) + '">' + esc(label) + '</button>'
        }).join('') + '</div>'
    } else {
      body = '' +
        '<div class="done-mark">✓</div>' +
        '<h1 class="tool-title center">你给自己留出了空间</h1>' +
        '<p class="lead center">想抽从 ' + tool.before + ' 分到 ' + tool.after + ' 分。你选择了「' + esc(tool.choice) + '」。</p>' +
        '<div class="done-actions">' +
        '<button class="btn btn-primary" data-act="tool-done-home">回首页</button>' +
        '<button class="btn btn-ghost" data-act="tool-done-log">记录一下</button>' +
        '</div>' +
        '<p class="muted small center">一次练习不会解决所有问题，但它让下一次多一点空间。</p>'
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
    if (!el) return
    if (elementId === 'delay-count') el.textContent = formatTime(seconds)
    else el.textContent = String(seconds)
  }

  function stopTimer() {
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  function beginToolDelay() {
    stopTimer()
    tool.stage = 'delay'
    tool.remaining = TOOL_DELAY_SECONDS
    render()
    window.scrollTo(0, 0)
    startCountdown('delay-count', TOOL_DELAY_SECONDS, function () {
      tool.stage = 'after'
      render()
    })
  }

  /* ---------- 记录 ---------- */

  var TRIGGERS = ['饭后', '咖啡 / 茶', '电脑重启', '走出大门', '看电视 / 刷手机', '接电话', '开车', '社交场合', '压力大', '无聊', '孤独', '酒后', '疲惫', '其他']
  var NEEDS = ['放松', '提神', '逃避压力', '社交', '习惯动作', '说不清']
  var ACTIONS = [
    { value: 'rode', label: '我没抽' },
    { value: 'viewed', label: '我抽了' },
    { value: 'other', label: '其他' }
  ]
  var ACTION_LABELS = { rode: '没抽', viewed: '抽了', other: '其他' }

  function renderLog() {
    var stats = E.logStats(state)
    var logs = state.logs.map(function (log) {
      return '' +
        '<article class="log-item">' +
        '<div class="log-top">' +
        '<strong>' + esc(log.trigger) + '</strong>' +
        '<span class="log-time">' + timeText(log.createdAt) + '</span>' +
        '</div>' +
        '<p class="log-meta">' + esc(ACTION_LABELS[log.action] || '其他') + ' · 强度 ' + log.intensity +
        (log.need ? ' · ' + esc(log.need) : '') + '</p>' +
        (log.note ? '<p class="log-note">' + esc(log.note) + '</p>' : '') +
        '<button class="link-btn danger" data-act="log-delete" data-id="' + esc(log.id) + '">删除</button>' +
        '</article>'
    }).join('')

    app.innerHTML = '' +
      '<section class="page-head">' +
      '<p class="kicker">记录</p>' +
      '<h1>看见钩子，不审判自己</h1>' +
      '<p class="lead">记录不是打卡，也不是考试。它只是让你更容易看见：哪些场景最容易让手先动起来。</p>' +
      '</section>' +

      '<section class="stats">' +
      '<div class="stat"><strong>' + stats.total + '</strong><span>全部记录</span></div>' +
      '<div class="stat"><strong>' + stats.week + '</strong><span>近 7 天</span></div>' +
      '<div class="stat"><strong>' + stats.rode + '</strong><span>没抽</span></div>' +
      '</section>' +

      '<section class="card">' +
      '<h2>记一条</h2>' +
      '<p class="field-label">触发场景</p>' +
      '<div class="chips">' + TRIGGERS.map(function (item) {
        return '<button class="chip ' + (logDraft.trigger === item ? 'active' : '') + '" data-act="log-trigger" data-value="' + esc(item) + '">' + esc(item) + '</button>'
      }).join('') + '</div>' +
      '<p class="field-label">当时想要什么</p>' +
      '<div class="chips">' + NEEDS.map(function (item) {
        return '<button class="chip ' + (logDraft.need === item ? 'active' : '') + '" data-act="log-need" data-value="' + esc(item) + '">' + esc(item) + '</button>'
      }).join('') + '</div>' +
      '<p class="field-label">强度 <strong id="log-intensity-value">' + logDraft.intensity + '</strong> / 5</p>' +
      '<input class="range" type="range" min="1" max="5" step="1" value="' + logDraft.intensity + '" data-field="log-intensity">' +
      '<p class="field-label">你做了什么</p>' +
      '<div class="chips">' + ACTIONS.map(function (item) {
        return '<button class="chip ' + (logDraft.action === item.value ? 'active' : '') + '" data-act="log-action" data-value="' + item.value + '">' + item.label + '</button>'
      }).join('') + '</div>' +
      '<textarea class="textarea" rows="3" maxlength="300" placeholder="想补充什么就写什么，也可以留空。" data-field="log-note">' + esc(logDraft.note) + '</textarea>' +
      '<button class="btn btn-primary" data-act="log-save">保存记录</button>' +
      '</section>' +

      '<section class="section">' +
      '<div class="section-head"><h2>最近</h2><span>' + state.logs.length + ' 条</span></div>' +
      (logs ? '<div class="log-list">' + logs + '</div>' : '<div class="empty-soft">还没有记录。下一次冲动来时，试着记一条。</div>') +
      '</section>' +

      '<section class="note-card">' +
      '<p>如果「抽了」的次数让你难受，先别急着下结论。记录的价值是信息，不是分数。</p>' +
      '<button class="link-btn" data-act="open-tool">现在想抽，打开工具 →</button>' +
      '</section>'
  }

  function timeText(timestamp) {
    var d = new Date(timestamp)
    var pad = function (n) { return n < 10 ? '0' + n : String(n) }
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  }

  function saveLog() {
    if (!logDraft.trigger) {
      toast('先选一个触发场景')
      return
    }
    if (!logDraft.action) {
      toast('选一下你做了什么')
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

  var GOALS = [
    { value: 'stop', label: '从今天起不吸烟' },
    { value: 'reduce', label: '先减少，再慢慢停' },
    { value: 'control', label: '不再被烟控制' },
    { value: 'unsure', label: '还没想好' }
  ]
  var VALUES = ['健康', '呼吸', '清醒', '自由', '家人', '自尊', '省钱']
  var PLAN_TRIGGERS = ['饭后', '咖啡 / 茶', '电脑重启', '走出大门', '看电视 / 刷手机', '接电话', '开车', '社交场合', '压力大', '无聊', '孤独', '酒后', '疲惫', '其他']

  function goalLabel(value) {
    for (var i = 0; i < GOALS.length; i += 1) {
      if (GOALS[i].value === value) return GOALS[i].label
    }
    return '还没选择'
  }

  function renderPlan() {
    var plan = state.plan
    var ifThen = plan.ifThen.map(function (row, index) {
      return '' +
        '<div class="ifthen-row">' +
        '<span class="ifthen-label">如果</span>' +
        '<input class="input" value="' + esc(row.when) + '" placeholder="吃完晚饭放下碗"' +
        ' data-field="plan-when" data-index="' + index + '">' +
        '<span class="ifthen-label">我就</span>' +
        '<input class="input" value="' + esc(row.then) + '" placeholder="立刻起身刷牙，或者说一遍身份句"' +
        ' data-field="plan-then" data-index="' + index + '">' +
        '</div>'
    }).join('')

    app.innerHTML = '' +
      '<section class="page-head">' +
      '<p class="kicker">我的计划</p>' +
      '<h1>把身份和场景写下来</h1>' +
      '<p class="lead">不需要写得漂亮。越具体，越容易在想抽的时候想起来。</p>' +
      '</section>' +

      '<section class="card">' +
      '<h2>我的身份句</h2>' +
      '<input class="input" value="' + esc(plan.identity) + '" placeholder="我从来不吸烟" data-field="plan-identity">' +
      '<p class="muted small">选一句你说得出口、也愿意重复的话。</p>' +

      '<h2 class="mt">我想去哪里</h2>' +
      '<div class="chips">' + GOALS.map(function (goal) {
        return '<button class="chip ' + (plan.goal === goal.value ? 'active' : '') + '" data-act="plan-goal" data-value="' + goal.value + '">' + goal.label + '</button>'
      }).join('') + '</div>' +

      '<h2 class="mt">我在意的</h2>' +
      '<div class="chips">' + VALUES.map(function (value) {
        return '<button class="chip ' + (plan.values.indexOf(value) >= 0 ? 'active' : '') + '" data-act="plan-value" data-value="' + esc(value) + '">' + esc(value) + '</button>'
      }).join('') + '</div>' +

      '<h2 class="mt">高危情境</h2>' +
      '<div class="chips">' + PLAN_TRIGGERS.map(function (value) {
        return '<button class="chip ' + (plan.triggers.indexOf(value) >= 0 ? 'active' : '') + '" data-act="plan-trigger" data-value="' + esc(value) + '">' + esc(value) + '</button>'
      }).join('') + '</div>' +
      '</section>' +

      '<section class="card">' +
      '<h2>如果……我就……</h2>' +
      '<p class="muted small">写 1 到 3 条就够。先做得到，再谈完美。</p>' +
      ifThen +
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

      '<p class="muted small center">目标：' + esc(goalLabel(plan.goal)) + ' · 已完成 ' + state.completed.length + ' / 8 节</p>'
  }

  function updatePlanPreview() {
    var el = document.getElementById('plan-preview')
    if (el) el.textContent = E.planText(state)
  }

  function updateCalcResult() {
    var total = Math.round(state.calc.perDay * 365 * state.calc.years)
    var cost = Math.round(total * state.calc.price)
    var totalEl = document.getElementById('calc-total')
    var costEl = document.getElementById('calc-cost')
    if (totalEl) totalEl.textContent = total.toLocaleString('zh-CN')
    if (costEl) costEl.textContent = cost.toLocaleString('zh-CN')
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
    link.download = 'smoke-backup-' + E.dateStr() + '.json'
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
      { title: '这是一个人的经验', body: '这套练习改编自一篇个人叙述：作者有近 40 年烟龄，自述通过反复大声说「我从来不吸烟」直接停止吸烟。它是可尝试的入口，不是对所有人都有效的临床方案。' },
      { title: '身份句是工具，不是事实审查', body: '「我从来不吸烟」把注意力放在你想成为的人，而不是每天和烟谈判。如果这句话让你觉得虚假或羞耻，可以换成「我现在不吸烟」「我正在回到不吸烟的生活」。' },
      { title: '场景比意志力更值得改', body: '饭后、咖啡、电脑重启、门口、压力大，这些高频场景会把点烟练成自动动作。先改最熟的 1 到 3 个场景，通常比发誓更有用。' },
      { title: '冲动可以观察，不必服从', body: '冲动会上升，也会退去。身份句、3 分钟延迟和一个具体替代动作，是在自动脚本里插入一点选择空间。' },
      { title: '失手是数据，不是判决', body: '一支烟不等于全面失败。把失手当成信息：当时在哪个场景、冲动几级、下一次可以改哪个动作。羞耻很少是可靠的燃料。' },
      { title: '专业帮助是负责，不是失败', body: '尼古丁依赖和戒断反应对一部分人是真实存在的。行为支持、尼古丁替代疗法和处方药物都有证据支持，是否使用需要医生或戒烟门诊评估。自助练习不能替代诊断和治疗。' }
    ]
    var notList = [
      '不给你下诊断，也不替代医生、戒烟门诊或心理治疗。',
      '不承诺「无痛」「没有戒断」或「一次就成功」。',
      '不把吸烟者当成道德失败者，也不鼓励羞辱自己或他人。',
      '不要求你用身份句否认事实；失手后可以承认事实，再选择下一步。',
      '不提供危机干预。出现胸痛、晕厥、严重呼吸困难，或有自伤想法，请立即联系当地紧急服务。',
      '不收集、不上传你的任何数据。'
    ]
    var helpList = [
      '停烟后出现明显心慌、失眠、烦躁、情绪低落，或戒断反应难以承受。',
      '同时有抑郁、焦虑、自伤想法，或靠酒精、药物来应对。',
      '有心血管、呼吸系统疾病，正在服药，或处于孕期、哺乳期。',
      '尝试多次仍无法改善，或吸烟已经明显影响健康、工作与关系。'
    ]
    var references = [
      '原文：你我都可以不再吸烟了。微信公众号。https://mp.weixin.qq.com/s/FsPuTQxj7Ps9OAt899Kmaw',
      'World Health Organization. WHO global report on trends in prevalence of tobacco use 2000–2030. 2024.',
      'U.S. Department of Health and Human Services. Smoking Cessation: A Report of the Surgeon General. 2020.',
      'Fiore MC, et al. Treating Tobacco Use and Dependence: 2008 Update. Clinical Practice Guideline. 2008.',
      'Cochrane Tobacco Addiction Group. Reviews on nicotine replacement therapy and behavioural support for smoking cessation.',
      'Kahneman D. Thinking, Fast and Slow. 2011.'
    ]

    app.innerHTML = '' +
      '<section class="page-head">' +
      '<p class="kicker">关于</p>' +
      '<h1>这个练习相信什么</h1>' +
      '<p class="lead">目标不是让你羞耻，而是让你在想抽的时候仍然有选择。</p>' +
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
      '<p class="note">戒烟门诊、全科医生或当地 12320 卫生健康热线都可以是起点。求助不是失败。</p>' +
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

  function openSpeakModal() {
    var sentence = state.plan.identity || '我从来不吸烟'
    var remaining = TOOL_SPEAK_SECONDS
    openModal({
      title: '8 秒身份句',
      body: '<div class="speak-sentence">“' + esc(sentence) + '”</div>' +
        '<p class="center muted">慢慢说出口，让耳朵听见。不需要喊，清楚就好。</p>' +
        '<div class="breathe-wrap modal-breathe"><div class="breathe-circle"><span id="modal-speak-count">' + TOOL_SPEAK_SECONDS + '</span></div></div>',
      actions: [{ label: '结束', act: 'modal-close' }]
    })
    modalTimer = setInterval(function () {
      remaining -= 1
      var el = document.getElementById('modal-speak-count')
      if (remaining <= 0) {
        clearInterval(modalTimer)
        modalTimer = null
        closeModal()
        toast('8 秒完成。可以再说一遍。')
        return
      }
      if (el) el.textContent = String(remaining)
    }, 1000)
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
    if (act === 'practice-speak') { openSpeakModal(); return }
    if (act === 'next-lesson') { closeModal(); openChapter(lesson.chapter + 1); return }
    if (act === 'lesson-home') { closeModal(); go('home'); return }
    if (act === 'lesson-plan') { closeModal(); go('plan'); return }

    if (act === 'tool-start') { tool.stage = 'before'; render(); window.scrollTo(0, 0); return }
    if (act === 'tool-speak') {
      tool.stage = 'speak'
      tool.remaining = TOOL_SPEAK_SECONDS
      render()
      window.scrollTo(0, 0)
      return
    }
    if (act === 'tool-speak-start') {
      tool.remaining = TOOL_SPEAK_SECONDS
      updateCountdown('speak-count', tool.remaining)
      startCountdown('speak-count', TOOL_SPEAK_SECONDS, function () {
        beginToolDelay()
      })
      return
    }
    if (act === 'tool-speak-end') {
      beginToolDelay()
      return
    }
    if (act === 'tool-delay-next') {
      stopTimer()
      tool.stage = 'after'
      render()
      return
    }
    if (act === 'tool-after-next') {
      tool.stage = 'choose'
      render()
      return
    }
    if (act === 'tool-choice') {
      tool.choice = ds.value
      if (!tool.saved) {
        E.addRescue(state)
        save()
        tool.saved = true
      }
      tool.stage = 'done'
      render()
      window.scrollTo(0, 0)
      return
    }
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

    if (act === 'plan-goal') { state.plan.goal = ds.value; save(); render(); return }
    if (act === 'plan-value') { toggleIn(state.plan.values, ds.value); save(); render(); return }
    if (act === 'plan-trigger') { toggleIn(state.plan.triggers, ds.value); save(); render(); return }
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
      var reflectionKey = el.getAttribute('data-key')
      state.reflections[reflectionKey] = el.value
      if (reflectionKey === 'c3-own') {
        state.plan.identity = el.value.slice(0, 80)
      }
    } else if (field === 'plan-when') {
      state.plan.ifThen[index].when = el.value
      updatePlanPreview()
    } else if (field === 'plan-then') {
      state.plan.ifThen[index].then = el.value
      updatePlanPreview()
    } else if (field === 'plan-identity') {
      state.plan.identity = el.value.slice(0, 80)
      updatePlanPreview()
    } else if (field === 'plan-support') {
      state.plan.support = el.value
      updatePlanPreview()
    } else if (field === 'log-note') {
      logDraft.note = el.value
    } else if (field === 'calc-per-day') {
      state.calc.perDay = Math.max(0, Math.min(200, Number(el.value) || 0))
      updateCalcResult()
    } else if (field === 'calc-years') {
      state.calc.years = Math.max(0, Math.min(80, Number(el.value) || 0))
      updateCalcResult()
    } else if (field === 'calc-price') {
      state.calc.price = Math.max(0, Math.min(100, Number(el.value) || 0))
      updateCalcResult()
    } else if (field === 'log-intensity') {
      logDraft.intensity = Number(el.value)
      var logValue = document.getElementById('log-intensity-value')
      if (logValue) logValue.textContent = el.value
    } else if (field === 'tool-before') {
      tool.before = Number(el.value)
      var beforeValue = document.getElementById('tool-before-value')
      if (beforeValue) beforeValue.textContent = el.value
    } else if (field === 'tool-after') {
      tool.after = Number(el.value)
      var afterValue = document.getElementById('tool-after-value')
      if (afterValue) afterValue.textContent = el.value
    }
  })

  document.addEventListener('change', function (event) {
    var el = event.target.closest('[data-field]')
    if (el) {
      var field = el.getAttribute('data-field')
      if (field === 'reflection' || field === 'plan-when' || field === 'plan-then' || field === 'plan-identity' || field === 'plan-support' ||
        field === 'calc-per-day' || field === 'calc-years' || field === 'calc-price') {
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
