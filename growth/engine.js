(function () {
  "use strict";

  var VERSION = 1;
  var WHEEL_KEYS = [
    "health",
    "relationships",
    "work",
    "money",
    "growth",
    "leisure",
    "environment",
    "meaning",
  ];
  var REVIEWS = ["weekly", "monthly", "none"];

  function clamp(n, min, max, fallback) {
    var v = Number(n);
    if (!isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, Math.round(v)));
  }

  function text(v) {
    return typeof v === "string" ? v : "";
  }

  function defaultWheel() {
    var current = {};
    WHEEL_KEYS.forEach(function (key) {
      current[key] = 3;
    });
    return current;
  }

  function createState() {
    return {
      version: VERSION,
      createdAt: Math.floor(Date.now() / 1000),
      completed: [],
      answers: {},
      reflections: {},
      checklist: {},
      plan: {
        wish: "",
        outcome: "",
        obstacle: "",
        ifThen: "",
        minimum: "",
        review: "weekly",
        support: "",
      },
      checkins: [],
      wheel: {
        current: defaultWheel(),
        focus: "",
        history: [],
      },
      journal: [],
    };
  }

  function normalizeWheel(raw) {
    raw = raw && typeof raw === "object" ? raw : {};
    var current = defaultWheel();
    var src = raw.current && typeof raw.current === "object" ? raw.current : {};
    WHEEL_KEYS.forEach(function (key) {
      current[key] = clamp(src[key], 1, 5, 3);
    });
    var history = Array.isArray(raw.history) ? raw.history : [];
    return {
      current: current,
      focus: WHEEL_KEYS.indexOf(raw.focus) >= 0 ? raw.focus : "",
      history: history
        .map(function (item) {
          if (!item || typeof item !== "object") return null;
          var ratings = {};
          WHEEL_KEYS.forEach(function (key) {
            var source =
              item.ratings && typeof item.ratings === "object"
                ? item.ratings
                : item;
            ratings[key] = clamp(source[key], 1, 5, 3);
          });
          return {
            id: String(item.id || item.createdAt || ""),
            createdAt: Number(item.createdAt) || 0,
            ratings: ratings,
          };
        })
        .filter(function (item) {
          return item && item.createdAt;
        })
        .slice(0, 24),
    };
  }

  function normalizeCheckin(item) {
    if (!item || typeof item !== "object") return null;
    var createdAt = Number(item.createdAt) || 0;
    if (!createdAt) return null;
    return {
      id: String(item.id || createdAt),
      createdAt: createdAt,
      mood: clamp(item.mood, 1, 5, 3),
      energy: clamp(item.energy, 1, 5, 3),
      need: text(item.need),
      note: text(item.note),
    };
  }

  function normalizeJournal(item) {
    if (!item || typeof item !== "object") return null;
    var createdAt = Number(item.createdAt) || 0;
    if (!createdAt) return null;
    return {
      id: String(item.id || createdAt),
      createdAt: createdAt,
      event: text(item.event),
      feeling: text(item.feeling),
      need: text(item.need),
      next: text(item.next),
    };
  }

  function normalizeState(raw) {
    var base = createState();
    if (!raw || typeof raw !== "object") return base;

    var completed = Array.isArray(raw.completed) ? raw.completed : [];
    base.completed = completed.filter(function (id, index) {
      return typeof id === "string" && completed.indexOf(id) === index;
    });

    ["answers", "reflections"].forEach(function (field) {
      var source = raw[field] && typeof raw[field] === "object" ? raw[field] : {};
      Object.keys(source).forEach(function (key) {
        if (typeof source[key] === "string") base[field][key] = source[key];
      });
    });

    var checklist = raw.checklist && typeof raw.checklist === "object" ? raw.checklist : {};
    Object.keys(checklist).forEach(function (key) {
      base.checklist[key] = Boolean(checklist[key]);
    });

    if (raw.plan && typeof raw.plan === "object") {
      ["wish", "outcome", "obstacle", "ifThen", "minimum", "support"].forEach(
        function (key) {
          base.plan[key] = text(raw.plan[key]);
        }
      );
      base.plan.review =
        REVIEWS.indexOf(raw.plan.review) >= 0 ? raw.plan.review : "weekly";
    }

    var checkins = Array.isArray(raw.checkins) ? raw.checkins : [];
    base.checkins = checkins
      .map(normalizeCheckin)
      .filter(Boolean)
      .sort(function (a, b) {
        return b.createdAt - a.createdAt;
      })
      .slice(0, 200);

    var journal = Array.isArray(raw.journal) ? raw.journal : [];
    base.journal = journal
      .map(normalizeJournal)
      .filter(Boolean)
      .sort(function (a, b) {
        return b.createdAt - a.createdAt;
      })
      .slice(0, 200);

    base.wheel = normalizeWheel(raw.wheel);
    base.createdAt = Number(raw.createdAt) || base.createdAt;
    return base;
  }

  function isChapterDone(state, id) {
    return state.completed.indexOf(id) >= 0;
  }

  function isChapterUnlocked(state, chapters, index) {
    if (index <= 0) return true;
    return isChapterDone(state, chapters[index - 1].id);
  }

  function firstIncomplete(state, chapters) {
    for (var i = 0; i < chapters.length; i += 1) {
      if (!isChapterDone(state, chapters[i].id)) return i;
    }
    return chapters.length - 1;
  }

  function progress(state, chapters) {
    var done = chapters.filter(function (chapter) {
      return isChapterDone(state, chapter.id);
    }).length;
    return {
      done: done,
      total: chapters.length,
      percent: chapters.length ? Math.round((done / chapters.length) * 100) : 0,
    };
  }

  function setAnswer(state, id, value) {
    if (typeof value === "string") state.answers[id] = value;
  }

  function setReflection(state, id, value) {
    state.reflections[id] = text(value);
  }

  function setChecklist(state, id, value) {
    state.checklist[id] = Boolean(value);
  }

  function completeChapter(state, id) {
    if (state.completed.indexOf(id) < 0) state.completed.push(id);
  }

  function addCheckin(state, data, now) {
    var stamp = Number(now) || Math.floor(Date.now() / 1000);
    var entry = normalizeCheckin({
      id: String(stamp) + "-" + Math.random().toString(36).slice(2, 7),
      createdAt: stamp,
      mood: data.mood,
      energy: data.energy,
      need: data.need,
      note: data.note,
    });
    if (!entry) return null;
    state.checkins.unshift(entry);
    state.checkins = state.checkins.slice(0, 200);
    return entry;
  }

  function addJournal(state, data, now) {
    var stamp = Number(now) || Math.floor(Date.now() / 1000);
    var entry = normalizeJournal({
      id: String(stamp) + "-" + Math.random().toString(36).slice(2, 7),
      createdAt: stamp,
      event: data.event,
      feeling: data.feeling,
      need: data.need,
      next: data.next,
    });
    if (!entry) return null;
    state.journal.unshift(entry);
    state.journal = state.journal.slice(0, 200);
    return entry;
  }

  function deleteJournal(state, id) {
    state.journal = state.journal.filter(function (item) {
      return item.id !== id;
    });
  }

  function setWheel(state, key, value) {
    if (WHEEL_KEYS.indexOf(key) < 0) return;
    state.wheel.current[key] = clamp(value, 1, 5, 3);
  }

  function setWheelFocus(state, key) {
    state.wheel.focus = WHEEL_KEYS.indexOf(key) >= 0 ? key : "";
  }

  function wheelAverage(ratings) {
    var total = 0;
    WHEEL_KEYS.forEach(function (key) {
      total += clamp(ratings[key], 1, 5, 3);
    });
    return Math.round((total / WHEEL_KEYS.length) * 10) / 10;
  }

  function saveWheelSnapshot(state, now) {
    var stamp = Number(now) || Math.floor(Date.now() / 1000);
    var ratings = {};
    WHEEL_KEYS.forEach(function (key) {
      ratings[key] = state.wheel.current[key];
    });
    var snapshot = {
      id: String(stamp) + "-" + Math.random().toString(36).slice(2, 7),
      createdAt: stamp,
      ratings: ratings,
    };
    state.wheel.history.unshift(snapshot);
    state.wheel.history = state.wheel.history.slice(0, 24);
    return snapshot;
  }

  function planText(plan) {
    plan = plan || {};
    var reviewMap = {
      weekly: "每周复盘一次",
      monthly: "每月复盘一次",
      none: "暂不设固定复盘",
    };
    var lines = [];
    lines.push("我想在接下来 4 周：" + (plan.wish || "________"));
    lines.push("如果推进顺利，我会看到：" + (plan.outcome || "________"));
    lines.push("最可能挡住我的是：" + (plan.obstacle || "________"));
    lines.push("如果遇到它，我就：" + (plan.ifThen || "________"));
    lines.push("状态最差时，我也只做：" + (plan.minimum || "________"));
    lines.push("复盘节奏：" + (reviewMap[plan.review] || reviewMap.weekly));
    if (plan.support) lines.push("可以帮我的人/资源：" + plan.support);
    return lines.join("\n");
  }

  function exportState(state) {
    return JSON.stringify(state, null, 2);
  }

  function validateImport(raw) {
    if (typeof raw === "string") {
      try {
        raw = JSON.parse(raw);
      } catch (err) {
        throw new Error("文件不是有效的 JSON");
      }
    }
    if (!raw || typeof raw !== "object") throw new Error("数据格式不正确");
    if (Number(raw.version) !== VERSION) throw new Error("数据版本不匹配");
    return normalizeState(raw);
  }

  window.GrowthEngine = {
    VERSION: VERSION,
    WHEEL_KEYS: WHEEL_KEYS,
    createState: createState,
    normalizeState: normalizeState,
    isChapterDone: isChapterDone,
    isChapterUnlocked: isChapterUnlocked,
    firstIncomplete: firstIncomplete,
    progress: progress,
    setAnswer: setAnswer,
    setReflection: setReflection,
    setChecklist: setChecklist,
    completeChapter: completeChapter,
    addCheckin: addCheckin,
    addJournal: addJournal,
    deleteJournal: deleteJournal,
    setWheel: setWheel,
    setWheelFocus: setWheelFocus,
    wheelAverage: wheelAverage,
    saveWheelSnapshot: saveWheelSnapshot,
    planText: planText,
    exportState: exportState,
    validateImport: validateImport,
  };
})();
