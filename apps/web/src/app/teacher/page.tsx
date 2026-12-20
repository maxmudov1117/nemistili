'use client';

import React, { useState } from 'react';
import { useI18n } from '@/lib/i18n/context';
import type { CefrLevel, ExamModule, StudentRecord, TeacherClass } from '@/lib/api';

const INITIAL_CLASSES: TeacherClass[] = [
  { id: 'cls-b1-a', name: 'Toshkent B1-A (Kechki)', level: 'B1', inviteCode: 'SW-B1A-4921', studentCount: 16 },
  { id: 'cls-b2-b', name: 'Samarqand B2 Intensiv', level: 'B2', inviteCode: 'SW-B2I-8834', studentCount: 12 },
];

const INITIAL_STUDENTS: StudentRecord[] = [
  {
    id: 'st-1',
    name: 'Karimov Sardor',
    classId: 'cls-b1-a',
    module: 'sprechen',
    level: 'B1',
    aiScore: 74,
    finalScore: 74,
    overridden: false,
    submittedAt: '2026-12-01',
  },
  {
    id: 'st-2',
    name: 'Tursunova Madina',
    classId: 'cls-b1-a',
    module: 'schreiben',
    level: 'B1',
    aiScore: 68,
    finalScore: 72,
    overridden: true,
    overrideReason: 'Kommunikativ vazifa to‘liq bajarilgan.',
    submittedAt: '2026-12-01',
  },
  {
    id: 'st-3',
    name: 'Rahimov Jamshid',
    classId: 'cls-b2-b',
    module: 'sprechen',
    level: 'B2',
    aiScore: 79,
    finalScore: 79,
    overridden: false,
    submittedAt: '2026-11-30',
  },
  {
    id: 'st-4',
    name: 'Usmonova Zilola',
    classId: 'cls-b2-b',
    module: 'lesen',
    level: 'B2',
    aiScore: 84,
    finalScore: 84,
    overridden: false,
    submittedAt: '2026-11-29',
  },
];

export default function TeacherPage() {
  const { t, formatDate } = useI18n();
  const [classes] = useState<TeacherClass[]>(INITIAL_CLASSES);
  const [students, setStudents] = useState<StudentRecord[]>(INITIAL_STUDENTS);
  const [filterClass, setFilterClass] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Assignment form
  const [assignClass, setAssignClass] = useState<string>(INITIAL_CLASSES[0].id);
  const [assignModule, setAssignModule] = useState<ExamModule>('sprechen');
  const [assignLevel, setAssignLevel] = useState<CefrLevel>('B1');
  const [assignDue, setAssignDue] = useState<string>('2026-12-10');
  const [assignNotice, setAssignNotice] = useState<string>('');

  // AI Score Override drawer
  const [editingStudent, setEditingStudent] = useState<StudentRecord | null>(null);
  const [overrideScore, setOverrideScore] = useState<string>('');
  const [overrideReason, setOverrideReason] = useState<string>('');

  const filteredStudents =
    filterClass === 'all' ? students : students.filter((s) => s.classId === filterClass);

  const handleCopyCode = async (cls: TeacherClass) => {
    try {
      await navigator.clipboard.writeText(cls.inviteCode);
    } catch {
      // Fallback if clipboard blocked
    }
    setCopiedId(cls.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleCreateAssignment = (e: React.FormEvent) => {
    e.preventDefault();
    const clsName = classes.find((c) => c.id === assignClass)?.name ?? assignClass;
    setAssignNotice(
      `Topshiriq yaratildi: ${clsName} · ${assignModule.toUpperCase()} (${assignLevel}) · Muddat: ${assignDue}`
    );
  };

  const handleExportCsv = () => {
    const header = ['Student', 'Class', 'Module', 'Level', 'AI_Score', 'Final_Score', 'Overridden', 'Date'];
    const rows = filteredStudents.map((s) => [
      `"${s.name}"`,
      s.classId,
      s.module,
      s.level,
      String(s.aiScore),
      String(s.finalScore),
      s.overridden ? 'YES' : 'NO',
      s.submittedAt,
    ]);
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sprachwerk-report-${filterClass}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openOverride = (st: StudentRecord) => {
    setEditingStudent(st);
    setOverrideScore(String(st.finalScore));
    setOverrideReason(st.overrideReason ?? '');
  };

  const handleSaveOverride = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    const numeric = Math.max(0, Math.min(100, Number(overrideScore) || 0));
    setStudents((prev) =>
      prev.map((s) =>
        s.id === editingStudent.id
          ? {
              ...s,
              finalScore: numeric,
              overridden: true,
              overrideReason: overrideReason.trim() || 'O‘qituvchi tomonidan tasdiqlangan.',
            }
          : s
      )
    );
    setEditingStudent(null);
  };

  return (
    <div className="container stack-lg" style={{ paddingTop: '2.25rem', paddingBottom: '3rem' }}>
      <header className="stack-xs">
        <span className="kicker kicker-accent">{t.teacher.kicker}</span>
        <h1 className="display-title">{t.teacher.title}</h1>
      </header>

      {/* Top Grid: Classes & New Assignment */}
      <div className="grid-12">
        <section className="col-6 panel stack-md" style={{ marginBottom: '1rem' }} aria-labelledby="classes-heading">
          <h2 id="classes-heading" className="kicker">
            {t.teacher.classesTitle}
          </h2>
          <div className="stack-sm">
            {classes.map((cls) => (
              <div key={cls.id} className="row-between rule-all" style={{ padding: '0.875rem' }}>
                <div className="stack-xs">
                  <strong className="small">{cls.name}</strong>
                  <span className="font-mono xs muted">
                    {cls.level} · {cls.studentCount} o‘quvchi · KOD: <strong>{cls.inviteCode}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-outline btn-sm font-mono"
                  onClick={() => handleCopyCode(cls)}
                >
                  {copiedId === cls.id ? t.teacher.copied : t.teacher.copyCode}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="col-6 panel stack-md" style={{ marginBottom: '1rem' }} aria-labelledby="assign-heading">
          <h2 id="assign-heading" className="kicker">
            {t.teacher.newAssignmentTitle}
          </h2>
          <form onSubmit={handleCreateAssignment} className="stack-sm">
            <div className="grid-12" style={{ gap: '0.75rem' }}>
              <div className="col-6 field">
                <label htmlFor="assign-class" className="label">
                  {t.teacher.selectClass}
                </label>
                <select
                  id="assign-class"
                  className="select"
                  value={assignClass}
                  onChange={(e) => setAssignClass(e.target.value)}
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 field">
                <label htmlFor="assign-module" className="label">
                  {t.teacher.selectModule}
                </label>
                <select
                  id="assign-module"
                  className="select"
                  value={assignModule}
                  onChange={(e) => setAssignModule(e.target.value as ExamModule)}
                >
                  <option value="sprechen">Sprechen</option>
                  <option value="schreiben">Schreiben</option>
                  <option value="lesen">Lesen</option>
                  <option value="horen">Hören</option>
                </select>
              </div>
              <div className="col-6 field">
                <label htmlFor="assign-level" className="label">
                  {t.teacher.selectLevel}
                </label>
                <select
                  id="assign-level"
                  className="select"
                  value={assignLevel}
                  onChange={(e) => setAssignLevel(e.target.value as CefrLevel)}
                >
                  <option value="A2">A2</option>
                  <option value="B1">B1</option>
                  <option value="B2">B2</option>
                  <option value="C1">C1</option>
                </select>
              </div>
              <div className="col-6 field">
                <label htmlFor="assign-due" className="label">
                  {t.teacher.dueDate}
                </label>
                <input
                  id="assign-due"
                  type="date"
                  className="input font-mono"
                  value={assignDue}
                  onChange={(e) => setAssignDue(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" className="btn btn-dark">
              {t.teacher.createAssignment}
            </button>

            {assignNotice && (
              <p role="status" aria-live="polite" className="font-mono xs" style={{ color: 'var(--accent)' }}>
                {assignNotice}
              </p>
            )}
          </form>
        </section>
      </div>

      {/* Student Progress Grid + CSV Export */}
      <section className="stack-sm" aria-labelledby="students-heading">
        <div className="row-between">
          <h2 id="students-heading" className="kicker">
            {t.teacher.studentsTitle}
          </h2>
          <div className="row-wrap">
            <select
              aria-label="Filter by class"
              className="select"
              style={{ width: 'auto', minHeight: '36px' }}
              value={filterClass}
              onChange={(e) => setFilterClass(e.target.value)}
            >
              <option value="all">Barcha guruhlar</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-outline btn-sm font-mono" onClick={handleExportCsv}>
              {t.teacher.exportCsv}
            </button>
          </div>
        </div>

        <div className="table-wrap surface rule-all">
          <table className="swiss-table">
            <thead>
              <tr>
                <th>O‘quvchi</th>
                <th>Modul</th>
                <th>Daraja</th>
                <th>AI Ball</th>
                <th>Yakuniy Ball</th>
                <th>Sana</th>
                <th>Nazorat</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((st) => (
                <tr key={st.id}>
                  <td style={{ fontWeight: 500 }}>
                    {st.name}
                    {st.overridden && (
                      <div className="xs" style={{ color: 'var(--accent)', marginTop: '2px' }}>
                        {t.teacher.teacherVerified}
                      </div>
                    )}
                  </td>
                  <td className="font-mono xs">{st.module.toUpperCase()}</td>
                  <td className="font-mono small">{st.level}</td>
                  <td className="font-mono small muted">{st.aiScore}/100</td>
                  <td className="font-mono small" style={{ fontWeight: 600 }}>
                    {st.finalScore}/100
                  </td>
                  <td className="font-mono xs muted">{formatDate(st.submittedAt)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm font-mono"
                      onClick={() => openOverride(st)}
                    >
                      {t.teacher.overrideBtn}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* AI Score Override Drawer */}
      {editingStudent && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="override-drawer-title"
        >
          <div className="drawer-panel">
            <div className="row-between rule-b" style={{ paddingBottom: '0.75rem' }}>
              <span className="kicker kicker-accent">AUDIT · SCORE OVERRIDE</span>
              <button
                type="button"
                className="btn btn-ghost btn-sm font-mono"
                onClick={() => setEditingStudent(null)}
              >
                {t.nav.close}
              </button>
            </div>

            <h2 id="override-drawer-title" className="section-heading">
              {t.teacher.overrideTitle}
            </h2>

            <div className="panel stack-xs">
              <strong>{editingStudent.name}</strong>
              <span className="font-mono xs muted">
                {editingStudent.module.toUpperCase()} · {editingStudent.level} · {t.teacher.aiScore}:{' '}
                <strong>{editingStudent.aiScore}/100</strong>
              </span>
            </div>

            <form onSubmit={handleSaveOverride} className="stack-md">
              <div className="field">
                <label htmlFor="override-score-input" className="label">
                  {t.teacher.newScore}
                </label>
                <input
                  id="override-score-input"
                  type="number"
                  min={0}
                  max={100}
                  className="input font-mono"
                  value={overrideScore}
                  onChange={(e) => setOverrideScore(e.target.value)}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="override-reason-input" className="label">
                  {t.teacher.reasonLabel}
                </label>
                <textarea
                  id="override-reason-input"
                  className="textarea"
                  style={{ minHeight: '110px' }}
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  required
                />
              </div>

              <div className="row-wrap">
                <button type="submit" className="btn btn-primary">
                  {t.teacher.saveOverride}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setEditingStudent(null)}
                >
                  {t.teacher.cancel}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
