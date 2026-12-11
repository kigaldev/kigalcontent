"use client";

import React, { useEffect, useState } from "react";
import { Globe, Mail, MapPin, Save } from "lucide-react";
import { apiClient } from "@/lib/api";

interface ServerCredSummary {
  channel?: string;
  configured: boolean;
  person_urn?: string;
  account_name?: string;
  masked_token?: string;
}

interface WebEmailGmbSettingsSectionProps {
  serverCreds: Record<string, ServerCredSummary>;
  onSaved: () => Promise<void>;
  onToast: (type: "success" | "error" | "info", msg: string) => void;
}

export function WebEmailGmbSettingsSection({
  serverCreds,
  onSaved,
  onToast,
}: WebEmailGmbSettingsSectionProps) {
  // 1. Website Blog
  const [blogMode, setBlogMode] = useState<"github_markdown" | "wordpress_rest" | "webhook">("github_markdown");
  const [blogTarget, setBlogTarget] = useState("kigaldev/kigaldevWeb|main|content/blog");
  const [blogPublicUrl, setBlogPublicUrl] = useState("https://kigaldev.com/recursos");
  const [blogToken, setBlogToken] = useState("");
  const [savingBlog, setSavingBlog] = useState(false);

  // 2. Brevo Email
  const [brevoListOrUrl, setBrevoListOrUrl] = useState("3");
  const [brevoSenderEmail, setBrevoSenderEmail] = useState("");
  const [brevoSenderName, setBrevoSenderName] = useState("Kike Gallego");
  const [brevoApiKey, setBrevoApiKey] = useState("");
  const [savingBrevo, setSavingBrevo] = useState(false);

  // 3. Google Business Profile
  const [gmbBusinessName, setGmbBusinessName] = useState("Kigaldev");
  const [gmbTarget, setGmbTarget] = useState("");
  const [gmbToken, setGmbToken] = useState("");
  const [savingGmb, setSavingGmb] = useState(false);

  useEffect(() => {
    const webCred = serverCreds.website_blog;
    if (webCred?.person_urn) {
      const parts = webCred.person_urn.split("|");
      const m = (parts[0] || "github_markdown") as "github_markdown" | "wordpress_rest" | "webhook";
      if (["github_markdown", "wordpress_rest", "webhook"].includes(m)) setBlogMode(m);
      if (parts.length > 1) setBlogTarget(parts.slice(1).join("|"));
    }
    if (webCred?.account_name) setBlogPublicUrl(webCred.account_name);

    const emCred = serverCreds.email_brevo;
    if (emCred?.person_urn) {
      const [listId, sender] = emCred.person_urn.split("|");
      if (listId) setBrevoListOrUrl(listId);
      if (sender) setBrevoSenderEmail(sender);
    }
    if (emCred?.account_name) setBrevoSenderName(emCred.account_name);

    const gmbCred = serverCreds.google_business;
    if (gmbCred?.person_urn) setGmbTarget(gmbCred.person_urn);
    if (gmbCred?.account_name) setGmbBusinessName(gmbCred.account_name);
  }, [serverCreds]);

  const handleSaveBlog = async () => {
    if (!blogToken.trim() && !serverCreds.website_blog?.configured) {
      onToast("error", "Introduce el Token de GitHub (o clave de acceso web) antes de guardar.");
      return;
    }
    setSavingBlog(true);
    try {
      await apiClient.saveSocialCredential({
        channel: "website_blog",
        access_token: blogToken.trim(),
        person_urn: `${blogMode}|${blogTarget.trim()}`,
        account_name: blogPublicUrl.trim(),
      });
      setBlogToken("");
      await onSaved();
      onToast("success", "Conexión de tu Web / Blog guardada correctamente.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Error al guardar conexión web");
    } finally {
      setSavingBlog(false);
    }
  };

  const handleSaveBrevo = async () => {
    if (!brevoApiKey.trim() && !serverCreds.email_brevo?.configured) {
      onToast("error", "Introduce la API Key de Brevo antes de guardar.");
      return;
    }
    setSavingBrevo(true);
    try {
      await apiClient.saveSocialCredential({
        channel: "email_brevo",
        access_token: brevoApiKey.trim(),
        person_urn: `${brevoListOrUrl.trim()}|${brevoSenderEmail.trim()}`,
        account_name: brevoSenderName.trim(),
      });
      setBrevoApiKey("");
      await onSaved();
      onToast("success", "Conexión de Email (Brevo) guardada.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Error al guardar conexión Brevo");
    } finally {
      setSavingBrevo(false);
    }
  };

  const handleSaveGmb = async () => {
    if (!gmbToken.trim() && !serverCreds.google_business?.configured) {
      onToast("error", "Introduce el Token OAuth o Token Webhook de Google Business.");
      return;
    }
    setSavingGmb(true);
    try {
      await apiClient.saveSocialCredential({
        channel: "google_business",
        access_token: gmbToken.trim(),
        person_urn: gmbTarget.trim(),
        account_name: gmbBusinessName.trim(),
      });
      setGmbToken("");
      await onSaved();
      onToast("success", "Conexión de Google My Business guardada.");
    } catch (err) {
      onToast("error", err instanceof Error ? err.message : "Error al guardar Google My Business");
    } finally {
      setSavingGmb(false);
    }
  };

  return (
    <section
      aria-label="Conexiones Web, Email y Google My Business"
      className="space-y-5"
    >
      {/* 1. Web / Blog */}
      <div className="rounded-2xl border-2 border-amber-400/45 bg-slate-900/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                1. Mi Web / Blog (Subida automática en Paso 1)
              </h3>
              <p className="text-xs text-slate-300">
                Conecta tu web kigaldev.com (GitHub → Vercel) para que al pulsar &ldquo;Subir Artículo a mi Web&rdquo; se publique con el diseño exacto de tu web.
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full border ${
              serverCreds.website_blog?.configured
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                : "bg-slate-800 text-slate-300 border-slate-600"
            }`}
          >
            {serverCreds.website_blog?.configured ? `✓ Conectado (${serverCreds.website_blog.masked_token})` : "Sin configurar"}
          </span>
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Método de subida</label>
            <select
              value={blogMode}
              onChange={(e) => {
                const m = e.target.value as "github_markdown" | "wordpress_rest" | "webhook";
                setBlogMode(m);
                if (m === "github_markdown") setBlogTarget("kigaldev/kigaldevWeb|main|content/blog");
                if (m === "wordpress_rest") setBlogTarget("https://tuweb.com|admin");
                if (m === "webhook") setBlogTarget("https://tu-n8n.com/webhook/blog");
              }}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white"
            >
              <option value="github_markdown">GitHub → Vercel (kigaldev.com)</option>
              <option value="wordpress_rest">WordPress (REST API)</option>
              <option value="webhook">Webhook personalizado / n8n</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              Destino (repo|rama|carpeta o URL)
            </label>
            <input
              type="text"
              value={blogTarget}
              onChange={(e) => setBlogTarget(e.target.value)}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-amber-200"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              URL pública base de tu blog
            </label>
            <input
              type="url"
              value={blogPublicUrl}
              onChange={(e) => setBlogPublicUrl(e.target.value)}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-cyan-200"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="password"
            value={blogToken}
            onChange={(e) => setBlogToken(e.target.value)}
            placeholder={
              serverCreds.website_blog?.configured
                ? "Deja vacío para mantener el token guardado o pega uno nuevo..."
                : "Pega aquí tu GitHub Personal Access Token (permiso Contents: Read & Write)"
            }
            className="flex-1 min-w-[240px] rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs font-mono text-white"
          />
          <button
            type="button"
            disabled={savingBlog}
            onClick={() => void handleSaveBlog()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs transition disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingBlog ? "Guardando..." : "Guardar Conexión Web"}
          </button>
        </div>
      </div>

      {/* 2. Email Brevo */}
      <div className="rounded-2xl border-2 border-sky-400/40 bg-slate-900/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-sky-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                2. Email Marketing · Brevo (Paso 5)
              </h3>
              <p className="text-xs text-slate-300">
                Crea borradores o envía directamente el resumen del artículo a tu lista de suscriptores en Brevo.
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full border ${
              serverCreds.email_brevo?.configured
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                : "bg-slate-800 text-slate-300 border-slate-600"
            }`}
          >
            {serverCreds.email_brevo?.configured ? `✓ Conectado (${serverCreds.email_brevo.masked_token})` : "Sin configurar"}
          </span>
        </div>

        <div className="grid md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              ID de Lista Brevo (o URL Webhook)
            </label>
            <input
              type="text"
              value={brevoListOrUrl}
              onChange={(e) => setBrevoListOrUrl(e.target.value)}
              placeholder="Ej: 3"
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Email Remitente</label>
            <input
              type="email"
              value={brevoSenderEmail}
              onChange={(e) => setBrevoSenderEmail(e.target.value)}
              placeholder="hola@kigaldev.com"
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Nombre Remitente</label>
            <input
              type="text"
              value={brevoSenderName}
              onChange={(e) => setBrevoSenderName(e.target.value)}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="password"
            value={brevoApiKey}
            onChange={(e) => setBrevoApiKey(e.target.value)}
            placeholder={
              serverCreds.email_brevo?.configured
                ? "Deja vacío para mantener la API Key de Brevo..."
                : "Pega aquí tu API Key v3 de Brevo (xkeysib-...)"
            }
            className="flex-1 min-w-[240px] rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs font-mono text-white"
          />
          <button
            type="button"
            disabled={savingBrevo}
            onClick={() => void handleSaveBrevo()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs transition disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingBrevo ? "Guardando..." : "Guardar Brevo"}
          </button>
        </div>
      </div>

      {/* 3. Google My Business */}
      <div className="rounded-2xl border-2 border-emerald-400/40 bg-slate-900/90 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold text-white">
                3. Google My Business (Paso 7 · Novedades)
              </h3>
              <p className="text-xs text-slate-300">
                Conecta tu Location ID oficial de Google Business Profile o un webhook de n8n/Make para publicar novedades con enlace al blog.
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full border ${
              serverCreds.google_business?.configured
                ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                : "bg-slate-800 text-slate-300 border-slate-600"
            }`}
          >
            {serverCreds.google_business?.configured ? `✓ Conectado (${serverCreds.google_business.masked_token})` : "Sin configurar"}
          </span>
        </div>

        <div className="grid md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">Nombre de tu Ficha</label>
            <input
              type="text"
              value={gmbBusinessName}
              onChange={(e) => setGmbBusinessName(e.target.value)}
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-300 mb-1">
              Google Location ID (accounts/.../locations/...) o URL Webhook n8n
            </label>
            <input
              type="text"
              value={gmbTarget}
              onChange={(e) => setGmbTarget(e.target.value)}
              placeholder="accounts/123/locations/456 o https://tu-n8n.com/webhook/gmb"
              className="w-full rounded-xl bg-[#050811] border border-slate-700 px-3 py-2 text-xs font-mono text-emerald-200"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="password"
            value={gmbToken}
            onChange={(e) => setGmbToken(e.target.value)}
            placeholder={
              serverCreds.google_business?.configured
                ? "Deja vacío para mantener el token guardado..."
                : "Pega aquí tu Token OAuth de Google Business o secreto del Webhook"
            }
            className="flex-1 min-w-[240px] rounded-xl bg-[#050811] border border-slate-700 px-3.5 py-2 text-xs font-mono text-white"
          />
          <button
            type="button"
            disabled={savingGmb}
            onClick={() => void handleSaveGmb()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-xs transition disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {savingGmb ? "Guardando..." : "Guardar Google Business"}
          </button>
        </div>
      </div>
    </section>
  );
}
