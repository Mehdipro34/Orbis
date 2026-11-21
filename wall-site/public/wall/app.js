(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const stage = $("stage");
  const world = $("world");
  const cardsLayer = $("cardsLayer");
  const input = $("thoughtInput");
  const form = $("thoughtForm");
  const typeTabs = [...document.querySelectorAll(".type-tab")];
  const clientStorageKey = "orbis_wall_client_id";
  const localCooldownKey = "orbis_wall_last_post";
  const votedKey = "orbis_wall_voted";
  const BOARD_WIDTH = 2800;
  const BASE_Y = 560;
  const DEMO_POSTS = [
    { id: "sample-01", text: "Идея: маленькая библиотека, в которой можно бесплатно обмениваться книгами и историями.", type: "idea", tag: "книги", boosts: 18, example: true },
    { id: "sample-02", text: "Хочу научиться свободно говорить на трёх языках и однажды путешествовать без маршрута.", type: "goal", tag: "языки", boosts: 26, example: true },
    { id: "sample-03", text: "Мечтаю создать компанию, которая сделает образование доступнее для каждого.", type: "goal", tag: "образование", boosts: 34, example: true },
    { id: "sample-04", text: "Идея: мобильная кофейня на колёсах с видом на море и хорошей музыкой.", type: "idea", tag: "бизнес", boosts: 21, example: true },
    { id: "sample-05", text: "Хочу купить собственный дом с большим окном, мастерской и садом.", type: "buy", tag: "дом", boosts: 12, example: true },
    { id: "sample-06", text: "Цель — собрать команду и сделать полезное приложение для своего города.", type: "goal", tag: "стартап", boosts: 29, example: true },
    { id: "sample-07", text: "Идея: посадить по дереву за каждую важную победу в жизни.", type: "idea", tag: "экология", boosts: 41, example: true },
    { id: "sample-08", text: "Хочу однажды увидеть северное сияние и провести ночь под открытым небом.", type: "buy", tag: "путешествия", boosts: 17, example: true }
  ];

  const state = {
    posts: [],
    words: [],
    selectedType: "idea",
    filter: "",
    x: 0,
    y: 0,
    zoom: 0.78,
    dragging: false,
    pointer: null,
    lastPoint: null,
    velocityX: 0,
    velocityY: 0,
    raf: 0,
    pointers: new Map(),
    pinchStart: null,
    pendingBoosts: new Set(),
    voted: new Set(loadJson(votedKey, [])),
    toastTimer: 0,
    loaded: false
  };

  function loadJson(key, fallback) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "null");
      return value === null ? fallback : value;
    } catch { return fallback; }
  }

  function saveJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }

  function clientId() {
    let value = "";
    try { value = localStorage.getItem(clientStorageKey) || ""; } catch {}
    if (value) return value;
    if (window.crypto && typeof crypto.randomUUID === "function") value = crypto.randomUUID();
    else {
      const bytes = new Uint8Array(24);
      if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      value = [...bytes].map((x) => x.toString(16).padStart(2, "0")).join("");
    }
    try { localStorage.setItem(clientStorageKey, value); } catch {}
    return value;
  }

  function labelFor(type) {
    if (type === "goal") return { title: "ЦЕЛЬ / МЕЧТА", icon: "◎", css: "goal" };
    if (type === "buy") return { title: "ХОЧУ КУПИТЬ", icon: "◇", css: "buy" };
    return { title: "ИДЕЯ", icon: "✳", css: "idea" };
  }

  function dateLabel(value) {
    if (!value) return "только что";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "только что";
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short" }).format(date);
  }

  function positionFor(index) {
    const col = index % 5;
    const row = Math.floor(index / 5);
    const jitterX = ((index * 31) % 37) - 18;
    const jitterY = ((index * 19) % 43) - 21;
    return {
      x: BOARD_WIDTH / 2 - 900 + col * 420 + jitterX,
      y: BASE_Y + row * 280 + jitterY
    };
  }

  function applyTransform() {
    world.style.transform = "translate3d(" + state.x + "px," + state.y + "px,0) scale(" + state.zoom + ")";
    $("zoomValue").textContent = Math.round(state.zoom * 100) + "%";
  }

  function centerView() {
    const bounds = stage.getBoundingClientRect();
    state.x = bounds.width / 2 - (BOARD_WIDTH / 2) * state.zoom;
    state.y = bounds.height / 2 - BASE_Y * state.zoom;
    applyTransform();
  }

  function setZoom(next) {
    const before = state.zoom;
    state.zoom = Math.max(.38, Math.min(1.45, next));
    const rect = stage.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const ratio = state.zoom / before;
    state.x = cx - (cx - state.x) * ratio;
    state.y = cy - (cy - state.y) * ratio;
    applyTransform();
  }

  function typeTab(type) {
    state.selectedType = type;
    typeTabs.forEach((tab) => {
      const active = tab.dataset.type === type;
      tab.classList.toggle("selected", active);
      tab.setAttribute("aria-pressed", String(active));
    });
  }

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function status(text, mode) {
    const el = $("cacheStatus");
    el.classList.remove("ready", "error");
    if (mode) el.classList.add(mode);
    el.lastChild.textContent = " " + text;
  }

  function updateCounts() {
    const total = state.loaded ? state.posts.length : 0;
    $("thoughtCount").textContent = String(total);
  }

  function cardElement(post, index) {
    const info = labelFor(post.type);
    const pos = positionFor(index);
    const card = document.createElement("article");
    card.className = "wall-card kind-" + info.css;
    card.dataset.id = String(post.id);
    card.dataset.search = (String(post.text) + " " + String(post.tag || "")).toLocaleLowerCase("ru-RU");
    card.style.left = pos.x + "px";
    card.style.top = pos.y + "px";
    card.style.setProperty("--delay", ((index % 9) * -.61) + "s");

    const top = document.createElement("div");
    top.className = "card-top";
    const kind = document.createElement("span");
    kind.className = "card-kind";
    const icon = document.createElement("span");
    icon.textContent = info.icon;
    kind.append(icon, document.createTextNode(info.title));
    const note = document.createElement("span");
    note.className = "card-example";
    note.textContent = post.example ? "ПРИМЕР" : dateLabel(post.createdAt);
    top.append(kind, note);

    const text = document.createElement("div");
    text.className = "card-text";
    text.textContent = String(post.text || "");

    const bottom = document.createElement("div");
    bottom.className = "card-bottom";
    const tag = document.createElement("span");
    tag.className = "card-tag";
    tag.textContent = "#" + String(post.tag || "мысль").replace(/^#/, "");
    const boost = document.createElement("button");
    boost.className = "boost-button";
    boost.type = "button";
    boost.dataset.boost = String(post.id);
    boost.disabled = Boolean(post.example);
    const voted = state.voted.has(String(post.id));
    if (voted) boost.classList.add("voted");
    const flame = document.createElement("span");
    flame.setAttribute("aria-hidden", "true");
    flame.textContent = "🔥";
    const boostCount = document.createElement("b");
    boostCount.textContent = String(Math.max(0, Number(post.boosts) || 0));
    boost.append(flame, boostCount);
    boost.setAttribute("aria-label", "Вдохновляет: " + String(post.boosts || 0));
    bottom.append(tag, boost);
    card.append(top, text, bottom);
    return card;
  }

  function renderCards() {
    const list = [...state.posts];
    cardsLayer.replaceChildren();
    list.forEach((post, index) => cardsLayer.appendChild(cardElement(post, index)));
    $("emptyState").hidden = list.length > 0;
    applyFilter();
    updateCounts();
  }

  function computeWords(posts) {
    const counts = new Map();
    const stop = new Set(["это","для","что","как","хочу","мечтаю","цель","идея","купить","мне","мой","моя","the","and","for","want","buy","goal","idea","dream","with","this","that","you","your","буду","быть","есть","или","чтобы","когда","потом","очень","свой","своя","новый","новая","при","про","надо","нужно","стать"]);
    posts.forEach((post) => {
      const tokens = (String(post.text || "") + " " + String(post.tag || "")).toLocaleLowerCase("ru-RU").match(/[\p{L}\p{N}]{3,}/gu) || [];
      tokens.forEach((word) => { if (!stop.has(word)) counts.set(word, (counts.get(word) || 0) + 1); });
    });
    return [...counts.entries()].sort((a,b) => b[1] - a[1]).slice(0,25).map(([word,count]) => ({ word, count }));
  }

  function renderCloud() {
    const cloud = $("wordCloud");
    cloud.replaceChildren();
    const words = state.words.length ? state.words : computeWords(state.posts);
    if (!words.length) {
      const empty = document.createElement("span");
      empty.className = "cloud-loading";
      empty.textContent = "Популярные темы появятся здесь после первых публикаций";
      cloud.appendChild(empty);
      return;
    }
    const max = Math.max(1, ...words.map((item) => Number(item.count) || 1));
    words.forEach((item, index) => {
      const button = document.createElement("button");
      button.className = "cloud-tag";
      button.type = "button";
      button.textContent = "#" + item.word;
      button.dataset.word = item.word;
      const weight = (Number(item.count) || 1) / max;
      button.style.setProperty("--tag-size", (10 + weight * 5) + "px");
      const color = index % 4 === 0 ? "#8bd9ff" : index % 4 === 1 ? "#c5a1ff" : index % 4 === 2 ? "#87e5c3" : "#e5c995";
      button.style.setProperty("--tag-color", color);
      if (state.filter === item.word) button.classList.add("active");
      cloud.appendChild(button);
    });
  }

  function applyFilter() {
    cardsLayer.querySelectorAll(".wall-card").forEach((card) => {
      const match = !state.filter || card.dataset.search.includes(state.filter);
      card.classList.toggle("dimmed", Boolean(state.filter) && !match);
      card.classList.toggle("match", Boolean(state.filter) && match);
    });
    $("clearFilter").hidden = !state.filter;
    renderCloudActive();
  }

  function renderCloudActive() {
    document.querySelectorAll(".cloud-tag").forEach((tag) => {
      tag.classList.toggle("active", tag.dataset.word === state.filter);
    });
  }

  function addThought(post) {
    state.posts.unshift(post);
    state.posts = state.posts.slice(0,250);
    state.words = computeWords(state.posts);
    renderCards();
    renderCloud();
    updateCounts();
    const firstCard = cardsLayer.querySelector(".wall-card");
    if (firstCard) {
      firstCard.style.animation = "none";
      firstCard.style.borderColor = "rgba(125,231,201,.95)";
      firstCard.style.boxShadow = "0 0 42px rgba(125,231,201,.4), 0 15px 40px rgba(0,0,0,.3)";
      firstCard.scrollIntoView = undefined;
      showToast("Твоя мысль появилась на стене ✨");
      setTimeout(() => {
        firstCard.style.borderColor = "";
        firstCard.style.boxShadow = "";
        firstCard.style.animation = "";
      }, 2200);
    }
  }

  async function loadWall(manual) {
    const button = $("refreshButton");
    if (manual) button.disabled = true;
    status(manual ? "Обновляем снимок…" : "Загружаем снимок…");
    try {
      const response = await fetch("/api/wall", { method: "GET", headers: { accept: "application/json" }, cache: "no-store" });
      const payload = await response.json();
      if (!response.ok || !Array.isArray(payload.posts)) throw new Error(payload.message || "Не удалось загрузить стену.");
      state.posts = payload.posts.map((post) => ({
        id: String(post.id),
        text: String(post.text || ""),
        type: ["idea","goal","buy"].includes(post.type) ? post.type : "idea",
        tag: String(post.tag || "мысль"),
        boosts: Number(post.boosts || 0),
        createdAt: post.createdAt
      }));
      state.words = Array.isArray(payload.words) ? payload.words : computeWords(state.posts);
      state.loaded = true;
      renderCards();
      renderCloud();
      status("Снимок обновлён", "ready");
      $("cacheStatus").title = "Кэшированный снимок стены. Обновление по кнопке.";
      updateCounts();
      if (manual) showToast("Стена обновлена");
    } catch (error) {
      if (!state.posts.length) {
        state.posts = DEMO_POSTS.slice();
        state.words = computeWords(state.posts);
        renderCards();
        renderCloud();
      }
      status("Офлайн-пример", "error");
      $("cacheStatus").title = "Не удалось получить данные. Показаны локальные примеры, они не публикуются на сервер.";
      if (manual) showToast(error.message || "Не удалось обновить стену.");
    } finally {
      if (manual) button.disabled = false;
    }
  }

  function message(text, type) {
    const el = $("formMessage");
    el.textContent = text || "";
    el.classList.remove("error", "success");
    if (type) el.classList.add(type);
  }

  function updateCounter() {
    const length = input.value.length;
    $("charCount").textContent = length + " / 220";
    $("charCount").classList.toggle("near-limit", length >= 190);
    $("inputFrame").classList.remove("invalid");
  }

  async function submitThought(event) {
    event.preventDefault();
    const text = input.value.trim();
    if (text.length < 3) {
      message("Напиши чуть подробнее — минимум 3 символа.", "error");
      $("inputFrame").classList.add("invalid");
      input.focus();
      return;
    }
    if (text.length > 220) {
      message("Максимальная длина мысли — 220 символов.", "error");
      $("inputFrame").classList.add("invalid");
      return;
    }
    const last = Number(localStorage.getItem(localCooldownKey) || 0);
    const remaining = Math.ceil((60000 - (Date.now() - last)) / 1000);
    if (remaining > 0) {
      message("Следующую мысль можно отправить через " + remaining + " сек.", "error");
      $("inputFrame").classList.add("invalid");
      return;
    }

    const launch = $("launchButton");
    launch.disabled = true;
    launch.querySelector("span").textContent = "Проверяем мысль…";
    message("Проверяем текст и правила облака…");
    try {
      const response = await fetch("/api/wall", {
        method: "POST",
        headers: { "content-type": "application/json", "x-client-id": clientId(), accept: "application/json" },
        body: JSON.stringify({ type: state.selectedType, text })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok || !payload.post) throw new Error(payload.message || "Не удалось отправить мысль.");
      localStorage.setItem(localCooldownKey, String(Date.now()));
      input.value = "";
      updateCounter();
      message(payload.message || "Мысль запущена в облако.", "success");
      const post = {
        id: String(payload.post.id),
        text: String(payload.post.text),
        type: payload.post.type,
        tag: payload.post.tag,
        boosts: Number(payload.post.boosts || 0),
        createdAt: payload.post.createdAt
      };
      addThought(post);
      status("Снимок обновится после публикации", "ready");
    } catch (error) {
      message(error.message || "Не удалось отправить мысль. Попробуй позже.", "error");
      $("inputFrame").classList.remove("invalid");
      void $("inputFrame").offsetWidth;
      $("inputFrame").classList.add("invalid");
    } finally {
      launch.disabled = false;
      launch.querySelector("span").textContent = "Запустить в облако";
    }
  }

  function queueBoost(id, button) {
    if (!id || id.startsWith("sample-") || state.voted.has(id)) return;
    state.voted.add(id);
    state.pendingBoosts.add(id);
    saveJson(votedKey, [...state.voted]);
    const count = button.querySelector("b");
    if (count) count.textContent = String(Number(count.textContent || 0) + 1);
    button.classList.add("voted");
    button.disabled = true;
    button.setAttribute("aria-label", "Ты уже поддержал эту мысль");
    showToast("Поддержка добавлена 🔥");
  }

  async function flushBoosts() {
    if (!state.pendingBoosts.size) return;
    const ids = [...state.pendingBoosts].slice(0,25);
    ids.forEach((id) => state.pendingBoosts.delete(id));
    try {
      const response = await fetch("/api/wall/boost", {
        method: "POST",
        headers: { "content-type": "application/json", "x-client-id": clientId(), accept: "application/json" },
        body: JSON.stringify({ ids })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error("boost failed");
      (payload.updated || []).forEach((item) => {
        const post = state.posts.find((entry) => String(entry.id) === String(item.id));
        if (post) post.boosts = Number(item.boosts || post.boosts);
        const button = cardsLayer.querySelector('[data-boost="' + String(item.id) + '"]');
        const count = button && button.querySelector("b");
        if (count && post) count.textContent = String(post.boosts);
      });
    } catch {
      ids.forEach((id) => state.pendingBoosts.add(id));
    }
  }

  function startInertia() {
    cancelAnimationFrame(state.raf);
    const step = () => {
      state.velocityX *= .91;
      state.velocityY *= .91;
      state.x += state.velocityX;
      state.y += state.velocityY;
      applyTransform();
      if (Math.abs(state.velocityX) > .12 || Math.abs(state.velocityY) > .12) {
        state.raf = requestAnimationFrame(step);
      } else {
        state.raf = 0;
      }
    };
    if (Math.abs(state.velocityX) > .5 || Math.abs(state.velocityY) > .5) state.raf = requestAnimationFrame(step);
  }

  function pointerDown(event) {
    if (event.target.closest("button, textarea, input, a")) return;
    event.preventDefault();
    stage.setPointerCapture(event.pointerId);
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    cancelAnimationFrame(state.raf);
    if (state.pointers.size === 1) {
      state.dragging = true;
      state.pointer = event.pointerId;
      state.lastPoint = { x: event.clientX, y: event.clientY, time: performance.now() };
      state.velocityX = 0;
      state.velocityY = 0;
      stage.classList.add("dragging");
    } else if (state.pointers.size === 2) {
      const points = [...state.pointers.values()];
      state.pinchStart = { distance: distance(points[0], points[1]), zoom: state.zoom };
      state.dragging = false;
    }
  }

  function distance(a,b) {
    return Math.hypot(a.x-b.x,a.y-b.y);
  }

  function pointerMove(event) {
    if (!state.pointers.has(event.pointerId)) return;
    state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (state.pointers.size === 2 && state.pinchStart) {
      const points = [...state.pointers.values()];
      const nextDistance = distance(points[0], points[1]);
      const midpointX = (points[0].x + points[1].x) / 2;
      const midpointY = (points[0].y + points[1].y) / 2;
      const before = state.zoom;
      state.zoom = Math.max(.38, Math.min(1.45, state.pinchStart.zoom * nextDistance / Math.max(1,state.pinchStart.distance)));
      const rect = stage.getBoundingClientRect();
      const localX = midpointX - rect.left;
      const localY = midpointY - rect.top;
      const ratio = state.zoom / before;
      state.x = localX - (localX - state.x) * ratio;
      state.y = localY - (localY - state.y) * ratio;
      applyTransform();
      return;
    }
    if (!state.dragging || state.pointer !== event.pointerId || !state.lastPoint) return;
    const now = performance.now();
    const dx = event.clientX - state.lastPoint.x;
    const dy = event.clientY - state.lastPoint.y;
    const dt = Math.max(8, now - state.lastPoint.time);
    state.x += dx;
    state.y += dy;
    state.velocityX = dx / (dt / 16);
    state.velocityY = dy / (dt / 16);
    state.lastPoint = { x: event.clientX, y: event.clientY, time: now };
    applyTransform();
  }

  function pointerUp(event) {
    state.pointers.delete(event.pointerId);
    if (state.pointers.size < 2) state.pinchStart = null;
    if (state.pointer === event.pointerId) {
      state.dragging = false;
      state.pointer = null;
      state.lastPoint = null;
      stage.classList.remove("dragging");
      startInertia();
    }
  }

  function bindEvents() {
    typeTabs.forEach((tab) => tab.addEventListener("click", () => typeTab(tab.dataset.type)));
    input.addEventListener("input", updateCounter);
    form.addEventListener("submit", submitThought);
    $("refreshButton").addEventListener("click", () => loadWall(true));
    $("zoomIn").addEventListener("click", () => setZoom(state.zoom + .12));
    $("zoomOut").addEventListener("click", () => setZoom(state.zoom - .12));
    $("wordCloud").addEventListener("click", (event) => {
      const button = event.target.closest("[data-word]");
      if (!button) return;
      state.filter = state.filter === button.dataset.word ? "" : button.dataset.word;
      applyFilter();
      renderCloud();
    });
    $("clearFilter").addEventListener("click", () => {
      state.filter = "";
      applyFilter();
      renderCloud();
    });
    cardsLayer.addEventListener("click", (event) => {
      const button = event.target.closest("[data-boost]");
      if (button) {
        event.preventDefault();
        event.stopPropagation();
        queueBoost(button.dataset.boost, button);
      }
    });
    $("helpButton").addEventListener("click", () => $("helpDialog").showModal());
    $("closeHelp").addEventListener("click", () => $("helpDialog").close());
    $("helpDialog").addEventListener("click", (event) => {
      if (event.target === $("helpDialog")) $("helpDialog").close();
    });

    stage.addEventListener("pointerdown", pointerDown);
    stage.addEventListener("pointermove", pointerMove);
    stage.addEventListener("pointerup", pointerUp);
    stage.addEventListener("pointercancel", pointerUp);
    stage.addEventListener("lostpointercapture", pointerUp);
    stage.addEventListener("wheel", (event) => {
      event.preventDefault();
      setZoom(state.zoom + (event.deltaY < 0 ? .07 : -.07));
    }, { passive: false });
    window.addEventListener("resize", () => {
      if (!state.dragging) centerView();
    });
    window.addEventListener("pagehide", () => { void flushBoosts(); });
  }

  function initialise() {
    clientId();
    bindEvents();
    typeTab("idea");
    updateCounter();
    centerView();
    void loadWall(false);
    setInterval(flushBoosts,8000);
  }

  initialise();
})();