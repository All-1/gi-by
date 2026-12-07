import { useState } from 'react';
import type { DraftQuestion } from '../api/draft';
import { nextKey } from '../api/draft';

export const NEW_QUESTION_PLACEHOLDER = 'Новый вопрос';

type Props = {
  question: DraftQuestion;
  onChange: (question: DraftQuestion) => void;
  onRemove: () => void;
};

export function QuestionEditor({ question, onChange, onRemove }: Props) {
  const [newAnswer, setNewAnswer] = useState('');
  const text = question.question === NEW_QUESTION_PLACEHOLDER ? '' : question.question;

  const addAnswer = () => {
    const label = newAnswer.trim();
    if (label === '') {
      return;
    }
    onChange({
      ...question,
      answers: [
        ...question.answers,
        {
          clientKey: nextKey('answer'),
          id: null,
          answer: label,
          isCorrect: false,
        },
      ],
    });
    setNewAnswer('');
  };

  const removeQuestion = () => {
    if (!window.confirm('Удалить этот вопрос и все его ответы?')) {
      return;
    }
    onRemove();
  };

  return (
    <div className="bp-kt-question">
      <div className="bp-kt-question__fields">
        <label>
          Вопрос
          <textarea
            value={text}
            placeholder={NEW_QUESTION_PLACEHOLDER}
            onChange={(event) => onChange({ ...question, question: event.target.value })}
            rows={3}
          />
        </label>
        <label>
          Пояснение
          <textarea
            value={question.explanation}
            onChange={(event) => onChange({ ...question, explanation: event.target.value })}
            rows={2}
          />
        </label>
        <label>
          Ссылка на материал
          <textarea
            value={question.reference}
            onChange={(event) => onChange({ ...question, reference: event.target.value })}
            rows={2}
          />
        </label>
      </div>

      <div className="bp-kt-answers">
        <h4>Ответы</h4>
        <ul className="bp-kt-answers__list">
          {question.answers.map((answer) => (
            <li key={answer.clientKey}>
              <div className="bp-kt-answers__line">
                <label className="bp-kt-answers__correct">
                  <input
                    type="checkbox"
                    checked={answer.isCorrect}
                    onChange={(event) =>
                      onChange({
                        ...question,
                        answers: question.answers.map((row) =>
                          row.clientKey === answer.clientKey
                            ? { ...row, isCorrect: event.target.checked }
                            : row,
                        ),
                      })
                    }
                  />
                  Верный
                </label>
                <input
                  type="text"
                  className="regular-text"
                  value={answer.answer}
                  onChange={(event) =>
                    onChange({
                      ...question,
                      answers: question.answers.map((row) =>
                        row.clientKey === answer.clientKey
                          ? { ...row, answer: event.target.value }
                          : row,
                      ),
                    })
                  }
                />
              </div>
              <button
                type="button"
                className="bp-kt-btn-delete"
                onClick={() =>
                  onChange({
                    ...question,
                    answers: question.answers.filter((row) => row.clientKey !== answer.clientKey),
                  })
                }
              >
                Удалить
              </button>
            </li>
          ))}
        </ul>
        <div className="bp-kt-answers__add">
          <input
            type="text"
            className="regular-text"
            placeholder="Новый вариант ответа"
            value={newAnswer}
            onChange={(event) => setNewAnswer(event.target.value)}
          />
          <button type="button" className="bp-kt-btn-save" onClick={addAnswer}>
            Добавить ответ
          </button>
        </div>
      </div>

      <div className="bp-kt-actions">
        <button type="button" className="bp-kt-btn-delete" onClick={removeQuestion}>
          Удалить вопрос
        </button>
      </div>
    </div>
  );
}
