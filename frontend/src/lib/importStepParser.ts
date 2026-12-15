import type {
  BlogArticlePayload,
  CampaignKit,
  CampaignStepId,
  CarouselSlidePayload,
  InstagramStoryPayload,
  ReelItemPayload,
} from "@/types/engine";

function tryExtractJson(raw: string): unknown | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [fenced ? fenced[1].trim() : "", trimmed];

  for (const cand of candidates) {
    if (!cand) continue;
    try {
      return JSON.parse(cand);
    } catch {
      const objStart = cand.indexOf("{");
      const objEnd = cand.lastIndexOf("}");
      if (objStart >= 0 && objEnd > objStart) {
        try {
          return JSON.parse(cand.slice(objStart, objEnd + 1));
        } catch {
          // continue
        }
      }
      const arrStart = cand.indexOf("[");
      const arrEnd = cand.lastIndexOf("]");
      if (arrStart >= 0 && arrEnd > arrStart) {
        try {
          return JSON.parse(cand.slice(arrStart, arrEnd + 1));
        } catch {
          // continue
        }
      }
    }
  }
  return null;
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function extractHashtagsFromText(text: string): string[] {
  const matches = text.match(/#[a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ_]{2,28}/g) || [];
  return Array.from(new Set(matches)).slice(0, 6);
}

export function parseImprovedStepOutput(
  step: CampaignStepId,
  rawInput: string,
  currentKit: CampaignKit
): { patch: Partial<CampaignKit>; summary: string } {
  const text = (rawInput || "").trim();
  if (!text) {
    throw new Error("Pega primero la respuesta devuelta por Claude, ChatGPT, Gemini o Codex.");
  }

  const parsedJson = tryExtractJson(text);
  const obj = asRecord(parsedJson);

  switch (step) {
    case "article": {
      const prev = currentKit.article_payload || {};
      if (obj) {
        const faqsRaw = Array.isArray(obj.faq_items) ? obj.faq_items : prev.faq_items || [];
        const faqs = faqsRaw
          .map((item) => {
            const f = asRecord(item);
            return f
              ? { question: String(f.question || "").trim(), answer: String(f.answer || "").trim() }
              : null;
          })
          .filter((x): x is { question: string; answer: string } => Boolean(x?.question && x?.answer));

        const nextArticle: BlogArticlePayload = {
          ...prev,
          title: String(obj.title || prev.title || ""),
          seo_title: String(obj.seo_title || prev.seo_title || ""),
          description: String(obj.description || prev.description || ""),
          answer_first: String(obj.answer_first || prev.answer_first || ""),
          keyword: String(obj.keyword || prev.keyword || ""),
          servicio_relacionado: String(obj.servicio_relacionado || prev.servicio_relacionado || ""),
          body_markdown: String(obj.body_markdown || prev.body_markdown || ""),
          faq_items: faqs,
        };
        return {
          patch: { article_payload: nextArticle },
          summary: "Artículo del blog actualizado desde JSON.",
        };
      }

      // Markdown fallback (with optional YAML frontmatter)
      let body = text.replace(/^```(?:markdown|md)?\s*/i, "").replace(/```$/, "").trim();
      const fmMatch = body.match(/^---\s*\n([\s\S]*?)\n---\s*\n([\s\S]*)$/);
      const meta: Record<string, string> = {};
      if (fmMatch) {
        for (const line of fmMatch[1].split("\n")) {
          const kv = line.match(/^([a-zA-Z0-9_]+)\s*:\s*"?(.*?)"?\s*$/);
          if (kv) meta[kv[1]] = kv[2];
        }
        body = fmMatch[2].trim();
      }
      const h1Match = body.match(/^#\s+(.+)$/m);
      const nextArticle: BlogArticlePayload = {
        ...prev,
        title: meta.title || (h1Match ? h1Match[1].trim() : prev.title || ""),
        seo_title: meta.seoTitle || prev.seo_title || "",
        description: meta.description || prev.description || "",
        answer_first: meta.answerFirst || prev.answer_first || "",
        keyword: meta.keyword || prev.keyword || "",
        body_markdown: body,
      };
      return {
        patch: { article_payload: nextArticle },
        summary: "Artículo Markdown importado en la vista previa.",
      };
    }

    case "linkedin": {
      const prev = currentKit.linkedin_payload || {};
      if (obj) {
        return {
          patch: {
            linkedin_payload: {
              ...prev,
              hook: String(obj.hook ?? prev.hook ?? ""),
              post_body: String(obj.post_body ?? prev.post_body ?? ""),
              first_comment: String(obj.first_comment ?? prev.first_comment ?? ""),
              hashtags: Array.isArray(obj.hashtags)
                ? obj.hashtags.map(String)
                : prev.hashtags || [],
            },
          },
          summary: "Post de LinkedIn actualizado desde JSON.",
        };
      }

      const lines = text.split(/\r?\n/).map((l) => l.trimEnd());
      const nonEmpty = lines.filter((l) => l.trim().length > 0);
      if (nonEmpty.length === 0) throw new Error("No se detectó texto válido para LinkedIn.");
      const hook = nonEmpty[0].replace(/^hook\s*:\s*/i, "").slice(0, 135);
      const rest = nonEmpty.slice(1).join("\n\n").trim() || nonEmpty[0];
      const tags = extractHashtagsFromText(text);
      return {
        patch: {
          linkedin_payload: {
            ...prev,
            hook,
            post_body: rest,
            hashtags: tags.length > 0 ? tags : prev.hashtags,
          },
        },
        summary: "Post de LinkedIn importado desde texto.",
      };
    }

    case "reels": {
      const prevList = currentKit.reels_payload || [];
      const arr = Array.isArray(parsedJson)
        ? parsedJson
        : obj && Array.isArray(obj.reels)
          ? obj.reels
          : null;
      if (arr && arr.length > 0) {
        const mapped: ReelItemPayload[] = arr
          .map((item, idx): ReelItemPayload | null => {
            const r = asRecord(item);
            if (!r) return null;
            const prevItem = prevList[idx];
            return {
              reel_id: String(r.reel_id || prevItem?.reel_id || `reel-${idx + 1}`),
              angle_title: String(r.angle_title || prevItem?.angle_title || `Reel ${idx + 1}`),
              hook_0_3s: String(r.hook_0_3s || prevItem?.hook_0_3s || ""),
              duration_target_sec: Number(r.duration_target_sec || prevItem?.duration_target_sec || 45),
              blocks: Array.isArray(r.blocks) ? (r.blocks as ReelItemPayload["blocks"]) : prevItem?.blocks || [],
              instagram_caption: String(r.instagram_caption || prevItem?.instagram_caption || ""),
              tiktok_caption: String(r.tiktok_caption || prevItem?.tiktok_caption || ""),
              youtube_shorts_title: String(r.youtube_shorts_title || prevItem?.youtube_shorts_title || "").slice(0, 60),
              youtube_shorts_description: String(
                r.youtube_shorts_description || prevItem?.youtube_shorts_description || ""
              ),
              raw_media_url: prevItem?.raw_media_url || "",
              master_media_url: prevItem?.master_media_url || "",
              external_master_media_url: prevItem?.external_master_media_url,
              external_stream_url: prevItem?.external_stream_url,
              external_source_tool: prevItem?.external_source_tool,
              selected_video_version: prevItem?.selected_video_version,
              qc_status: prevItem?.qc_status || "PENDING",
            };
          })
          .filter((x): x is ReelItemPayload => x !== null);
        if (mapped.length > 0) {
          return {
            patch: { reels_payload: mapped },
            summary: `${mapped.length} guión/es de Reels actualizados.`,
          };
        }
      }

      if (prevList.length > 0) {
        const paras = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
        const first = prevList[0];
        const updatedFirst: ReelItemPayload = {
          ...first,
          hook_0_3s: paras[0]?.slice(0, 140) || first.hook_0_3s,
          blocks: first.blocks.map((b, idx) => ({
            ...b,
            audio_voiceover: paras[idx] || b.audio_voiceover,
          })),
        };
        return {
          patch: { reels_payload: [updatedFirst, ...prevList.slice(1)] },
          summary: "Guión del Reel 1 actualizado con el texto pegado.",
        };
      }
      throw new Error("Para Reels pega el JSON devuelto por la IA o genera primero los borradores.");
    }

    case "carousel": {
      const prev = currentKit.carousel_payload || {};
      if (obj && Array.isArray(obj.slides)) {
        const slides: CarouselSlidePayload[] = obj.slides
          .map((item, idx): CarouselSlidePayload | null => {
            const s = asRecord(item);
            if (!s) return null;
            return {
              slide_number: idx + 1,
              role: String(s.role || (idx === 0 ? "COVER" : "VALUE")),
              headline: String(s.headline || "").trim(),
              body: String(s.body || "").trim(),
            };
          })
          .filter((x): x is CarouselSlidePayload => Boolean(x && (x.headline || x.body)));
        return {
          patch: {
            carousel_payload: {
              ...prev,
              slides: slides.length > 0 ? slides : prev.slides,
              caption: String(obj.caption ?? prev.caption ?? ""),
              hashtags: Array.isArray(obj.hashtags)
                ? obj.hashtags.map(String)
                : prev.hashtags || [],
            },
          },
          summary: `Carrusel actualizado (${slides.length} slides).`,
        };
      }

      const blocks = text.split(/(?=^(?:#+\s*)?Slide\s+\d+)/im).map((b) => b.trim()).filter(Boolean);
      if (blocks.length >= 2) {
        const slides: CarouselSlidePayload[] = blocks.map((blk, idx) => {
          const lines = blk.split("\n").map((l) => l.trim()).filter(Boolean);
          const headline = (lines[1] || lines[0]).replace(/^(?:#+\s*)?Slide\s+\d+[^:]*:?\s*/i, "");
          const body = lines.slice(lines.length > 1 ? 2 : 1).join(" ") || headline;
          return {
            slide_number: idx + 1,
            role: idx === 0 ? "COVER" : idx === blocks.length - 1 ? "CTA" : "VALUE",
            headline: headline.slice(0, 65),
            body: body.slice(0, 190),
          };
        });
        return {
          patch: { carousel_payload: { ...prev, slides } },
          summary: `Importadas ${slides.length} slides al carrusel.`,
        };
      }
      return {
        patch: { carousel_payload: { ...prev, caption: text } },
        summary: "Caption del carrusel actualizado.",
      };
    }

    case "email": {
      const prev = currentKit.email_payload || {};
      if (obj) {
        const subs = Array.isArray(obj.subject_options)
          ? obj.subject_options.map(String).filter(Boolean).slice(0, 3)
          : prev.subject_options || [];
        return {
          patch: {
            email_payload: {
              ...prev,
              subject_options: subs,
              selected_subject: String(obj.selected_subject || subs[0] || prev.selected_subject || ""),
              preview_text: String(obj.preview_text ?? prev.preview_text ?? ""),
              body_markdown: String(obj.body_markdown ?? prev.body_markdown ?? ""),
              cta_label: String(obj.cta_label ?? prev.cta_label ?? "Leer el artículo completo →"),
            },
          },
          summary: "Email resumen actualizado desde JSON.",
        };
      }

      const subjectMatch = text.match(/^Asunto\s*:\s*(.+)$/im);
      const previewMatch = text.match(/^Preview(?:\s*text)?\s*:\s*(.+)$/im);
      const cleanedBody = text
        .replace(/^Asunto\s*:\s*.+$/im, "")
        .replace(/^Preview(?:\s*text)?\s*:\s*.+$/im, "")
        .trim();
      return {
        patch: {
          email_payload: {
            ...prev,
            selected_subject: subjectMatch ? subjectMatch[1].trim() : prev.selected_subject,
            preview_text: previewMatch ? previewMatch[1].trim() : prev.preview_text,
            body_markdown: cleanedBody || prev.body_markdown,
          },
        },
        summary: "Email resumen importado en la vista previa.",
      };
    }

    case "stories": {
      const prevList = currentKit.stories_payload || [];
      const arr = Array.isArray(parsedJson)
        ? parsedJson
        : obj && Array.isArray(obj.stories)
          ? obj.stories
          : null;
      if (arr && arr.length >= 2) {
        const stories: InstagramStoryPayload[] = arr
          .map((item, idx, list): InstagramStoryPayload | null => {
            const s = asRecord(item);
            if (!s) return null;
            const isFirst = idx === 0;
            const isLast = idx === list.length - 1;
            return {
              story_number: idx + 1,
              story_type: isFirst ? "POLL" : isLast ? "CTA_LINK" : "VALUE",
              headline: String(s.headline || `Story ${idx + 1}`),
              on_screen_text: String(s.on_screen_text || ""),
              visual_hint: String(s.visual_hint || "Fondo vertical limpio."),
              poll_question: isFirst ? String(s.poll_question || "") : "",
              poll_options: isFirst && Array.isArray(s.poll_options) ? s.poll_options.map(String) : [],
              link_sticker_label: isLast ? String(s.link_sticker_label || "Leer artículo completo") : "",
              link_url: isLast ? String(s.link_url || currentKit.article_url) : "",
            };
          })
          .filter((x): x is InstagramStoryPayload => x !== null);
        return {
          patch: { stories_payload: stories },
          summary: `${stories.length} Stories importadas correctamente.`,
        };
      }

      const chunks = text.split(/\n-{3,}\n/).map((c) => c.trim()).filter(Boolean);
      if (chunks.length >= 2 && prevList.length >= 2) {
        const updated = chunks.slice(0, 5).map((txt, idx, arrChunks) => {
          const base = prevList[Math.min(idx, prevList.length - 1)];
          return {
            ...base,
            story_number: idx + 1,
            story_type: idx === 0 ? "POLL" : idx === arrChunks.length - 1 ? "CTA_LINK" : "VALUE",
            on_screen_text: txt.replace(/^STORY\s+\d+[^\n]*\n?/i, "").trim(),
          };
        });
        return {
          patch: { stories_payload: updated },
          summary: `${updated.length} Stories actualizadas desde texto.`,
        };
      }
      throw new Error("Pega el JSON de Stories o separa cada Story con `---`.");
    }

    case "gmb": {
      const prev = currentKit.gmb_payload || {};
      const summaryText = obj ? String(obj.summary_text || "").trim() : text;
      const trimmed = summaryText.slice(0, 1500);
      return {
        patch: {
          gmb_payload: {
            ...prev,
            summary_text: trimmed,
            cta_type: obj && obj.cta_type ? String(obj.cta_type) : prev.cta_type || "LEARN_MORE",
            char_count: trimmed.length,
            word_count: trimmed ? trimmed.split(/\s+/).length : 0,
          },
        },
        summary: "Novedad de Google Business actualizada.",
      };
    }

    case "twitter": {
      const prev = currentKit.twitter_payload || {};
      let tweets: string[] = [];
      let hashtags = prev.hashtags || ["#Pymes", "#IA"];
      if (obj && Array.isArray(obj.tweets)) {
        tweets = obj.tweets.map((t) => String(t).trim().slice(0, 280)).filter(Boolean).slice(0, 3);
        if (Array.isArray(obj.hashtags)) hashtags = obj.hashtags.map(String);
      } else {
        tweets = text
          .split(/\n-{3,}\n|\n(?=\[\d+\/\d+\])/)
          .map((t) => t.replace(/^\[\d+\/\d+\]\s*/m, "").trim().slice(0, 280))
          .filter(Boolean)
          .slice(0, 3);
      }
      if (tweets.length === 0) throw new Error("No se detectaron tuits válidos.");
      return {
        patch: {
          twitter_payload: {
            ...prev,
            mode: tweets.length === 1 ? "single" : "thread",
            thread_count: tweets.length,
            tweets,
            hashtags,
          },
        },
        summary: tweets.length === 1 ? "Tweet simple actualizado." : `Hilo de ${tweets.length} tweets actualizado.`,
      };
    }
  }
}
