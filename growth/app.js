(function () {
  "use strict";

  var E = window.GrowthEngine;
  var CHAPTERS = window.GROWTH_CHAPTERS;
  var STORAGE_KEY = "growth.state.v1";

  var AREAS = [
    { key: "health", label: "健康" },
    { key: "relationships", label: "关系" },
    { key: "work", label: "工作/学习" },
    { key: "money", label: "财务" },
    { key: "growth", label: "成长" },
    { key: "leisure", label: "休闲" },
    { key: "environment", label: "环境" },
    { key: "meaning", label: "意义" },
  ];

  var MOODS = ["很低", "有点低", "一般", "还不错", "很好"];
  var ENERGIES = ["耗尽", "偏低", "够用", "充足", "很足"];

  var NEEDS = [
    {
      key: "rest",
      label: "休息",
      suggestion:
        "今天先减一件不必要的事。给自己 10 分钟不输入：不刷、不听、不看。",
    },
    {
      key: "connection",
      label: "连接",
      suggestion:
        "给一个具体的人发一句话，不用长。比如：今天有点累，你最近怎么样？",
    },
    {
      key: "control",
      label: "掌控",
      suggestion:
        "选一件 5 分钟内能完成的小事，先做完它。掌控感常常从很小的地方回来。",
    },
    {
      key: "meaning",
      label: "意义",
      suggestion:
        "写下今天你做的一件有意义的小事，哪怕只是认真吃了顿饭。",
    },
    {
      key: "novelty",
      label: "新鲜",
      suggestion: "换一个环境或路线，哪怕只是下楼走一圈。新鲜感能松开卡住的状态。",
    },
    {
      key: "safety",
      label: "安全",
      suggestion:
        "先离开让你不舒服的场景，联系一个你信任的人。安全优先于效率。",
    },
  ];

  var REVIEW_LABELS = {
    weekly: "每周复盘",
    monthly: "每月复盘",
    none: "暂不固定",
  };

  var app = document.getElementById("app");
  var toastEl = document.getElementById("toast");
  var toastTimer = 0;
  var lastRoute = "";
  var lesson = { chapter: 0, step: 0 };
  var pendingLesson = null;
  var checkin = { stage: "intro", mood: 0, energy: 0, need: "", note: "" };
  var journalDraft = { event: "", feeling: "", need: "", next: "" };

  var state = loadState();

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return E.createState();
      return E.normalizeState(JSON.parse(raw));
    } catch (err) {
      return E.createState();
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      toast("浏览器存储不可用，这次改动可能不会被保存");
    }
  }

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[ch];
    });
  }

  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
    }, 2200);
  }

  function currentRoute() {
    var name = (location.hash || "#/home").replace(/^#\/?/, "");
    return name || "home";
  }

  function go(name) {
    if (currentRoute() === name) {
      render();
      return;
    }
    location.hash = "#/" + name;
  }

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function fmtDate(ts) {
    var d = new Date(ts * 1000);
    return d.getMonth() + 1 + "月" + d.getDate() + "日";
  }

  function fmtDateTime(ts) {
    var d = new Date(ts * 1000);
    return (
      d.getMonth() +
      1 +
      "月" +
      d.getDate() +
      "日 " +
      pad(d.getHours()) +
      ":" +
      pad(d.getMinutes())
    );
  }

  function weekCount(list) {
    var cutoff = Date.now() / 1000 - 7 * 86400;
    return list.filter(function (item) {
      return item.createdAt >= cutoff;
    }).length;
  }

  function areaLabel(key) {
    for (var i = 0; i < AREAS.length; i += 1) {
      if (AREAS[i].key === key) return AREAS[i].label;
    }
    return "";
  }

  function needItem(key) {
    for (var i = 0; i < NEEDS.length; i += 1) {
      if (NEEDS[i].key === key) return NEEDS[i];
    }
    return null;
  }

  function renderHome() {
    var p = E.progress(state, CHAPTERS);
    var avg = E.wheelAverage(state.wheel.current);
    var focus = areaLabel(state.wheel.focus);
    var chapterHtml = CHAPTERS.map(function (chapter, index) {
      var done = E.isChapterDone(state, chapter.id);
      var unlocked = E.isChapterUnlocked(state, CHAPTERS, index);
      var status = done ? "已完成" : unlocked ? "未开始" : "完成上一节后解锁";
      return (
        '<button class="chapter' +
        (done ? " done" : "") +
        (unlocked ? "" : " locked") +
        '" data-index="' +
        index +
        '"' +
        (unlocked ? "" : " disabled") +
        ">" +
        '<span class="chapter-index">' +
        (done ? "✓" : pad(index + 1)) +
        "</span>" +
        '<span class="chapter-main">' +
        '<span class="chapter-kicker">' +
        esc(chapter.kicker) +
        " · " +
        chapter.minutes +
        " 分钟</span>" +
        '<span class="chapter-title">' +
        esc(chapter.title) +
        "</span>" +
        '<span class="chapter-status">' +
        status +
        "</span>" +
        "</span>" +
        '<span class="chapter-arrow">' +
        (unlocked ? "→" : "·") +
        "</span>" +
        "</button>"
      );
    }).join("");

    var miniBars = AREAS.map(function (area) {
      var value = state.wheel.current[area.key];
      return (
        '<span class="' +
        (value >= 4 ? "hot" : "") +
        '" style="height:' +
        (18 + value * 14) +
        '%"></span>'
      );
    }).join("");

    var heroTitle = p.done >= p.total ? "继续<br>生活" : "生长<br>练习";

    app.innerHTML =
      '<section class="hero">' +
      '<p class="kicker">个人成长 · 8 节小课</p>' +
      "<h1><span>" +
      heroTitle.split("<br>")[0] +
      "</span><span>" +
      heroTitle.split("<br>")[1] +
      "</span></h1>" +
      '<p class="lead">不是变成别人，是更清楚地成为自己。八节小课，加四个可以反复用的工具。</p>' +
      "</section>" +
      '<section class="card progress-card">' +
      '<div class="progress-top"><span>课程进度</span><strong>' +
      p.done +
      " / " +
      p.total +
      "</strong></div>" +
      '<div class="bar"><span style="width:' +
      p.percent +
      '%"></span></div>' +
      "</section>" +
      '<button class="dark-card" data-nav="checkin">' +
      '<span class="dark-eyebrow">此刻 · 1 分钟</span>' +
      '<span class="dark-title">先不急着改变，看看现在的自己</span>' +
      '<span class="dark-meta">' +
      (state.checkins.length
        ? "你已经 check-in " + state.checkins.length + " 次"
        : "不需要正确，只需要如实") +
      "</span>" +
      '<span class="dark-cta">开始 check-in →</span>' +
      "</button>" +
      '<section class="card">' +
      '<div class="growth-glance">' +
      "<div>" +
      "<strong>成长轮</strong>" +
      '<p>八个生活面向，看看哪里需要多一点照顾。</p>' +
      "</div>" +
      '<div class="glance-value">' +
      avg +
      "<small>/ 5</small>" +
      "</div>" +
      "</div>" +
      '<div class="mini-bars">' +
      miniBars +
      "</div>" +
      (focus
        ? '<p class="small muted" style="margin-top:10px">本周重点：<strong style="color:var(--green-dark)">' +
          esc(focus) +
          "</strong></p>"
        : "") +
      '<button class="link-btn block" data-nav="wheel">打开成长轮 →</button>' +
      "</section>" +
      '<section class="section">' +
      '<div class="section-head"><h2>八节小课</h2><span>' +
      p.done +
      " / " +
      p.total +
      " 完成</span></div>" +
      '<div class="chapter-list">' +
      chapterHtml +
      "</div>" +
      "</section>" +
      '<div class="note-card">' +
      "所有记录只保存在这台设备的浏览器里，不会上传。换设备或清理浏览器前，记得在「计划」页导出备份。" +
      '<button class="link-btn" data-nav="about">使用边界与参考 →</button>' +
      "</div>";
  }

  function renderLesson() {
    var chapter = CHAPTERS[lesson.chapter];
    if (!chapter) {
      lesson = { chapter: 0, step: 0 };
      chapter = CHAPTERS[0];
    }
    if (lesson.step < 0) lesson.step = 0;
    if (lesson.step >= chapter.steps.length) lesson.step = chapter.steps.length - 1;
    var step = chapter.steps[lesson.step];

    var dots = chapter.steps
      .map(function (_, i) {
        return (
          '<span class="dot' +
          (i < lesson.step ? " past" : "") +
          (i === lesson.step ? " on" : "") +
          '"></span>'
        );
      })
      .join("");

    var head =
      '<div class="lesson">' +
      '<div class="lesson-top">' +
      '<button class="link-btn" data-nav="home">← 课程</button>' +
      '<span class="lesson-count">' +
      esc(chapter.kicker) +
      " · " +
      (lesson.step + 1) +
      " / " +
      chapter.steps.length +
      "</span>" +
      "</div>" +
      '<div class="dots">' +
      dots +
      "</div>";

    var body = renderStep(step, chapter);
    var footer = renderLessonFooter(step, chapter);

    app.innerHTML = head + body + footer + "</div>";
  }

  function renderStep(step, chapter) {
    if (step.type === "cover") {
      return (
        '<div class="lesson-card cover">' +
        '<p class="kicker">第 ' +
        (lesson.chapter + 1) +
        " 节</p>" +
        '<h1 class="lesson-h1">' +
        esc(step.title) +
        "</h1>" +
        '<p class="lead">' +
        esc(step.body) +
        "</p>" +
        (step.note ? '<p class="note">' + esc(step.note) + "</p>" : "") +
        "</div>"
      );
    }

    if (step.type === "read") {
      var bullets = step.bullets
        ? '<ul class="bullets">' +
          step.bullets
            .map(function (item) {
              return "<li>" + esc(item) + "</li>";
            })
            .join("") +
          "</ul>"
        : "";
      return (
        '<div class="lesson-card">' +
        '<h1 class="lesson-h1">' +
        esc(step.title) +
        "</h1>" +
        "<p>" +
        esc(step.body) +
        "</p>" +
        bullets +
        (step.note ? '<p class="note">' + esc(step.note) + "</p>" : "") +
        "</div>"
      );
    }

    if (step.type === "choice") {
      var selected = state.answers[step.id];
      var options = step.options
        .map(function (option, index) {
          var isSelected = selected === String(index);
          var feedback = isSelected
            ? '<span class="feedback ' +
              (option.good ? "good" : "warn") +
              '">' +
              esc(option.feedback) +
              "</span>"
            : "";
          return (
            '<button class="option' +
            (isSelected ? " selected" : "") +
            (isSelected && !option.good ? " warn" : "") +
            '" data-choice="' +
            step.id +
            '" data-opt="' +
            index +
            '">' +
            "<span>" +
            esc(option.text) +
            "</span>" +
            feedback +
            "</button>"
          );
        })
        .join("");
      return (
        '<div class="lesson-card">' +
        '<p class="summary-mark">选一个</p>' +
        '<h1 class="lesson-h1">' +
        esc(step.title) +
        "</h1>" +
        '<p class="muted">' +
        esc(step.prompt) +
        "</p>" +
        '<div class="options">' +
        options +
        "</div>" +
        "</div>"
      );
    }

    if (step.type === "reflect") {
      return (
        '<div class="lesson-card">' +
        '<p class="summary-mark">写下来</p>' +
        '<h1 class="lesson-h1">' +
        esc(step.title) +
        "</h1>" +
        '<p class="muted">' +
        esc(step.prompt) +
        "</p>" +
        '<textarea class="textarea" data-reflect="' +
        step.id +
        '" placeholder="' +
        esc(step.placeholder || "") +
        '">' + esc(state.reflections[step.id] || "") + "</textarea>" +
        '<p class="note">写不完整也没关系。保存会自动发生，只有你能看到。</p>' +
        "</div>"
      );
    }

    if (step.type === "checklist") {
      var items = step.items
        .map(function (item) {
          return (
            '<label class="option check-row">' +
            '<input type="checkbox" data-check="' +
            item.id +
            '"' +
            (state.checklist[item.id] ? " checked" : "") +
            ">" +
            "<span>" +
            esc(item.label) +
            "</span>" +
            "</label>"
          );
        })
        .join("");
      return (
        '<div class="lesson-card">' +
        '<p class="summary-mark">清点</p>' +
        '<h1 class="lesson-h1">' +
        esc(step.title) +
        "</h1>" +
        '<p class="muted">' +
        esc(step.prompt || "") +
        "</p>" +
        '<div class="options">' +
        items +
        "</div>" +
        "</div>"
      );
    }

    if (step.type === "summary") {
      var summaryBullets = step.bullets
        ? '<ul class="bullets">' +
          step.bullets
            .map(function (item) {
              return "<li>" + esc(item) + "</li>";
            })
            .join("") +
          "</ul>"
        : "";
      return (
        '<div class="lesson-card">' +
        '<p class="summary-mark">收束</p>' +
        '<h1 class="lesson-h1">' +
        esc(step.title) +
        "</h1>" +
        "<p>" +
        esc(step.body) +
        "</p>" +
        summaryBullets +
        "</div>"
      );
    }

    return '<div class="lesson-card"><p>未知步骤</p></div>';
  }

  function renderLessonFooter(step, chapter) {
    var prev =
      '<button class="btn btn-ghost" data-act="lesson-prev"' +
      (lesson.step === 0 ? " disabled" : "") +
      ">上一页</button>";
    var next = "";

    if (step.type === "summary") {
      var done = E.isChapterDone(state, chapter.id);
      if (!done) {
        next =
          '<button class="btn btn-primary" data-act="complete-chapter">完成这一节</button>';
      } else if (lesson.chapter >= CHAPTERS.length - 1) {
        next = '<button class="btn btn-primary" data-nav="home">回到首页</button>';
      } else {
        next =
          '<button class="btn btn-primary" data-act="next-chapter">进入下一节</button>';
      }
    } else {
      next = '<button class="btn btn-primary" data-act="lesson-next">继续</button>';
    }

    return '<div class="lesson-footer">' + prev + next + "</div>";
  }

  function renderCheckin() {
    var stage = checkin.stage;
    var last = state.checkins[0];
    var body = "";

    if (stage === "intro") {
      body =
        '<div class="card checkin-card">' +
        '<p class="stage-label">此刻 · 1 分钟</p>' +
        '<h1 class="checkin-question">先不急着改变</h1>' +
        '<p class="checkin-hint">三个问题：情绪、精力、你需要什么。没有正确答案。</p>' +
        '<p class="small muted">' +
        (last
          ? "上次 check-in：" + fmtDateTime(last.createdAt)
          : "这是你的第一次 check-in。" ) +
        "</p>" +
        '<button class="btn btn-primary" style="margin-top:16px" data-act="checkin-start">开始</button>' +
        "</div>";
    } else if (stage === "mood") {
      body =
        '<div class="card checkin-card">' +
        '<p class="stage-label">第 1 / 3 步</p>' +
        '<h1 class="checkin-question">此刻的情绪，大概在哪一格？</h1>' +
        '<p class="checkin-hint">不用分析原因，先选一个最接近的。</p>' +
        scalePicker("mood", checkin.mood, MOODS) +
        '<div class="scale-ends"><span>很低</span><span>很好</span></div>' +
        "</div>";
    } else if (stage === "energy") {
      body =
        '<div class="card checkin-card">' +
        '<p class="stage-label">第 2 / 3 步</p>' +
        '<h1 class="checkin-question">你的精力还剩多少？</h1>' +
        '<p class="checkin-hint">情绪和精力是两件事。累的时候也可以心情不错。</p>' +
        scalePicker("energy", checkin.energy, ENERGIES) +
        '<div class="scale-ends"><span>耗尽</span><span>很足</span></div>' +
        "</div>";
    } else if (stage === "need") {
      body =
        '<div class="card checkin-card">' +
        '<p class="stage-label">第 3 / 3 步</p>' +
        '<h1 class="checkin-question">你现在更需要什么？</h1>' +
        '<p class="checkin-hint">选一个最想要的，而不是最应该的。</p>' +
        '<div class="need-grid">' +
        NEEDS.map(function (need) {
          return (
            '<button class="need-chip' +
            (checkin.need === need.key ? " active" : "") +
            '" data-act="set-need" data-need="' +
            need.key +
            '">' +
            esc(need.label) +
            "</button>"
          );
        }).join("") +
        "</div>" +
        "</div>";
    } else if (stage === "action") {
      var need = needItem(checkin.need);
      body =
        '<div class="card checkin-card">' +
        '<p class="stage-label">可以做的下一步</p>' +
        '<h1 class="checkin-question">先照顾最小的地方</h1>' +
        '<div class="suggestion">' +
        esc(need ? need.suggestion : "给自己留一点余地。") +
        "</div>" +
        '<label class="field-label" for="checkin-note">想补一句吗（可选）</label>' +
        '<textarea class="textarea" id="checkin-note" data-checkin-note placeholder="例如：今天开会开到头疼；其实只是想有人听我说两句。">' + esc(checkin.note) + "</textarea>" +
        '<button class="btn btn-primary" data-act="save-checkin">记下这次状态</button>' +
        "</div>";
    } else if (stage === "done") {
      var doneNeed = needItem(checkin.need);
      body =
        '<div class="card checkin-card checkin-done">' +
        '<div class="done-mark">✓</div>' +
        '<h1 class="checkin-question">已经记下</h1>' +
        '<p class="checkin-hint">看见状态，本身就是一种照顾。</p>' +
        '<div class="checkin-summary">' +
        "<div><strong>" +
        (MOODS[checkin.mood - 1] || "—") +
        "</strong>情绪</div>" +
        "<div><strong>" +
        (ENERGIES[checkin.energy - 1] || "—") +
        "</strong>精力</div>" +
        "<div><strong>" +
        esc(doneNeed ? doneNeed.label : "—") +
        "</strong>需要</div>" +
        "</div>" +
        '<div class="suggestion" style="text-align:left">' +
        esc(doneNeed ? doneNeed.suggestion : "") +
        "</div>" +
        '<div class="done-actions">' +
        '<button class="btn btn-primary" data-nav="journal">写一条成长记录</button>' +
        '<button class="btn btn-ghost" data-act="checkin-restart">再 check-in 一次</button>' +
        "</div>" +
        "</div>";
    }

    app.innerHTML =
      '<section class="tool-page">' +
      '<h1 class="tool-title">此刻</h1>' +
      '<p class="lead">不是每天都要进步。有时候，先知道自己在哪里，就已经够了。</p>' +
      body +
      "</section>";
  }

  function scalePicker(field, selected, labels) {
    return (
      '<div class="scale-picker">' +
      labels
        .map(function (label, index) {
          var value = index + 1;
          return (
            '<button class="scale-btn' +
            (selected === value ? " active" : "") +
            '" data-act="set-' +
            field +
            '" data-value="' +
            value +
            '"><strong>' +
            value +
            "</strong>" +
            esc(label) +
            "</button>"
          );
        })
        .join("") +
      "</div>"
    );
  }

  function radarSvg(ratings) {
    var cx = 120;
    var cy = 112;
    var radius = 78;
    var count = AREAS.length;

    function point(index, ratio) {
      var angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
      return [
        cx + Math.cos(angle) * radius * ratio,
        cy + Math.sin(angle) * radius * ratio,
      ];
    }

    function polygon(ratio) {
      var pts = [];
      for (var i = 0; i < count; i += 1) {
        var p = point(i, ratio);
        pts.push(p[0].toFixed(1) + "," + p[1].toFixed(1));
      }
      return pts.join(" ");
    }

    var rings = "";
    for (var level = 1; level <= 5; level += 1) {
      rings +=
        '<polygon points="' +
        polygon(level / 5) +
        '" fill="none" stroke="#e4dbce" stroke-width="1"/>';
    }

    var axes = "";
    for (var i = 0; i < count; i += 1) {
      var end = point(i, 1);
      axes +=
        '<line x1="' +
        cx +
        '" y1="' +
        cy +
        '" x2="' +
        end[0].toFixed(1) +
        '" y2="' +
        end[1].toFixed(1) +
        '" stroke="#e9e1d6" stroke-width="1"/>';
    }

    var points = AREAS.map(function (area, index) {
      return point(index, (ratings[area.key] || 3) / 5);
    });
    var poly = points
      .map(function (p) {
        return p[0].toFixed(1) + "," + p[1].toFixed(1);
      })
      .join(" ");
    var dots = points
      .map(function (p) {
        return (
          '<circle cx="' +
          p[0].toFixed(1) +
          '" cy="' +
          p[1].toFixed(1) +
          '" r="3" fill="#8a5a44"/>'
        );
      })
      .join("");
    var labels = AREAS.map(function (area, index) {
      var p = point(index, 1.22);
      return (
        '<text x="' +
        p[0].toFixed(1) +
        '" y="' +
        p[1].toFixed(1) +
        '" text-anchor="middle" dominant-baseline="middle" font-size="10" fill="#766b61">' +
        esc(area.label) +
        "</text>"
      );
    }).join("");

    return (
      '<svg class="wheel-svg" viewBox="0 0 240 230" role="img" aria-label="成长轮雷达图">' +
      rings +
      axes +
      '<polygon points="' +
      poly +
      '" fill="rgba(138,90,68,0.18)" stroke="#8a5a44" stroke-width="2" stroke-linejoin="round"/>' +
      dots +
      labels +
      "</svg>"
    );
  }

  function wheelVisual() {
    return (
      '<div id="wheel-visual">' +
      radarSvg(state.wheel.current) +
      '<div class="wheel-avg">综合 <strong>' +
      E.wheelAverage(state.wheel.current) +
      "</strong> / 5</div>" +
      "</div>"
    );
  }

  function renderWheel() {
    var history = state.wheel.history;
    var historyHtml = history.length
      ? history
          .slice(0, 6)
          .map(function (snapshot) {
            var bars = AREAS.map(function (area) {
              var value = snapshot.ratings[area.key];
              return (
                '<i style="background:rgba(138,90,68,' +
                (0.14 + value * 0.16).toFixed(2) +
                ')"></i>'
              );
            }).join("");
            return (
              '<div class="snapshot-item">' +
              "<div><strong>" +
              fmtDate(snapshot.createdAt) +
              "</strong><br><span>综合 " +
              E.wheelAverage(snapshot.ratings) +
              " / 5</span></div>" +
              '<span>已保存</span>' +
              '<div class="snapshot-bars">' +
              bars +
              "</div>" +
              "</div>"
            );
          })
          .join("")
      : '<div class="empty-soft">还没有保存过评分。调整滑杆后，点下面的按钮留下这一次。</div>';

    var sliders = AREAS.map(function (area) {
      var value = state.wheel.current[area.key];
      return (
        '<div class="wheel-row">' +
        "<label>" +
        esc(area.label) +
        "</label>" +
        '<input type="range" min="1" max="5" step="1" value="' +
        value +
        '" data-wheel="' +
        area.key +
        '" aria-label="' +
        esc(area.label) +
        '满意度">' +
        "<output>" +
        value +
        "</output>" +
        "</div>"
      );
    }).join("");

    var focusChips = AREAS.map(function (area) {
      return (
        '<button class="chip' +
        (state.wheel.focus === area.key ? " active" : "") +
        '" data-act="set-focus" data-area="' +
        area.key +
        '">' +
        esc(area.label) +
        "</button>"
      );
    }).join("");

    app.innerHTML =
      '<section class="tool-page">' +
      '<h1 class="tool-title">成长轮</h1>' +
      '<p class="lead">1 分代表很不满意，5 分代表目前挺好。不是比赛，只是帮你看见生活的八个面。</p>' +
      '<div class="card wheel-wrap">' +
      wheelVisual() +
      "</div>" +
      '<div class="card">' +
      '<div class="section-head" style="padding:0 0 8px"><h2>调整评分</h2><span>凭直觉</span></div>' +
      '<div class="wheel-list">' +
      sliders +
      "</div>" +
      '<button class="btn btn-primary" style="margin-top:18px" data-act="save-wheel">保存这次评分</button>' +
      '<p class="small muted center" style="margin-top:10px">保存后会留下一个时间点，方便以后对照。</p>' +
      "</div>" +
      '<div class="card focus-card">' +
      '<div class="section-head" style="padding:0 0 4px"><h2>这周重点照顾</h2><span>只选一个</span></div>' +
      '<p class="small muted">不是其他面不重要，而是先给一个面多一点注意力。</p>' +
      '<div class="chips">' +
      focusChips +
      "</div>" +
      (state.wheel.focus
        ? '<p class="small" style="margin-top:10px">本周重点：<strong style="color:var(--green-dark)">' +
          esc(areaLabel(state.wheel.focus)) +
          "</strong>。可以把它写进计划页的最小动作。</p>"
        : "") +
      "</div>" +
      '<div class="card">' +
      '<div class="section-head" style="padding:0 0 10px"><h2>过去的评分</h2><span>最多保留 24 次</span></div>' +
      '<div class="snapshot-list">' +
      historyHtml +
      "</div>" +
      "</div>" +
      "</section>";
  }

  function renderJournal() {
    var total = state.journal.length;
    var thisWeek = weekCount(state.journal);
    var entries = state.journal
      .slice(0, 30)
      .map(function (item) {
        var lines = "";
        if (item.feeling)
          lines +=
            '<p class="journal-line"><b>注意到</b>：' + esc(item.feeling) + "</p>";
        if (item.need)
          lines += '<p class="journal-line"><b>需要</b>：' + esc(item.need) + "</p>";
        if (item.next)
          lines += '<p class="journal-line"><b>下次</b>：' + esc(item.next) + "</p>";
        return (
          '<div class="card journal-entry">' +
          "<h3>" +
          esc(item.event) +
          "</h3>" +
          '<p class="journal-meta">' +
          fmtDateTime(item.createdAt) +
          "</p>" +
          lines +
          '<div class="journal-delete"><button class="link-btn danger" data-act="del-journal" data-id="' +
          esc(item.id) +
          '">删除这条</button></div>' +
          "</div>"
        );
      })
      .join("");

    app.innerHTML =
      '<section class="page-head">' +
      "<h1>成长记录</h1>" +
      '<p class="lead">不用每天写。发生了一点值得记住的事，或者你看见了一个模式，就记三行。</p>' +
      "</section>" +
      '<div class="stats">' +
      '<div class="stat"><strong>' +
      total +
      "</strong><span>全部记录</span></div>" +
      '<div class="stat"><strong>' +
      thisWeek +
      "</strong><span>最近 7 天</span></div>" +
      '<div class="stat"><strong>' +
      state.checkins.length +
      "</strong><span>次 check-in</span></div>" +
      "</div>" +
      '<div class="card journal-form">' +
      '<label class="field-label">发生了什么</label>' +
      '<textarea class="textarea" data-journal="event" placeholder="只写事实：今天下午被临时加了一个任务。">' + esc(journalDraft.event) + "</textarea>" +
      '<label class="field-label">我注意到什么</label>' +
      '<textarea class="textarea" data-journal="feeling" placeholder="情绪、身体、条件：烦躁，肩膀紧，午饭也没吃。">' + esc(journalDraft.feeling) + "</textarea>" +
      '<label class="field-label">我在意/需要什么</label>' +
      '<textarea class="textarea" data-journal="need" placeholder="例如：需要一点掌控感；需要把界限说清楚。">' + esc(journalDraft.need) + "</textarea>" +
      '<label class="field-label">下次试什么</label>' +
      '<textarea class="textarea" data-journal="next" placeholder="只改一个地方：下次先问清楚截止时间，再答应。">' + esc(journalDraft.next) + "</textarea>" +
      '<button class="btn btn-primary" style="margin-top:12px" data-act="save-journal">保存记录</button>' +
      "</div>" +
      '<div class="section">' +
      '<div class="section-head"><h2>写过的</h2><span>' +
      total +
      " 条</span></div>" +
      '<div class="log-list">' +
      (entries || '<div class="empty-soft">还没有记录。第一条不需要写得很好。</div>') +
      "</div>" +
      "</div>";
  }

  function renderPlan() {
    var plan = state.plan;
    var reviewChips = ["weekly", "monthly", "none"]
      .map(function (key) {
        return (
          '<button class="chip' +
          (plan.review === key ? " active" : "") +
          '" data-act="set-review" data-review="' +
          key +
          '">' +
          REVIEW_LABELS[key] +
          "</button>"
        );
      })
      .join("");

    var focus = areaLabel(state.wheel.focus);
    var preview = E.planText(plan);

    app.innerHTML =
      '<section class="page-head">' +
      "<h1>4 周计划</h1>" +
      '<p class="lead">用 WOOP 把愿望落到障碍上：想结果，也想最可能挡住你的东西，然后提前写好回应。</p>' +
      "</section>" +
      (focus
        ? '<div class="note-card" style="margin:0 0 14px">成长轮的本周重点是 <strong>' +
          esc(focus) +
          "</strong>。如果愿意，可以让下面的计划围着它转。</div>"
        : "") +
      '<div class="card plan-form">' +
      '<label class="field-label">Wish · 我想在接下来 4 周</label>' +
      '<textarea class="textarea" data-plan="wish" placeholder="例如：把入睡时间从 1 点慢慢提前到 12 点。">' + esc(plan.wish) + "</textarea>" +
      '<label class="field-label">Outcome · 顺利的话，我会看到</label>' +
      '<textarea class="textarea" data-plan="outcome" placeholder="例如：早上起来没那么困难，白天不需要靠咖啡硬撑。">' + esc(plan.outcome) + "</textarea>" +
      '<label class="field-label">Obstacle · 最可能挡住我的是</label>' +
      '<textarea class="textarea" data-plan="obstacle" placeholder="例如：晚上刷手机停不下来；加班后想补偿自己。">' + esc(plan.obstacle) + "</textarea>" +
      '<label class="field-label">Plan · 如果遇到它，我就</label>' +
      '<textarea class="textarea" data-plan="ifThen" placeholder="例如：如果 11 点半还在刷手机，我就把手机放到客厅充电。">' + esc(plan.ifThen) + "</textarea>" +
      '<label class="field-label">Minimum · 状态最差时，我也只做</label>' +
      '<textarea class="textarea" data-plan="minimum" placeholder="例如：12 点半前关灯，哪怕还没洗漱完。">' + esc(plan.minimum) + "</textarea>" +
      '<label class="field-label">复盘节奏</label>' +
      '<div class="chips review-chips">' +
      reviewChips +
      "</div>" +
      '<label class="field-label">支持者 / 资源（可选）</label>' +
      '<input class="input" data-plan="support" value="' +
      esc(plan.support) +
      '" placeholder="例如：每周日和阿哲对一下进度">' +
      "</div>" +
      '<div class="card dark-preview plan-preview">' +
      '<div class="preview-head"><span>计划预览</span><span>只存在本机</span></div>' +
      '<pre id="plan-preview">' +
      esc(preview) +
      "</pre>" +
      "</div>" +
      '<div class="data-actions">' +
      '<button class="btn btn-ghost" data-act="export">导出备份</button>' +
      '<button class="btn btn-ghost" data-act="import">导入备份</button>' +
      "</div>" +
      '<input type="file" id="import-file" accept="application/json,.json" hidden>' +
      '<button class="link-btn danger block" data-act="clear">清空本机全部数据</button>' +
      '<p class="small muted center" style="margin-top:12px">导出文件包含你的反思、记录与状态，属于敏感个人数据，请只保存在自己信任的位置。</p>';
  }

  function renderAbout() {
    app.innerHTML =
      '<section class="page-head">' +
      "<h1>关于这套练习</h1>" +
      '<p class="lead">它不是一套“正确人生”的标准答案，而是把一些有研究支持的成长方法，做成你可以反复使用的工具。</p>' +
      "</section>" +
      '<div class="card principles">' +
      '<div class="principle"><span>01</span><div><h2>不诊断，不审判</h2><p>这里不给你贴标签，也不把状态差说成意志力失败。你看到的是可调整的行为和条件。</p></div></div>' +
      '<div class="principle"><span>02</span><div><h2>小行动优先</h2><p>不追求一次性改造人生。先做一个足够小、状态差时也能完成的动作。</p></div></div>' +
      '<div class="principle"><span>03</span><div><h2>尊重自主</h2><p>目标最好来自你真正在意的东西，而不是别人的期待。你可以随时调整方向。</p></div></div>' +
      '<div class="principle"><span>04</span><div><h2>允许波动</h2><p>成长是非线性的。中断、平台期和旧模式回来，都不等于前功尽弃。</p></div></div>' +
      "</div>" +
      '<div class="card" style="margin-top:14px">' +
      '<div class="section-head" style="padding:0 0 8px"><h2>它不是</h2><span>边界</span></div>' +
      '<ul class="bullets">' +
      "<li>不是心理治疗、诊断或医疗建议，也不能替代专业帮助。</li>" +
      "<li>不承诺“21 天改变人生”或某种确定结果。</li>" +
      "<li>不收集、不上传你的任何记录；数据只在本机浏览器里。</li>" +
      "<li>如果你持续情绪低落、失眠、失去兴趣，或出现伤害自己的念头，请尽快联系可信任的人或当地专业心理/医疗资源。</li>" +
      "</ul>" +
      "</div>" +
      '<div class="card references" style="margin-top:14px">' +
      '<div class="section-head" style="padding:0 0 8px"><h2>方法参考</h2><span>非 exhaustive</span></div>' +
      "<ol>" +
      "<li>Deci, E. L., &amp; Ryan, R. M. (2000). The “what” and “why” of goal pursuits. <i>Psychological Inquiry</i>.</li>" +
      "<li>Oettingen, G. (2012). Future thought and behaviour change. <i>European Review of Social Psychology</i>.</li>" +
      "<li>Gollwitzer, P. M., &amp; Sheeran, P. (2006). Implementation intentions and goal achievement. <i>Advances in Experimental Social Psychology</i>.</li>" +
      "<li>Neff, K. D. (2003). Self-compassion: An alternative conceptualization of a healthy attitude toward oneself. <i>Self and Identity</i>.</li>" +
      "<li>Ryff, C. D. (1989). Happiness is everything, or is it? <i>Journal of Personality and Social Psychology</i>.</li>" +
      "</ol>" +
      "</div>" +
      '<button class="btn btn-ghost" style="margin-top:16px" data-nav="home">回到首页</button>';
  }

  function render() {
    var route = currentRoute();
    if (
      ["home", "lesson", "checkin", "wheel", "journal", "plan", "about"].indexOf(
        route
      ) < 0
    ) {
      location.hash = "#/home";
      return;
    }

    document.querySelectorAll(".bottom-nav button").forEach(function (button) {
      button.classList.toggle("active", button.dataset.nav === route);
    });

    if (route === "home") renderHome();
    else if (route === "lesson") renderLesson();
    else if (route === "checkin") renderCheckin();
    else if (route === "wheel") renderWheel();
    else if (route === "journal") renderJournal();
    else if (route === "plan") renderPlan();
    else if (route === "about") renderAbout();
  }

  function resetCheckin() {
    checkin = { stage: "intro", mood: 0, energy: 0, need: "", note: "" };
  }

  function openChapter(index) {
    if (index < 0 || index >= CHAPTERS.length) return;
    if (!E.isChapterUnlocked(state, CHAPTERS, index)) {
      toast("完成上一节后解锁");
      return;
    }
    var next = { chapter: index, step: 0 };
    if (currentRoute() === "lesson") {
      lesson = next;
      render();
    } else {
      pendingLesson = next;
      go("lesson");
    }
  }

  function onRouteChange() {
    var route = currentRoute();
    if (route === "lesson" && lastRoute !== "lesson") {
      if (pendingLesson) {
        lesson = pendingLesson;
        pendingLesson = null;
      } else {
        lesson = { chapter: E.firstIncomplete(state, CHAPTERS), step: 0 };
      }
    }
    if (route === "checkin" && lastRoute !== "checkin") resetCheckin();
    if (route === "journal" && lastRoute !== "journal") {
      journalDraft = { event: "", feeling: "", need: "", next: "" };
    }
    lastRoute = route;
    render();
  }

  function completeChapter() {
    var chapter = CHAPTERS[lesson.chapter];
    E.completeChapter(state, chapter.id);
    save();
    toast("第 " + (lesson.chapter + 1) + " 节完成");
    render();
  }

  function exportBackup() {
    var d = new Date();
    var name =
      "growth-backup-" +
      d.getFullYear() +
      "-" +
      pad(d.getMonth() + 1) +
      "-" +
      pad(d.getDate()) +
      ".json";
    var blob = new Blob([E.exportState(state)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    toast("已导出备份");
  }

  function importBackup(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var next = E.validateImport(String(reader.result || ""));
        state = next;
        save();
        journalDraft = { event: "", feeling: "", need: "", next: "" };
        resetCheckin();
        toast("已导入备份");
        render();
      } catch (err) {
        toast(err.message || "导入失败");
      }
    };
    reader.onerror = function () {
      toast("读取文件失败");
    };
    reader.readAsText(file);
  }

  function updatePlanPreview() {
    var preview = document.getElementById("plan-preview");
    if (preview) preview.textContent = E.planText(state.plan);
  }

  function updateWheelVisual() {
    var holder = document.getElementById("wheel-visual");
    if (holder) holder.outerHTML = wheelVisual();
  }

  document.addEventListener("click", function (event) {
    var nav = event.target.closest("[data-nav]");
    if (nav) {
      event.preventDefault();
      go(nav.dataset.nav);
      return;
    }

    var chapter = event.target.closest("[data-index]");
    if (chapter && !chapter.disabled) {
      openChapter(Number(chapter.dataset.index));
      return;
    }

    var choice = event.target.closest("[data-choice]");
    if (choice) {
      E.setAnswer(state, choice.dataset.choice, choice.dataset.opt);
      save();
      render();
      return;
    }

    var action = event.target.closest("[data-act]");
    if (!action) return;
    var act = action.dataset.act;

    if (act === "lesson-next") {
      lesson.step += 1;
      render();
    } else if (act === "lesson-prev") {
      lesson.step = Math.max(0, lesson.step - 1);
      render();
    } else if (act === "complete-chapter") {
      completeChapter();
    } else if (act === "next-chapter") {
      openChapter(lesson.chapter + 1);
    } else if (act === "checkin-start") {
      checkin.stage = "mood";
      render();
    } else if (act === "set-mood") {
      checkin.mood = Number(action.dataset.value);
      checkin.stage = "energy";
      render();
    } else if (act === "set-energy") {
      checkin.energy = Number(action.dataset.value);
      checkin.stage = "need";
      render();
    } else if (act === "set-need") {
      checkin.need = action.dataset.need;
      checkin.stage = "action";
      render();
    } else if (act === "save-checkin") {
      if (!checkin.mood || !checkin.energy || !checkin.need) {
        toast("还差一点信息");
        return;
      }
      E.addCheckin(state, checkin);
      save();
      checkin.stage = "done";
      render();
    } else if (act === "checkin-restart") {
      resetCheckin();
      checkin.stage = "mood";
      render();
    } else if (act === "save-wheel") {
      E.saveWheelSnapshot(state);
      save();
      toast("已保存这次评分");
      render();
    } else if (act === "set-focus") {
      E.setWheelFocus(
        state,
        state.wheel.focus === action.dataset.area ? "" : action.dataset.area
      );
      save();
      render();
    } else if (act === "set-review") {
      state.plan.review = action.dataset.review;
      save();
      render();
      updatePlanPreview();
    } else if (act === "save-journal") {
      if (!journalDraft.event.trim()) {
        toast("先写一句发生了什么");
        return;
      }
      E.addJournal(state, journalDraft);
      save();
      journalDraft = { event: "", feeling: "", need: "", next: "" };
      toast("记录已保存");
      render();
    } else if (act === "del-journal") {
      if (!window.confirm("删除这条记录？此操作不可撤销。")) return;
      E.deleteJournal(state, action.dataset.id);
      save();
      render();
      toast("已删除");
    } else if (act === "export") {
      exportBackup();
    } else if (act === "import") {
      var input = document.getElementById("import-file");
      if (input) input.click();
    } else if (act === "clear") {
      if (
        !window.confirm(
          "确定清空这台设备上的全部课程进度、check-in、成长轮、记录和计划吗？此操作不可撤销。"
        )
      ) {
        return;
      }
      state = E.createState();
      save();
      journalDraft = { event: "", feeling: "", need: "", next: "" };
      resetCheckin();
      go("home");
      toast("已清空本机数据");
    }
  });

  document.addEventListener("input", function (event) {
    var target = event.target;

    if (target.dataset.reflect) {
      E.setReflection(state, target.dataset.reflect, target.value);
      save();
      return;
    }

    if (target.dataset.plan) {
      state.plan[target.dataset.plan] = target.value;
      save();
      updatePlanPreview();
      return;
    }

    if (target.dataset.journal) {
      journalDraft[target.dataset.journal] = target.value;
      return;
    }

    if (target.id === "checkin-note") {
      checkin.note = target.value;
      return;
    }

    if (target.dataset.wheel) {
      E.setWheel(state, target.dataset.wheel, target.value);
      save();
      updateWheelVisual();
      var output = target.parentNode.querySelector("output");
      if (output) output.textContent = target.value;
    }
  });

  document.addEventListener("change", function (event) {
    var target = event.target;

    if (target.dataset.check) {
      E.setChecklist(state, target.dataset.check, target.checked);
      save();
      return;
    }

    if (target.id === "import-file") {
      importBackup(target.files && target.files[0]);
      target.value = "";
    }
  });

  window.addEventListener("hashchange", onRouteChange);

  if (!location.hash) {
    location.replace("#/home");
  }
  lastRoute = "";
  onRouteChange();
})();
