import { useEffect, useState } from 'react';
import { OrganizerShell } from '../components/OrganizerShell';
import { useApp } from '../context/AppContext';
import { JudgePanel } from '../types/tournament';

export function JudgeAssignmentDetailsScreen() {
  const {
    competitions,
    selectedOrganizerCompId,
    judgeAssignments,
    replacementCandidates,
    selectedJudgeId,
    updateJudgeAssignment,
    assignCandidateToAssignment,
    navigate,
  } = useApp();

  const currentComp =
    competitions.find((c) => c.id === selectedOrganizerCompId) ?? competitions[0];

  const scopedJudges = judgeAssignments.filter((j) => j.competitionId === currentComp.id);
  const judge = scopedJudges.find((j) => j.id === selectedJudgeId) ?? scopedJudges[0];
  const scopedCandidates = replacementCandidates.filter(
    (c) => c.competitionId === currentComp.id
  );

  const [panel, setPanel] = useState<JudgePanel>(judge?.panel ?? currentComp.panels[0]);
  const [slot, setSlot] = useState<string>(judge?.slot ?? currentComp.judgeSlots[0]?.label ?? '');

  useEffect(() => {
    if (judge) {
      setPanel(judge.panel);
      setSlot(judge.slot);
    }
  }, [judge]);

  if (!judge) {
    return (
      <OrganizerShell activeNav="allocation" pageTitle="Детали назначения">
        <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-8 text-center">
          <p className="font-body text-body-md text-on-surface-variant">
            Назначение не найдено в текущем соревновании.
          </p>
          <button
            type="button"
            onClick={() => navigate('ai-judge-allocation')}
            className="mt-4 px-4 py-2 rounded bg-primary text-on-primary font-label text-label-lg"
          >
            К распределению судей
          </button>
        </div>
      </OrganizerShell>
    );
  }

  const slotOptions = Array.from(new Set(scopedJudges.filter(item => item.panel === panel).map(item => item.slot)));

  return (
    <OrganizerShell
      activeNav="allocation"
      pageTitle={`Назначение: ${judge.name}`}
      headerRight={
        <button
          type="button"
          onClick={() => navigate('ai-judge-allocation')}
          className="h-10 px-4 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low text-on-surface font-label text-label-lg inline-flex items-center gap-2 transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
            arrow_back
          </span>
          <span>К распределению судей</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-outline-variant/80">
            <div>
              <h2 className="font-title text-title-lg text-on-surface">{judge.name}</h2>
              <p className="mt-1 font-body text-body-md text-on-surface-variant">{judge.meta}</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-sm font-label text-label-md ${
                judge.confirmationStatus === 'Подтверждено'
                  ? 'bg-success-container text-on-success-container'
                  : judge.confirmationStatus === 'Отказ'
                    ? 'bg-error-container text-on-error-container'
                    : 'bg-warning-container text-on-warning-container'
              }`}
            >
              {judge.confirmationStatus}
            </span>
          </div>

          {judge.warningTitle && (
            <div className="p-4 rounded bg-warning-container/50 border border-warning/30 flex items-start gap-3">
              <span className="material-symbols-outlined text-warning shrink-0" aria-hidden="true">
                warning
              </span>
              <div>
                <h3 className="font-label text-label-lg text-on-warning-container">
                  {judge.warningTitle}
                </h3>
                {judge.warningDescription && (
                  <p className="mt-1 font-body text-body-sm text-on-warning-container">
                    {judge.warningDescription}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="detail-panel-select"
                className="font-label text-label-md text-on-surface"
              >
                Судейская коллегия
              </label>
              <select
                id="detail-panel-select"
                value={panel}
                onChange={(e) => {
                  setPanel(e.target.value);
                  setSlot(scopedJudges.find(item => item.panel === e.target.value)?.slot ?? '');
                }}
                className="h-11 px-3 rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
              >
                {currentComp.panels.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="detail-slot-select"
                className="font-label text-label-md text-on-surface"
              >
                Временной слот
              </label>
              <select
                id="detail-slot-select"
                value={slot}
                onChange={(e) => setSlot(e.target.value)}
                className="h-11 px-3 rounded border border-outline-variant bg-surface-container-lowest font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
              >
                {slotOptions.map((s) => {
                  const isAvailable = judge.availableSlots.includes(s);
                  return (
                    <option key={s} value={s}>
                      {s} {isAvailable ? '(доступен)' : '(вне доступности)'}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="font-body text-body-sm text-on-surface-variant">
              Доступные слоты судьи:{' '}
              {judge.availableSlots.length > 0 ? judge.availableSlots.join(', ') : 'не указаны'}
            </div>

            <button
              type="button"
              onClick={() => {
                updateJudgeAssignment(judge.id, panel, slot);
              }}
              className="h-10 px-5 rounded bg-primary hover:bg-primary-container text-on-primary font-label text-label-lg transition-colors duration-state-change"
            >
              Сохранить изменение
            </button>
          </div>
        </section>

        <section className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col gap-4">
          <div>
            <h2 className="font-title text-title-lg text-on-surface">Замена судьи на позиции</h2>
            <p className="mt-1 font-body text-body-sm text-on-surface-variant">
              Кандидаты для коллегии «{panel}» в слоте {slot}
            </p>
          </div>

          {scopedCandidates.length === 0 ? (
            <p className="font-body text-body-md text-on-surface-variant">
              Подходящих кандидатов для замены пока нет.
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              {scopedCandidates.map((cand) => {
                const fits = cand.availableSlots.includes(slot);
                return (
                  <div
                    key={cand.id}
                    className="p-4 rounded border border-outline-variant bg-surface-container-low/50 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-label text-label-lg text-on-surface">{cand.name}</div>
                        <div className="font-body text-body-sm text-on-surface-variant">
                          {cand.meta}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-sm font-label text-label-sm shrink-0 ${
                          fits
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {fits ? 'Доступен' : 'Вне слота'}
                      </span>
                    </div>

                    <div className="font-body text-body-sm text-on-surface-variant">
                      Слоты: {cand.availableSlots.join(', ')}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => assignCandidateToAssignment(judge.id, cand.id)}
                        className="px-3.5 py-1.5 rounded border border-primary text-primary hover:bg-lavender/50 font-label text-label-md transition-colors duration-state-change"
                      >
                        Заменить судью
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </OrganizerShell>
  );
}
