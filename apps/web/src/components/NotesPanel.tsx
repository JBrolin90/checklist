import { useState, type FormEvent } from 'react';
import type { JobNoteDto, SupportedLocale } from '@checklist/shared';
import { useLocale } from '../context/LocaleContext.js';

export interface NotesPanelProps {
  notes: JobNoteDto[];
  canAdd?: boolean;
  onAddNote?: (text: string, sourceLanguage: SupportedLocale) => Promise<void>;
}

export function NotesPanel({ notes, canAdd = false, onAddNote }: NotesPanelProps) {
  const { locale, t } = useLocale();
  const [showOriginalMap, setShowOriginalMap] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleOriginal = (noteId: string) => {
    setShowOriginalMap((prev) => ({ ...prev, [noteId]: !prev[noteId] }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onAddNote || !draft.trim()) return;
    setSaving(true);
    setError(null);
    try {
      await onAddNote(draft.trim(), locale);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('error.unknownError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="cl-stack">
      <h3 style={{ margin: 0 }}>{t('customer.notes')}</h3>

      {notes.length === 0 ? (
        <p className="cl-muted" style={{ margin: 0 }}>
          {t('common.empty')}
        </p>
      ) : (
        <ul className="cl-list">
          {notes.map((note) => {
            const showOriginal = Boolean(showOriginalMap[note.id]);
            const hasDiffTranslation =
              Boolean(note.translatedText) && note.translatedText !== note.originalText;
            const displayedText = showOriginal
              ? note.originalText
              : (note.translatedText ?? note.originalText);

            return (
              <li key={note.id} className="cl-list-item cl-stack" style={{ gap: 'var(--cl-space-1)' }}>
                <div className="cl-row-between">
                  <span className="cl-muted">
                    {note.sourceLanguage.toUpperCase()} · {new Date(note.createdAt).toLocaleTimeString()}
                  </span>
                  {hasDiffTranslation && (
                    <button
                      type="button"
                      className="cl-btn cl-btn-sm"
                      onClick={() => toggleOriginal(note.id)}
                    >
                      {showOriginal ? t('customer.showTranslated') : t('customer.showOriginal')}
                    </button>
                  )}
                </div>
                <p style={{ margin: 0 }}>{displayedText}</p>
                {note.translated === false && note.sourceLanguage !== locale && (
                  <span className="cl-muted">{t('customer.untranslatedIndicator')}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canAdd && onAddNote && (
        <form className="cl-stack" onSubmit={(e) => void handleSubmit(e)}>
          {error && <div className="cl-error">{error}</div>}
          <textarea
            className="cl-textarea"
            placeholder={t('employee.notePlaceholder')}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            required
          />
          <div>
            <button type="submit" className="cl-btn cl-btn-primary" disabled={saving || !draft.trim()}>
              {saving ? t('common.loading') : t('employee.addNote')}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
