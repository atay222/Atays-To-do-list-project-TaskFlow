
"use strict";

const $ = id => document.getElementById(id);

const STORAGE = "taskflow_tasks";
const THEME = "taskflow_theme";
const FILLED = "taskflow_filled_days"; // дни, куда уже пришли случайные задачи

let tasks = [];
let selectedDate = null; // null = показывать задачи за все даты
let currentMonth = new Date();
let filter = "all";
let search = "";
const loadingDays = new Set();

// Date functions

function getDateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

function formatDate(value) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });
}

function createId() {
    return crypto.randomUUID
        ? crypto.randomUUID()
        : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// Storage

function saveTasks() {
    try {
        localStorage.setItem(STORAGE, JSON.stringify(tasks));
        return true;
    } catch (error) {
        alert("Unable to save tasks.");
        return false;
    }
}

function isValidTask(task) {
    return Boolean(
        task &&
        typeof task.id === "string" &&
        typeof task.title === "string" &&
        task.title.trim() &&
        task.title.length <= 80 &&
        typeof task.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(task.date) &&
        !Number.isNaN(new Date(task.date + "T00:00:00").getTime()) &&
        ["low", "medium", "high"].includes(task.priority) &&
        typeof task.completed === "boolean"
    );
}

function loadTasks() {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE) || "[]");
        return Array.isArray(data) ? data.filter(isValidTask) : [];
    } catch {
        return [];
    }
}

// Statistics

function updateStats() {
    const total = tasks.length;
    const done = tasks.filter(t => t.completed).length;
    const percent = total ? Math.round(done / total * 100) : 0;

    $("total-tasks").textContent = total;
    $("completed-tasks").textContent = done;
    $("pending-tasks").textContent = total - done;
    $("progress-value").textContent = percent + "%";
    $("progress-fill").style.width = percent + "%";
}

// Calendar

function renderCalendar() {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();

    $("month-title").textContent = currentMonth.toLocaleDateString(
        "en-US", { month: "long", year: "numeric" }
    );

    const grid = $("calendar-grid");
    grid.replaceChildren();

    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(day => {
        const el = document.createElement("span");
        el.className = "calendar-weekday";
        el.textContent = day;
        grid.append(el);
    });

    const offset = (new Date(year, month, 1).getDay() + 6) % 7;
    const days = Math.ceil((offset + new Date(year, month + 1, 0).getDate()) / 7) * 7;
    const today = getDateKey(new Date());

    for (let i = 0; i < days; i++) {
        const date = new Date(year, month, i - offset + 1);
        const key = getDateKey(date);
        const button = document.createElement("button");

        button.type = "button";
        button.className = "calendar-day";
        button.textContent = date.getDate();

        if (date.getMonth() !== month) button.classList.add("other-month");
        if (key === today) button.classList.add("is-today");
        if (key === selectedDate) button.classList.add("is-selected");
        if (tasks.some(t => t.date === key)) button.classList.add("has-tasks");

        button.addEventListener("click", () => {
            selectedDate = key;
            currentMonth = new Date(date.getFullYear(), date.getMonth(), 1);
            renderAll();
            fillDay(key);
        });

        grid.append(button);
    }
}

function changeMonth(value) {
    currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + value, 1);
    renderCalendar();
}

function goToday() {
    const today = new Date();
    selectedDate = getDateKey(today);
    currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    renderAll();
}

// Task functions

function createTask(title, date, priority) {
    tasks.push({ id: createId(), title, date, priority, completed: false });

    if (!saveTasks()) {
        tasks.pop();
        return false;
    }

    return true;
}

function addTask(event) {
    event.preventDefault();

    const title = $("task-name").value.trim();
    const date = $("task-date").value;
    const priority = $("task-priority").value;

    if (!title || title.length > 80 || !date) return;

    if (!createTask(title, date, priority)) return;

    if (selectedDate) selectedDate = date;
    currentMonth = new Date(date + "T00:00:00");
    $("task-form").reset();
    $("task-priority").value = "medium";
    $("task-date").value = date;
    renderAll();
}

function toggleTask(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    task.completed = !task.completed;

    if (!saveTasks()) {
        task.completed = !task.completed;
        return;
    }

    renderAll();
}

function deleteTask(id) {
    const index = tasks.findIndex(t => t.id === id);
    if (index === -1) return;

    const removed = tasks.splice(index, 1)[0];

    if (!saveTasks()) {
        tasks.splice(index, 0, removed);
        return;
    }

    renderAll();
}

// Display tasks

function renderTasks() {
    const list = $("task-list");

    const visible = tasks
        .filter(t => !selectedDate || t.date === selectedDate)
        .filter(t => filter === "all" ||
            (filter === "active" && !t.completed) ||
            (filter === "completed" && t.completed))
        .filter(t => t.title.toLowerCase().includes(search))
        .sort((a, b) => Number(a.completed) - Number(b.completed) ||
            a.date.localeCompare(b.date));

    list.replaceChildren();

    visible.forEach(task => {
        const card = document.createElement("article");
        card.className = "task-item" + (task.completed ? " is-completed" : "");

        const check = document.createElement("button");
        check.className = "complete-button";
        check.type = "button";
        check.textContent = task.completed ? "✓" : "";
        check.setAttribute("aria-label", "Toggle task");
        check.addEventListener("click", () => toggleTask(task.id));

        const info = document.createElement("div");
        info.className = "task-information";

        const title = document.createElement("h3");
        title.textContent = task.title;

        const date = document.createElement("p");
        date.textContent = "Due: " + formatDate(task.date);

        info.append(title, date);

        const priority = document.createElement("span");
        priority.className = "priority " + task.priority;
        priority.textContent = task.priority;

        const remove = document.createElement("button");
        remove.className = "delete-task";
        remove.type = "button";
        remove.textContent = "×";
        remove.setAttribute("aria-label", "Delete task");
        remove.addEventListener("click", () => deleteTask(task.id));

        card.append(check, info, priority, remove);
        list.append(card);
    });

    $("task-heading").textContent = selectedDate
        ? "Tasks · " + formatDate(selectedDate)
        : "All tasks";
    $("all-dates-button").hidden = !selectedDate;
    $("visible-count").textContent = loadingDays.has(selectedDate)
        ? "Loading..."
        : visible.length + " tasks";
    $("empty-state").hidden = visible.length > 0;
    list.hidden = visible.length === 0;
}

// Filters

function setFilter(value) {
    filter = value;

    document.querySelectorAll(".filter-btn").forEach(button => {
        button.classList.toggle("active", button.dataset.filter === value);
    });

    renderTasks();
}

// Theme

function setTheme(value) {
    const theme = value === "light" ? "light" : "dark";

    document.documentElement.dataset.theme = theme;
    $("theme-toggle").textContent = theme === "dark" ? "☀" : "☾";

    try {
        localStorage.setItem(THEME, theme);
    } catch (error) {
        console.error("Theme saving failed:", error);
    }
}

function toggleTheme() {
    setTheme(
        document.documentElement.dataset.theme === "dark" ? "light" : "dark"
    );
}

// Запрос к серверу (Fetch API)

async function getJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
}

// API 1: уведомления (Notification API)

function showReminder() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;

    const today = getDateKey(new Date());
    const count = tasks.filter(t => !t.completed && t.date <= today).length;
    if (!count) return;

    try {
        new Notification("TaskFlow", {
            body: `Unfinished tasks for today and earlier: ${count}`
        });
    } catch (error) {
        console.error("Notification failed:", error);
    }
}

async function enableReminders() {
    if (!("Notification" in window)) {
        alert("Notifications are not supported.");
        return;
    }

    const permission = await Notification.requestPermission();
    updateNotifyButton();

    if (permission === "granted") showReminder();
    else alert("Notifications are not allowed in this browser.");
}

function updateNotifyButton() {
    if ("Notification" in window && Notification.permission === "granted") {
        $("notify-button").textContent = "Reminders on ✓";
    }
}

// API 2: файлы (Blob и File API) — резервная копия задач

function exportTasks() {
    const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: "application/json" });
    const link = document.createElement("a");

    link.href = URL.createObjectURL(blob);
    link.download = "taskflow-backup.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

async function importTasks(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
        const data = JSON.parse(await file.text());
        if (!Array.isArray(data)) throw new Error("Not a task list");

        const known = new Set(tasks.map(t => t.id));
        const added = data.filter(t => isValidTask(t) && !known.has(t.id));
        const previous = tasks;
        tasks = [...tasks, ...added];

        if (!saveTasks()) tasks = previous;
        renderAll();
    } catch (error) {
        alert("This file is not a TaskFlow backup.");
    }

    event.target.value = "";
}

// Случайные задачи при нажатии на день в календаре (fetch + DummyJSON)

function getFilledDays() {
    try {
        const days = JSON.parse(localStorage.getItem(FILLED) || "[]");
        return Array.isArray(days) ? days : [];
    } catch {
        return [];
    }
}

async function fillDay(date) {
    // каждый день заполняется только один раз
    if (loadingDays.has(date) || getFilledDays().includes(date)) return;

    loadingDays.add(date);
    renderTasks();

    try {
        const ideas = await getJson("https://dummyjson.com/todos/random/3");
        const saved = ideas
            .map(idea => createTask(idea.todo.slice(0, 80), date, "medium"))
            .every(Boolean);

        if (saved) {
            localStorage.setItem(FILLED, JSON.stringify([...getFilledDays(), date]));
        }
    } catch (error) {
        console.error("Day tasks failed:", error);
        alert("Could not load tasks. Check your internet and click the day again.");
    }

    loadingDays.delete(date);
    renderAll();
}

// Main rendering

function renderAll() {
    renderCalendar();
    renderTasks();
    updateStats();
}

// Start application

function init() {
    tasks = loadTasks();

    let savedTheme = "dark";

    try {
        savedTheme = localStorage.getItem(THEME) || "dark";
    } catch (error) {
        console.error("Theme loading failed:", error);
    }

    setTheme(savedTheme);

    $("current-date").textContent = new Date().toLocaleDateString("en-US", {
        weekday: "short",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

    $("task-date").value = getDateKey(new Date());

    $("task-form").addEventListener("submit", addTask);
    $("previous-month").addEventListener("click", () => changeMonth(-1));
    $("next-month").addEventListener("click", () => changeMonth(1));
    $("today-button").addEventListener("click", goToday);
    $("theme-toggle").addEventListener("click", toggleTheme);

    $("task-search").addEventListener("input", event => {
        search = event.target.value.trim().toLowerCase();
        renderTasks();
    });

    document.querySelectorAll(".filter-btn").forEach(button => {
        button.addEventListener("click", () => {
            setFilter(button.dataset.filter);
        });
    });

    $("all-dates-button").addEventListener("click", () => {
        selectedDate = null;
        renderAll();
    });

    $("notify-button").addEventListener("click", enableReminders);
    $("export-button").addEventListener("click", exportTasks);
    $("import-button").addEventListener("click", () => $("import-file").click());
    $("import-file").addEventListener("change", importTasks);

    // API 3: событие storage — синхронизация между вкладками
    window.addEventListener("storage", event => {
        if (event.key !== STORAGE) return;
        tasks = loadTasks();
        renderAll();
    });

    renderAll();
    updateNotifyButton();
    showReminder();
}

init();
