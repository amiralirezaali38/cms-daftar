"use client";

import React, { useRef, useState } from "react";
import { Loader2, Mic, Square, Upload } from "lucide-react";
import { api } from "@/lib/api";

export default function VoiceNoteRecorder({
  projectId,
  stepId,
  onUploaded,
}: {
  projectId: string;
  stepId?: string;
  onUploaded?: () => void;
}) {
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  const uploadBlob = async (blob: Blob, filename: string) => {
    setUploading(true);
    setErr(null);
    setMsg(null);
    try {
      const fd = new FormData();
      fd.append("audio", blob, filename);
      if (stepId) fd.append("step_id", stepId);
      await api.createVoiceNote(projectId, fd);
      setMsg("یادداشت صوتی ذخیره شد.");
      onUploaded?.();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "خطا در ذخیره یادداشت صوتی");
    } finally {
      setUploading(false);
    }
  };

  const toggleRecording = async () => {
    if (recording && mediaRef.current) {
      mediaRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        stream.getTracks().forEach((t) => t.stop());
        uploadBlob(blob, `voice-${Date.now()}.webm`);
      };
      mediaRef.current = rec;
      rec.start();
      setRecording(true);
      setMsg(null);
      setErr(null);
    } catch {
      setErr("دسترسی به میکروفون ممکن نیست. می‌توانید فایل صوتی آپلود کنید.");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <button
        type="button"
        onClick={toggleRecording}
        disabled={uploading}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold border cursor-pointer ${
          recording
            ? "bg-red-600 text-white border-red-600 animate-pulse"
            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
        }`}
      >
        {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-emerald-600" />}
        <span>{recording ? "توقف و ارسال" : "ضبط یادداشت صوتی"}</span>
      </button>

      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 text-slate-700 cursor-pointer hover:bg-slate-100">
        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
        <span>آپلود صدا</span>
        <input
          type="file"
          accept="audio/*"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) uploadBlob(f, f.name);
          }}
        />
      </label>

      {msg && <span className="text-emerald-700 font-medium">{msg}</span>}
      {err && <span className="text-red-600 font-medium">{err}</span>}
    </div>
  );
}
