"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Moon, Sun, Trash2, Upload } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useTheme } from "@/components/ThemeProvider";
import { useToast } from "@/components/ToastProvider";

const TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Singapore",
  "Asia/Dubai",
  "Asia/Tokyo",
  "Australia/Sydney",
];

const LANGUAGES = [
  { value: "auto", label: "Auto-detect (Recommended)" },
  { value: "English", label: "English" },
  { value: "Tamil", label: "Tamil (தமிழ்)" },
  { value: "Tanglish", label: "Tanglish (Tamil + English)" },
  { value: "Hindi", label: "Hindi (हिन्दी)" },
  { value: "Malayalam", label: "Malayalam (മലയാളം)" },
  { value: "Telugu", label: "Telugu (తెలుగు)" },
  { value: "Kannada", label: "Kannada (ಕನ್ನಡ)" },
];

export default function SettingsPage() {
  const router = useRouter();
  const { user, setUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const avatarRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(user.name);
  const [timezone, setTimezone] = useState(user.timezone);
  const [timeFormat, setTimeFormat] = useState<"12h" | "24h">(
    user.timeFormat === "24h" ? "24h" : "12h"
  );
  const [preferredLanguage, setPreferredLanguage] = useState(user.preferredLanguage);
  const [explanationLevel, setExplanationLevel] = useState<
    "beginner" | "intermediate" | "advanced"
  >(
    user.explanationLevel === "advanced"
      ? "advanced"
      : user.explanationLevel === "intermediate"
        ? "intermediate"
        : "beginner"
  );
  const [memoryEnabled, setMemoryEnabled] = useState(user.memoryEnabled);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [changingPass, setChangingPass] = useState(false);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          timezone,
          timeFormat,
          preferredLanguage,
          explanationLevel,
          theme,
          memoryEnabled,
        }),
      });
      const data = (await res.json()) as { user?: typeof user; error?: string };
      if (!res.ok || !data.user) {
        toast(data.error || "Could not update settings.", "error");
        return;
      }
      setUser(data.user);
      toast("Settings saved.", "success");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (file: File | null) => {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/user/avatar", { method: "POST", body: fd });
      const data = (await res.json()) as { avatarUrl?: string; error?: string };
      if (!res.ok || !data.avatarUrl) {
        toast(data.error || "Avatar upload failed.", "error");
        return;
      }
      setUser({ ...user, avatarUrl: data.avatarUrl });
      toast("Profile photo updated.", "success");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPass(true);
    try {
      const res = await fetch("/api/user/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        toast(data.error || "Password update failed.", "error");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      toast(data.message || "Password updated.", "success");
    } finally {
      setChangingPass(false);
    }
  };

  const deleteAccount = async () => {
    const confirmed = window.confirm(
      "Permanently delete your account, conversations, notebooks, documents, tasks, library, and memories? This cannot be undone."
    );
    if (!confirmed) return;
    const res = await fetch("/api/user/delete", { method: "DELETE" });
    if (res.ok) {
      router.push("/");
      router.refresh();
    } else {
      toast("Could not delete account.", "error");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div>
        <p className="text-xs uppercase tracking-[0.2em] text-[var(--text-muted)]">
          Account &amp; Preferences
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>
      </div>

      {/* Avatar */}
      <div className="surface-card flex flex-wrap items-center gap-4 p-5">
        {user.avatarUrl ? (
          <img
            src={user.avatarUrl}
            alt={user.name}
            className="h-16 w-16 rounded-full border border-[var(--border-strong)] object-cover"
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-lg font-semibold uppercase">
            {user.name.slice(0, 2)}
          </div>
        )}
        <div className="flex-1">
          <div className="text-sm font-semibold">{user.name}</div>
          <div className="text-xs text-[var(--text-secondary)]">
            {user.email} · {user.emailVerifiedAt ? "Verified" : "Unverified"}
          </div>
        </div>
        <input
          ref={avatarRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => handleAvatarUpload(e.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => avatarRef.current?.click()}
          disabled={uploadingAvatar}
          className="btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium"
        >
          {uploadingAvatar ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload className="h-3.5 w-3.5" />
          )}
          Upload photo
        </button>
      </div>

      {/* Preferences Form */}
      <form onSubmit={saveProfile} className="surface-card space-y-4 p-5">
        <h2 className="text-sm font-semibold">Profile &amp; AI Preferences</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Display name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field w-full px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Timezone</label>
            <select
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="input-field w-full px-3 py-2 text-sm"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Clock format</label>
            <select
              value={timeFormat}
              onChange={(e) => setTimeFormat(e.target.value as "12h" | "24h")}
              className="input-field w-full px-3 py-2 text-sm"
            >
              <option value="12h">12-hour (AM / PM)</option>
              <option value="24h">24-hour</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              Preferred language
            </label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="input-field w-full px-3 py-2 text-sm"
            >
              {LANGUAGES.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">
              Explanation level
            </label>
            <select
              value={explanationLevel}
              onChange={(e) =>
                setExplanationLevel(e.target.value as "beginner" | "intermediate" | "advanced")
              }
              className="input-field w-full px-3 py-2 text-sm"
            >
              <option value="beginner">Beginner (simple analogies first)</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced (concise technical depth)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-[var(--text-secondary)]">Theme</label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={
                  theme === "dark"
                    ? "btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium"
                    : "btn-secondary flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs"
                }
              >
                <Moon className="h-3.5 w-3.5" /> Dark
              </button>
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={
                  theme === "light"
                    ? "btn-primary flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-medium"
                    : "btn-secondary flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-xs"
                }
              >
                <Sun className="h-3.5 w-3.5" /> Light
              </button>
            </div>
          </div>
        </div>

        <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={memoryEnabled}
            onChange={(e) => setMemoryEnabled(e.target.checked)}
            className="h-4 w-4 accent-[var(--accent)]"
          />
          Enable user-approved long-term AI memory in conversations
        </label>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-medium"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save preferences
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form onSubmit={changePassword} className="surface-card space-y-4 p-5">
        <h2 className="text-sm font-semibold">Change Password</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="input-field px-3.5 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 8 chars)"
            className="input-field px-3.5 py-2 text-sm"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={changingPass}
            className="btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium"
          >
            {changingPass && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Update password
          </button>
        </div>
      </form>

      {/* Danger Zone */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-4 border-red-500/25 p-5">
        <div>
          <h2 className="text-sm font-semibold text-[var(--danger)]">Delete Account</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Permanently removes your account and all isolated database records and uploaded files.
          </p>
        </div>
        <button
          type="button"
          onClick={deleteAccount}
          className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 px-4 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/10"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete account
        </button>
      </div>
    </div>
  );
}

