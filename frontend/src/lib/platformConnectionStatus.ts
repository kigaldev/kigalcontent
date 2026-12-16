import type { ConnectionsSubTab } from "@/store/useEngineStore";
import type { CampaignStepId } from "@/types/engine";

export interface CredentialStatusRecord {
  channel?: string;
  configured: boolean;
  source?: "database" | "env" | "none" | string;
  account_name?: string | null;
}

export type SocialCredsMap = Record<string, CredentialStatusRecord>;

export interface StepPlatformConnectionInfo {
  stepId: CampaignStepId;
  connected: boolean;
  canAutoReadMetrics: boolean;
  statusLabel: string;
  detailNote: string;
  resultsToolLabel: string;
  resultsToolUrl: string;
  canConfigureInApp: boolean;
  targetConnectionsSubTab?: ConnectionsSubTab;
}

export function getStepPlatformConnection(
  stepId: CampaignStepId,
  creds: SocialCredsMap
): StepPlatformConnectionInfo {
  const isConn = (k: string) => Boolean(creds[k]?.configured);
  const accName = (k: string) => (creds[k]?.account_name || "").trim();

  switch (stepId) {
    case "article": {
      const ok = isConn("website_blog");
      return {
        stepId,
        connected: ok,
        canAutoReadMetrics: false,
        statusLabel: ok
          ? "Repo Web conectado (GitHub)"
          : "Repo Web sin conectar (solo URL manual)",
        detailNote: ok
          ? "Puedes enlazar la URL publicada del artículo y consultar sus visitas en Search Console / GA4."
          : "Pega la URL final del artículo cuando lo subas con Codex/Claude Code y consulta las visitas en Search Console / GA4.",
        resultsToolLabel: "Google Search Console / GA4",
        resultsToolUrl: "https://search.google.com/search-console",
        canConfigureInApp: true,
        targetConnectionsSubTab: "social-apis",
      };
    }

    case "linkedin": {
      const ok = isConn("linkedin");
      const name = accName("linkedin");
      return {
        stepId,
        connected: ok,
        canAutoReadMetrics: ok,
        statusLabel: ok
          ? `LinkedIn conectado${name ? ` (${name})` : ""}`
          : "LinkedIn sin conectar",
        detailNote: ok
          ? "Enlaza la URL del post publicado. Puedes intentar sincronizar vía API o abrir LinkedIn Analytics y anotar los datos."
          : "Conecta LinkedIn OAuth en Ajustes o pega la URL del post para acceder rápido a LinkedIn Analytics.",
        resultsToolLabel: "LinkedIn Analytics",
        resultsToolUrl: "https://www.linkedin.com/analytics/",
        canConfigureInApp: true,
        targetConnectionsSubTab: "social-apis",
      };
    }

    case "reels": {
      const ig = isConn("instagram");
      const yt = isConn("youtube");
      const tt = isConn("tiktok");
      const connectedNames = [
        ig ? "IG" : "",
        yt ? "YT" : "",
        tt ? "TikTok" : "",
      ].filter(Boolean);
      const missingNames = [
        !ig ? "Instagram" : "",
        !yt ? "YouTube" : "",
        !tt ? "TikTok" : "",
      ].filter(Boolean);
      const anyOk = connectedNames.length > 0;
      const allOk = missingNames.length === 0;
      return {
        stepId,
        connected: anyOk,
        canAutoReadMetrics: anyOk,
        statusLabel: allOk
          ? "IG + YouTube + TikTok conectados"
          : anyOk
            ? `Conectado: ${connectedNames.join(", ")} · Falta: ${missingNames.join(", ")}`
            : "Redes de vídeo sin conectar (IG / YT / TikTok)",
        detailNote: anyOk
          ? "Las plataformas conectadas permiten lectura automática al sincronizar; las restantes se consultan en su Studio."
          : "Conecta Instagram, YouTube o TikTok en Ajustes para extraer vistas y retención automáticamente.",
        resultsToolLabel: "Meta / TikTok / YouTube Studio",
        resultsToolUrl: "https://business.facebook.com/latest/insights",
        canConfigureInApp: true,
        targetConnectionsSubTab: "social-apis",
      };
    }

    case "carousel": {
      const ok = isConn("instagram");
      const name = accName("instagram");
      return {
        stepId,
        connected: ok,
        canAutoReadMetrics: ok,
        statusLabel: ok
          ? `Instagram conectado${name ? ` (${name})` : ""}`
          : "Instagram sin conectar",
        detailNote: ok
          ? "Instagram Graph API conectado: al enlazar el carrusel podrás sincronizar alcance, likes, guardados y compartidos."
          : "Conecta Instagram en Ajustes o pega la URL del post para abrir Instagram Insights.",
        resultsToolLabel: "Instagram Insights",
        resultsToolUrl: "https://business.facebook.com/latest/insights",
        canConfigureInApp: true,
        targetConnectionsSubTab: "social-apis",
      };
    }

    case "email": {
      const ok = isConn("email_brevo");
      return {
        stepId,
        connected: ok,
        canAutoReadMetrics: false,
        statusLabel: ok
          ? "Brevo conectado"
          : "Envío manual (Hostinger / Airtable / Brevo)",
        detailNote:
          "Las aperturas y clics de la newsletter se consultan en Brevo o tu cliente de envío y se anotan en 1 clic.",
        resultsToolLabel: "Brevo / Hostinger Webmail",
        resultsToolUrl: "https://app.brevo.com/",
        canConfigureInApp: true,
        targetConnectionsSubTab: "social-apis",
      };
    }

    case "stories": {
      const ok = isConn("instagram");
      const name = accName("instagram");
      return {
        stepId,
        connected: ok,
        canAutoReadMetrics: ok,
        statusLabel: ok
          ? `Instagram conectado${name ? ` (${name})` : ""}`
          : "Instagram sin conectar",
        detailNote: ok
          ? "Instagram conectado: recuerda registrar respuestas de encuesta y clics al enlace antes de que caduquen a las 24h."
          : "Conecta Instagram en Ajustes o revisa las métricas en Instagram Insights dentro de las primeras 24h.",
        resultsToolLabel: "Instagram Insights (24h)",
        resultsToolUrl: "https://business.facebook.com/latest/insights",
        canConfigureInApp: true,
        targetConnectionsSubTab: "social-apis",
      };
    }

    case "gmb": {
      const ok = isConn("google_business");
      return {
        stepId,
        connected: ok,
        canAutoReadMetrics: false,
        statusLabel: ok
          ? "Google Business / Make conectado"
          : "Publicación vía Make / Ficha Google",
        detailNote:
          "Consulta las visualizaciones y clics locales de la novedad directamente en Google Business Profile.",
        resultsToolLabel: "Google Business Profile",
        resultsToolUrl: "https://business.google.com/",
        canConfigureInApp: true,
        targetConnectionsSubTab: "social-apis",
      };
    }

    case "twitter":
      return {
        stepId,
        connected: false,
        canAutoReadMetrics: false,
        statusLabel: "Lectura manual (sin API gratuita de X)",
        detailNote:
          "Pega la URL del tweet o hilo publicado para tener acceso directo a X Analytics y registrar impresiones/clics.",
        resultsToolLabel: "X Analytics",
        resultsToolUrl: "https://analytics.x.com/",
        canConfigureInApp: false,
      };
  }
}
