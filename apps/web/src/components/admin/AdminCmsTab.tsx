'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  announceAdminTest,
  createAdminTest,
  fetchAdminTests,
  generateAdminMockAI,
  updateAdminTest,
  type AdminTestItem,
  type CefrLevel,
  type ExamModule,
} from '@/lib/api';

interface AdminCmsTabProps {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminCmsTab({ onNotify, onError }: AdminCmsTabProps) {
  const [tests, setTests] = useState<AdminTestItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [moduleCode, setModuleCode] = useState<'lesen' | 'hoeren' | 'schreiben' | 'sprechen'>('lesen');
  const [level, setLevel] = useState<CefrLevel>('B1');
  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [generatedJson, setGeneratedJson] = useState<Record<string, unknown> | null>(null);
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [autoAnnounce, setAutoAnnounce] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [announcingId, setAnnouncingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTests(await fetchAdminTests());
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Testlarni yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleGenerateAI = async () => {
    if (!topic.trim()) {
      onError('Avval AI uchun mavzu yozing (masalan: Ausbildung Germaniyada).');
      return;
    }
    setGenerating(true);
    try {
      const draft = await generateAdminMockAI({
        module_code: moduleCode,
        cefr_code: (level === 'A1' ? 'A2' : level) as 'A2' | 'B1' | 'B2' | 'C1',
        topic: topic.trim(),
      });
      setTitle(draft.title);
      setGeneratedJson(draft.prompt_json);
      const pjson = draft.prompt_json || {};
      const preview = String(
        pjson.passageDe || pjson.audioScriptDe || pjson.promptDe || pjson.introDe || ''
      );
      setPrompt(preview);
      onNotify(
        `AI qoralama tayyor (${draft.source}). Tekshirib «Saqlash va Nashr qilish» tugmasini bosing.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'AI bilan yaratib bo‘lmadi.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payloadJson: Record<string, unknown> | undefined = generatedJson
        ? { ...generatedJson, mock_pack: true }
        : undefined;
      if (payloadJson && prompt.trim()) {
        if (moduleCode === 'lesen') payloadJson.passageDe = prompt.trim();
        else if (moduleCode === 'hoeren') payloadJson.audioScriptDe = prompt.trim();
        else if (moduleCode === 'schreiben') payloadJson.promptDe = prompt.trim();
        else payloadJson.introDe = prompt.trim();
      }

      const created = await createAdminTest({
        module: (moduleCode === 'hoeren' ? 'horen' : moduleCode) as ExamModule,
        level,
        title: title.trim(),
        prompt_de: prompt.trim(),
        prompt_json: payloadJson,
        status,
      });

      if (autoAnnounce && status === 'published' && created.id) {
        try {
          const br = await announceAdminTest(created.id);
          onNotify(
            `Yangi Mock nashr etildi va Telegram’ga yuborildi (${br.sent}/${br.targeted}).`
          );
        } catch {
          onNotify('Yangi Mock nashr etildi, lekin Telegram e’lon yuborishda xatolik bo‘ldi.');
        }
      } else {
        onNotify('Yangi Mock topshirig‘i saqlandi.');
      }

      setTopic('');
      setTitle('');
      setPrompt('');
      setGeneratedJson(null);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Test yaratib bo‘lmadi.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (item: AdminTestItem) => {
    const next = item.status === 'published' ? 'draft' : 'published';
    try {
      await updateAdminTest(item.id, { status: next });
      onNotify(`Test holati: ${next}.`);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Yangilab bo‘lmadi.');
    }
  };

  const handleAnnounce = async (item: AdminTestItem) => {
    setAnnouncingId(item.id);
    try {
      const br = await announceAdminTest(item.id);
      onNotify(`Telegram e’lon yuborildi: ${br.sent} / ${br.targeted} foydalanuvchiga.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Telegram e’lon yuborib bo‘lmadi.');
    } finally {
      setAnnouncingId(null);
    }
  };

  const qCount = Array.isArray(generatedJson?.questions)
    ? (generatedJson.questions as unknown[]).length
    : 0;
  const pointCount = Array.isArray(generatedJson?.leitpunkte)
    ? (generatedJson.leitpunkte as unknown[]).length
    : 0;

  return (
    <div className="stack-md">
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="panel stack-sm"
        style={{ borderTop: '3px solid var(--accent)' }}
      >
        <div className="row-between row-wrap" style={{ gap: '0.5rem' }}>
          <h3 className="section-heading" style={{ margin: 0 }}>
            AI Mock Generator &amp; CMS (Dasturchisiz yangi Mock)
          </h3>
          <span className="tag font-mono">Haftalik ritm: 1× B1 + 1× B2</span>
        </div>

        <div className="sw-admin-filter-row">
          <select
            className="select"
            style={{ maxWidth: '170px', minHeight: '40px' }}
            value={moduleCode}
            onChange={(e) => {
              setModuleCode(e.target.value as 'lesen' | 'hoeren' | 'schreiben' | 'sprechen');
              setGeneratedJson(null);
            }}
          >
            <option value="lesen">Lesen (O‘qish)</option>
            <option value="hoeren">Hören (Tinglash)</option>
            <option value="schreiben">Schreiben (Yozish)</option>
            <option value="sprechen">Sprechen (Imtihon)</option>
          </select>
          <select
            className="select"
            style={{ maxWidth: '110px', minHeight: '40px' }}
            value={level}
            onChange={(e) => setLevel(e.target.value as CefrLevel)}
          >
            <option value="A2">A2</option>
            <option value="B1">B1</option>
            <option value="B2">B2</option>
            <option value="C1">C1</option>
          </select>
          <select
            className="select"
            style={{ maxWidth: '150px', minHeight: '40px' }}
            value={status}
            onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
          >
            <option value="published">Published (Jonli)</option>
            <option value="draft">Draft (Qoralama)</option>
          </select>
        </div>

        {/* AI Generator Bar */}
        <div
          className="row-wrap"
          style={{
            gap: '0.6rem',
            alignItems: 'center',
            padding: '0.8rem',
            borderRadius: '10px',
            backgroundColor: 'var(--surface-alt)',
            border: '1px solid var(--rule)',
          }}
        >
          <input
            className="input"
            style={{ flex: '1 1 260px', minHeight: '40px' }}
            placeholder="AI uchun mavzu: masalan, Ausbildung Germaniyada, Kvartira ijarasi..."
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-dark btn-sm"
            style={{ minHeight: '40px', whiteSpace: 'nowrap' }}
            disabled={generating}
            onClick={() => void handleGenerateAI()}
          >
            {generating ? 'AI yaratmoqda...' : 'AI bilan yaratish'}
          </button>
        </div>

        {generatedJson && (
          <div className="sw-admin-insight-card">
            <strong>AI strukturasi tayyor:</strong>{' '}
            {qCount > 0
              ? `${qCount} ta test savoli va o‘zbekcha izohlari bilan birga saqlanadi.`
              : pointCount > 0
                ? `${pointCount} ta Leitpunkte bandi bilan birga saqlanadi.`
                : 'Nashr qilinganda foydalanuvchilarda darhol YANGI belgisi bilan chiqadi.'}
          </div>
        )}

        <input
          className="input"
          required
          placeholder="Topshiriq sarlavhasi"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <textarea
          className="textarea"
          style={{ minHeight: '95px' }}
          required
          placeholder="Nemischa matn / audio skript / topshiriq ko‘rsatmasi"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />

        <div className="row-between row-wrap" style={{ gap: '0.75rem', alignItems: 'center' }}>
          <label className="row-wrap small" style={{ gap: '0.45rem', cursor: 'pointer', alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={autoAnnounce}
              onChange={(e) => setAutoAnnounce(e.target.checked)}
            />
            <span>Nashr qilgach Telegram’dagi barcha foydalanuvchilarga xabar yuborish</span>
          </label>

          <button
            type="submit"
            className="btn btn-primary btn-sm"
            style={{ minHeight: '42px' }}
            disabled={submitting}
          >
            {submitting ? 'Saqlanmoqda...' : 'Saqlash va Nashr qilish'}
          </button>
        </div>
      </form>

      <div className="sw-admin-table-wrap">
        <table className="sw-admin-table">
          <thead>
            <tr>
              <th>Modul</th>
              <th>Daraja</th>
              <th>Sarlavha</th>
              <th>Holat</th>
              <th>Amal</th>
            </tr>
          </thead>
          <tbody>
            {loading && tests.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem' }}>
                  Yuklanmoqda...
                </td>
              </tr>
            ) : tests.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem' }}>
                  Hozircha CMS orqali qo‘shilgan testlar yo‘q. Yuqorida AI bilan birinchi Mockni yarating.
                </td>
              </tr>
            ) : (
              tests.map((t) => (
                <tr key={t.id}>
                  <td>
                    <span className="sw-admin-pill sw-admin-pill-indigo">
                      {t.module === 'horen' ? 'hoeren' : t.module}
                    </span>
                  </td>
                  <td className="font-mono">{t.level}</td>
                  <td style={{ fontWeight: 600 }}>
                    <span>{t.title}</span>
                    {t.is_new && (
                      <span
                        className="font-mono"
                        style={{
                          marginLeft: '0.45rem',
                          fontSize: '0.62rem',
                          fontWeight: 800,
                          padding: '0.12rem 0.4rem',
                          borderRadius: '4px',
                          backgroundColor: 'var(--accent)',
                          color: '#FFFFFF',
                        }}
                      >
                        YANGI
                      </span>
                    )}
                  </td>
                  <td>
                    <span
                      className={`sw-admin-pill ${
                        t.status === 'published' ? 'sw-admin-pill-green' : 'sw-admin-pill-slate'
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td>
                    <div className="row-wrap" style={{ gap: '0.4rem' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => void handleToggle(t)}
                      >
                        {t.status === 'published' ? 'Draft qilish' : 'Nashr etish'}
                      </button>
                      {t.status === 'published' && (
                        <button
                          type="button"
                          className="btn btn-dark btn-sm"
                          disabled={announcingId === t.id}
                          onClick={() => void handleAnnounce(t)}
                        >
                          {announcingId === t.id ? '...' : 'Telegram e’lon'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
