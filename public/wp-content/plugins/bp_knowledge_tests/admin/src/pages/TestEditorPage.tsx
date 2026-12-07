import { useCallback, useEffect, useRef, useState } from 'react';
import type { Test } from '../api/types';
import {
  createTest,
  criticalUpdateTest,
  deleteTest,
  getTest,
  recordSavedVersion,
  updateTest,
} from '../api/catalog';
import {
  emptyDraftQuestion,
  loadDraftQuestions,
  reuseClientKeys,
  syncDraftQuestions,
  type DraftQuestion,
} from '../api/draft';
import { SaveConfirmDialog } from '../components/SaveConfirmDialog';
import { QuestionEditor } from '../components/QuestionEditor';

type Props = {
  testId: number | null;
  onBack: () => void;
  onCreated: (id: number) => void;
};

export function TestEditorPage({ testId, onBack, onCreated }: Props) {
  const isNew = testId === null;
  const [persistedId, setPersistedId] = useState<number | null>(testId);
  const [test, setTest] = useState<Test | null>(null);
  const [title, setTitle] = useState('');
  const [achievementArea, setAchievementArea] = useState('');
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [baseline, setBaseline] = useState<DraftQuestion[]>([]);
  const [savedTitle, setSavedTitle] = useState('');
  const [savedArea, setSavedArea] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [confirmCritical, setConfirmCritical] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [openKeys, setOpenKeys] = useState<Set<string>>(new Set());
  const skipNextLoad = useRef(false);
  const questionsRef = useRef<DraftQuestion[]>([]);
  questionsRef.current = questions;

  const applyLoaded = useCallback((loaded: Test, drafts: DraftQuestion[]) => {
    const stable = reuseClientKeys(questionsRef.current, drafts);
    const previous = questionsRef.current;
    setTest(loaded);
    setTitle(loaded.title);
    setAchievementArea(loaded.achievementArea ?? '');
    setSavedTitle(loaded.title);
    setSavedArea(loaded.achievementArea ?? '');
    setQuestions(stable);
    setBaseline(stable.map((row) => ({ ...row, answers: row.answers.map((answer) => ({ ...answer })) })));
    setOpenKeys((current) => {
      if (previous.length === 0) {
        return new Set(stable.map((row) => row.clientKey));
      }
      const next = new Set<string>();
      for (const row of stable) {
        if (current.has(row.clientKey)) {
          next.add(row.clientKey);
        }
      }
      return next;
    });
  }, []);

  const load = useCallback(async (id: number | null) => {
    if (id === null) {
      setTest(null);
      setTitle('');
      setAchievementArea('');
      setSavedTitle('');
      setSavedArea('');
      setQuestions([]);
      setBaseline([]);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      applyLoaded(await getTest(id), await loadDraftQuestions(id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить тест.');
    } finally {
      setBusy(false);
    }
  }, [applyLoaded]);

  useEffect(() => {
    if (skipNextLoad.current) {
      skipNextLoad.current = false;
      return;
    }
    setPersistedId(testId);
    load(testId);
  }, [testId, load]);

  const persistContent = async (
    id: number,
    knownTitle: string,
    knownArea: string,
    recordVersion: boolean,
  ) => {
    const area = achievementArea.trim();
    if (title.trim() !== knownTitle || area !== knownArea) {
      await updateTest(id, title.trim(), area || null);
    }
    await syncDraftQuestions(id, questions, baseline);
    if (recordVersion) {
      await recordSavedVersion(id);
    }
    applyLoaded(await getTest(id), await loadDraftQuestions(id));
  };

  const requestSaveTest = () => {
    if (title.trim() === '') {
      setError('Укажите название.');
      return;
    }
    setError(null);
    setConfirmSave(true);
  };

  const saveTest = async () => {
    setConfirmSave(false);
    setBusy(true);
    setError(null);
    try {
      let id = persistedId;
      let knownTitle = savedTitle;
      let knownArea = savedArea;
      const alreadySaved = id !== null;
      if (id === null) {
        const created = await createTest(title.trim(), achievementArea.trim() || undefined);
        id = created.id;
        knownTitle = created.title;
        knownArea = created.achievementArea ?? '';
        setPersistedId(id);
        skipNextLoad.current = true;
        onCreated(id);
      }
      await persistContent(id, knownTitle, knownArea, alreadySaved);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить.');
    } finally {
      setBusy(false);
    }
  };

  const runCriticalUpdate = async () => {
    if (persistedId === null) {
      setConfirmCritical(false);
      setError('Сначала сохраните тест.');
      return;
    }
    setConfirmCritical(false);
    setBusy(true);
    setError(null);
    try {
      await persistContent(persistedId, savedTitle, savedArea, false);
      const updated = await criticalUpdateTest(persistedId);
      setTest(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Не удалось выполнить критическое обновление.');
    } finally {
      setBusy(false);
    }
  };

  const removeTest = async () => {
    setConfirmDelete(false);
    if (persistedId === null) {
      onBack();
      return;
    }
    setBusy(true);
    try {
      await deleteTest(persistedId);
      onBack();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить.');
      setBusy(false);
    }
  };

  const replaceQuestion = (next: DraftQuestion) => {
    setQuestions((prev) => prev.map((row) => (row.clientKey === next.clientKey ? next : row)));
  };

  return (
    <div className="bp-kt-page">
      <header className="bp-kt-page__header">
        <button type="button" className="button" onClick={onBack}>
          ← Все тесты
        </button>
        <h1>{isNew ? 'Добавить тест' : 'Редактировать тест'}</h1>
        {!isNew && test !== null && (
          <span className="bp-kt-muted">Версия {test.version}</span>
        )}
      </header>

      <section className="bp-kt-card">
        <label>
          Название
          <input
            type="text"
            className="regular-text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Достижение за (область)
          <input
            type="text"
            className="regular-text"
            placeholder="например, PostgreSQL"
            value={achievementArea}
            onChange={(event) => setAchievementArea(event.target.value)}
          />
        </label>
        <p className="bp-kt-muted">
          Вопросы и ответы сохраняются на сервере только по кнопкам под списком вопросов.
        </p>
      </section>

      <section className="bp-kt-card">
        <header className="bp-kt-page__header">
          <h2>Вопросы</h2>
        </header>
        {questions.length === 0 && <p className="bp-kt-muted">Вопросов пока нет.</p>}
        {questions.map((question, index) => (
          <details
            key={question.clientKey}
            className="bp-kt-question-panel"
            open={openKeys.has(question.clientKey)}
            onToggle={(event) => {
              const isOpen = event.currentTarget.open;
              const key = question.clientKey;
              setOpenKeys((current) => {
                if (current.has(key) === isOpen) {
                  return current;
                }
                const next = new Set(current);
                if (isOpen) {
                  next.add(key);
                } else {
                  next.delete(key);
                }
                return next;
              });
            }}
          >
            <summary>Вопрос {index + 1}</summary>
            <QuestionEditor
              question={question}
              onChange={replaceQuestion}
              onRemove={() =>
                setQuestions((prev) => prev.filter((row) => row.clientKey !== question.clientKey))
              }
            />
          </details>
        ))}
        <div className="bp-kt-actions">
          <button
            type="button"
            className="bp-kt-btn-save"
            onClick={() => {
              const draft = emptyDraftQuestion();
              setOpenKeys((current) => new Set(current).add(draft.clientKey));
              setQuestions((prev) => [...prev, draft]);
            }}
            disabled={busy}
          >
            Добавить вопрос
          </button>
        </div>
      </section>

      <div className="bp-kt-actions">
        <button type="button" className="bp-kt-btn-save" onClick={requestSaveTest} disabled={busy}>
          Сохранить тест
        </button>
        <button
          type="button"
          className="button button-primary"
          onClick={() => setConfirmCritical(true)}
          disabled={busy || persistedId === null}
        >
          Критическое обновление
        </button>
        <button type="button" className="bp-kt-btn-delete" onClick={() => setConfirmDelete(true)} disabled={busy}>
          Удалить тест
        </button>
      </div>

      {error !== null && <p className="bp-kt-error">{error}</p>}

      <SaveConfirmDialog
        open={confirmSave}
        description="Вы уверены, что хотите сохранить тест?"
        busy={busy}
        onConfirm={saveTest}
        onCancel={() => setConfirmSave(false)}
      />
      <SaveConfirmDialog
        open={confirmCritical}
        description="Сданные результаты станут недействительными, медали будут сняты, версия теста увеличится. Несохранённые вопросы и ответы тоже будут записаны. Это действие нельзя отменить."
        busy={busy}
        onConfirm={runCriticalUpdate}
        onCancel={() => setConfirmCritical(false)}
      />
      <SaveConfirmDialog
        open={confirmDelete}
        description="Вы уверены, что хотите удалить тест и всё связанное содержимое?"
        busy={busy}
        onConfirm={removeTest}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
