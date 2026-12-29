"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  Edit3,
  Plus,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/ToastProvider";
import { cn, formatClock, getDateKey } from "@/lib/utils";

interface TaskItem {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  timeSlot: "MORNING" | "AFTERNOON" | "EVENING" | "ANYTIME";
  priority: "LOW" | "MEDIUM" | "HIGH";
  completed: boolean;
  reminderAt: string | null;
}

type ViewTab = "today" | "morning" | "afternoon" | "evening" | "upcoming" | "completed";

export default function TasksPage() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();

  const [now, setNow] = useState<Date>(() => new Date());
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<ViewTab>("today");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [timeSlot, setTimeSlot] = useState<TaskItem["timeSlot"]>("MORNING");
  const [priority, setPriority] = useState<TaskItem["priority"]>("MEDIUM");
  const [reminderAt, setReminderAt] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const timeFormat = user.timeFormat === "24h" ? "24h" : "12h";
  const timezone = user.timezone || "Asia/Kolkata";

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const clock = useMemo(
    () => formatClock(now, timezone, timeFormat),
    [now, timezone, timeFormat]
  );
  const todayKey = useMemo(() => getDateKey(now, timezone), [now, timezone]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/tasks", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { tasks: TaskItem[] };
        setTasks(data.tasks ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const updatePref = async (patch: { timeFormat?: "12h" | "24h"; timezone?: string }) => {
    const res = await fetch("/api/user/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = (await res.json()) as { user: typeof user };
      setUser(data.user);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setDueDate(todayKey);
    setTimeSlot("MORNING");
    setPriority("MEDIUM");
    setReminderAt("");
  };

  useEffect(() => {
    setDueDate((prev) => prev || todayKey);
  }, [todayKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const payload = {
      title: title.trim(),
      description: description.trim() || undefined,
      dueDate: dueDate ? new Date(`${dueDate}T12:00:00Z`).toISOString() : null,
      timeSlot,
      priority,
      reminderAt: reminderAt ? new Date(reminderAt).toISOString() : null,
    };

    const res = await fetch(editingId ? `/api/tasks/${editingId}` : "/api/tasks", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      toast("Could not save task.", "error");
      return;
    }

    toast(editingId ? "Task updated." : "Task added.", "success");
    resetForm();
    loadTasks();
  };

  const toggleComplete = async (task: TaskItem) => {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: !task.completed }),
    });
    if (res.ok) loadTasks();
  };

  const deleteTask = async (id: string) => {
    const res = await fetch(`/api/tasks/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast("Task deleted.", "success");
      loadTasks();
    }
  };

  const startEdit = (task: TaskItem) => {
    setEditingId(task.id);
    setTitle(task.title);
    setDescription(task.description || "");
    setDueDate(task.dueDate ? task.dueDate.slice(0, 10) : "");
    setTimeSlot(task.timeSlot);
    setPriority(task.priority);
    setReminderAt(task.reminderAt ? task.reminderAt.slice(0, 16) : "");
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const taskDateKey = t.dueDate ? getDateKey(new Date(t.dueDate), timezone) : todayKey;
      if (view === "completed") return t.completed;
      if (t.completed) return false;
      if (view === "morning") return t.timeSlot === "MORNING";
      if (view === "afternoon") return t.timeSlot === "AFTERNOON";
      if (view === "evening") return t.timeSlot === "EVENING";
      if (view === "upcoming") return taskDateKey > todayKey;
      return taskDateKey <= todayKey;
    });
  }, [tasks, view, todayKey, timezone]);

  const stats = useMemo(() => {
    const completed = tasks.filter((t) => t.completed).length;
    const pending = tasks.length - completed;
    return { total: tasks.length, completed, pending };
  }, [tasks]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {/* Header + Live Clock */}
      <div className="surface-card mb-6 flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs uppercase tracking-[0.22em] text-[var(--text-muted)]">
            {clock.weekday} · {clock.dateLabel}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
            TODAY&apos;S TASK — {user.name.toUpperCase()}
          </h1>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">
            {stats.pending} pending · {stats.completed} completed · Timezone: {timezone}
          </p>
        </div>

        <div className="flex flex-col items-start gap-2 sm:items-end">
          <div className="flex items-baseline gap-2 font-mono">
            <Clock className="h-4 w-4 self-center text-[var(--text-muted)]" />
            <span className="text-3xl font-semibold tabular-nums tracking-tight">
              {clock.time}
            </span>
            {clock.dayPeriod && (
              <span className="text-sm font-medium text-[var(--text-secondary)]">
                {clock.dayPeriod}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => updatePref({ timeFormat: timeFormat === "12h" ? "24h" : "12h" })}
              className="btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
            >
              {timeFormat === "12h" ? "Switch to 24h" : "Switch to 12h"}
            </button>
            {timezone !== "Asia/Kolkata" && (
              <button
                type="button"
                onClick={() => updatePref({ timezone: "Asia/Kolkata" })}
                className="btn-secondary rounded-lg px-2.5 py-1 text-[11px]"
              >
                Use IST
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Task Form */}
      <form onSubmit={handleSubmit} className="surface-card mb-6 space-y-3 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Add a task for today or upcoming…"
            className="input-field w-full px-3.5 py-2.5 text-sm"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional notes or details"
            className="input-field w-full px-3.5 py-2.5 text-sm"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <select
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value as TaskItem["timeSlot"])}
            className="input-field px-3 py-2 text-xs"
          >
            <option value="MORNING">Morning</option>
            <option value="AFTERNOON">Afternoon</option>
            <option value="EVENING">Evening</option>
            <option value="ANYTIME">Anytime</option>
          </select>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskItem["priority"])}
            className="input-field px-3 py-2 text-xs"
          >
            <option value="LOW">Low priority</option>
            <option value="MEDIUM">Medium priority</option>
            <option value="HIGH">High priority</option>
          </select>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="input-field px-3 py-2 text-xs"
          />
          <input
            type="datetime-local"
            value={reminderAt}
            onChange={(e) => setReminderAt(e.target.value)}
            className="input-field px-3 py-2 text-xs"
            title="Optional reminder"
          />
        </div>
        <div className="flex justify-end gap-2">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="btn-secondary rounded-xl px-4 py-2 text-xs"
            >
              Cancel edit
            </button>
          )}
          <button
            type="submit"
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-medium"
          >
            <Plus className="h-3.5 w-3.5" />
            {editingId ? "Update task" : "Add task"}
          </button>
        </div>
      </form>

      {/* Filter Views */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(
          [
            ["today", "Today"],
            ["morning", "Morning"],
            ["afternoon", "Afternoon"],
            ["evening", "Evening"],
            ["upcoming", "Upcoming"],
            ["completed", "Completed"],
          ] as Array<[ViewTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setView(id)}
            className={cn(
              "rounded-full border px-3.5 py-1 text-xs transition",
              view === id
                ? "border-[var(--accent)] bg-[var(--accent)] font-medium text-[var(--accent-fg)]"
                : "border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Task List */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-[var(--bg-surface)]" />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="surface-card py-12 text-center text-sm text-[var(--text-muted)]">
          No tasks in this view yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredTasks.map((task) => (
            <div
              key={task.id}
              className="surface-card flex items-start gap-3 p-4 transition hover:border-[var(--border-strong)]"
            >
              <button
                type="button"
                onClick={() => toggleComplete(task)}
                className={cn(
                  "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition",
                  task.completed
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border-[var(--border-strong)] hover:border-[var(--text)]"
                )}
                aria-label={task.completed ? "Mark incomplete" : "Mark complete"}
              >
                {task.completed && <Check className="h-3.5 w-3.5" />}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "text-sm font-medium",
                      task.completed && "line-through text-[var(--text-muted)]"
                    )}
                  >
                    {task.title}
                  </span>
                  <span className="rounded-md border border-[var(--border)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                    {task.timeSlot}
                  </span>
                  <span
                    className={cn(
                      "rounded-md border px-1.5 py-0.5 text-[10px] uppercase tracking-wider",
                      task.priority === "HIGH"
                        ? "border-[var(--text)] text-[var(--text)]"
                        : "border-[var(--border)] text-[var(--text-muted)]"
                    )}
                  >
                    {task.priority}
                  </span>
                </div>
                {task.description && (
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{task.description}</p>
                )}
                {task.dueDate && (
                  <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                    Due: {task.dueDate.slice(0, 10)}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => startEdit(task)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text)]"
                  aria-label="Edit task"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteTask(task.id)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]"
                  aria-label="Delete task"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

