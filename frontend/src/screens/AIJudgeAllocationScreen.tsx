import { useState } from 'react';
import { OrganizerShell } from '../components/OrganizerShell';
import { useApp } from '../context/AppContext';
import { JudgePanel } from '../types/tournament';

export function AIJudgeAllocationScreen() {
  const {
    competitions,
    selectedOrganizerCompId,
    judgeAssignments,
    replacementCandidates,
    aiDraftStateByComp,
    recalculateAIDraft,
    approveAIDraft,
    openJudgeDetails,
    assignCandidateToAssignment,
    assignCandidateToPanelSlot,
    schedules, externalAdvice, askAI, markContact, updateOrganizerApplicationStatus, busy, canChange,
  } = useApp();

  const currentComp =
    competitions.find((c) => c.id === selectedOrganizerCompId) ?? competitions[0];

  const scopedAssignments = judgeAssignments.filter(
    (j) => j.competitionId === currentComp.id
  );
  const scopedCandidates = replacementCandidates.filter(
    (c) => c.competitionId === currentComp.id
  );

  const slotOptions = Array.from(
    new Set([
      ...scopedAssignments.map((a) => a.slot),
    ])
  );

  const [selectedSlotFilter, setSelectedSlotFilter] = useState<string>('all');
  const [selectedPanelFilter, setSelectedPanelFilter] = useState<'all' | JudgePanel>('all');
  const [showAiExplanation, setShowAiExplanation] = useState(false);
  const [assignModalTarget, setAssignModalTarget] = useState<{
    assignmentId?: string;
    panel: JudgePanel;
    slot: string;
  } | null>(null);

  const draftState = aiDraftStateByComp[currentComp.id] ?? 'ready';
  const schedule = schedules[currentComp.id];

  const visibleSlots =
    selectedSlotFilter === 'all' ? slotOptions : slotOptions.filter((s) => s === selectedSlotFilter);

  const visiblePanels =
    selectedPanelFilter === 'all'
      ? currentComp.panels
      : currentComp.panels.filter((p) => p === selectedPanelFilter);

  const activeAssigned = scopedAssignments.filter((a) => !a.isUnfilledSlot);
  const unfilledPositions = scopedAssignments.filter((a) => a.isUnfilledSlot);
  const conflictCount = activeAssigned.filter((a) => a.conflictTone === 'warning').length;

  return (
    <OrganizerShell
      activeNav="allocation"
      pageTitle="Распределение судей"
      headerRight={
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => recalculateAIDraft(currentComp.id)} disabled={busy || !canChange || !schedule?.games.length}
            className="h-10 px-4 rounded border border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low text-on-surface font-label text-label-lg inline-flex items-center gap-2 transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              autorenew
            </span>
            <span>Пересчитать распределение</span>
          </button>

          <button
            type="button"
            onClick={() => approveAIDraft(currentComp.id)} disabled={busy || !canChange || !schedule?.games.length || draftState === 'approved'}
            className="h-10 px-4 rounded bg-primary hover:bg-primary-container text-on-primary font-label text-label-lg inline-flex items-center gap-2 transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              verified
            </span>
            <span>
              {draftState === 'approved' ? 'Распределение утверждено' : 'Утвердить распределение'}
            </span>
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {schedule?.notice && <p role="status" className="rounded bg-warning-container p-3">{schedule.notice}</p>}
        {externalAdvice && schedule?.games.length > 0 && (
          <section aria-label="Разбор ИИ" className="rounded-md border border-primary/25 bg-lavender/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-title text-title-md">Разбор ИИ</h2>
              <button type="button" disabled={busy} onClick={() => askAI(currentComp.id)}
                className="rounded bg-primary px-4 py-2 text-on-primary font-label text-label-lg disabled:opacity-50">Получить разбор ИИ</button>
            </div>
            {schedule.analysisError && <p role="alert" className="mt-2 text-error">{schedule.analysisError}</p>}
            {schedule.insight && (
              <div aria-live="polite" className="mt-3 flex flex-col gap-2 font-body text-body-md">
                {schedule.insight.applicationId && <>
                  <p>ИИ предлагает рассмотреть заявку №{schedule.insight.applicationId} · {schedule.insight.applicationName}.</p>
                  <p>По расчёту сервиса: основных назначений +{schedule.insight.main}, игр с резервом +{schedule.insight.reserve}.</p>
                  {canChange && <button type="button" disabled={busy}
                    onClick={() => updateOrganizerApplicationStatus(schedule.insight.applicationId!, 'Принята')}
                    className="self-start rounded border border-primary px-3 py-1.5 text-primary">Одобрить заявку</button>}
                </>}
                {schedule.insight.gameId && schedule.actions.filter(action => action.game === schedule.insight?.gameId).map(action =>
                  <p key={action.key}><strong>{action.aiAction ? 'Совет ИИ' : 'Совет по правилам'}:</strong> {action.aiAction || action.fallback}</p>
                )}
                {schedule.insight.risk && <p>Игра №{schedule.insight.risk.game} · прогноз дефицита: {schedule.insight.risk.remaining}.</p>}
              </div>
            )}
          </section>
        )}
      {schedule?.actions.length > 0 && (
        <section className="mt-6 grid gap-3">
          <h2 className="font-title text-title-lg">Рекомендации по проблемным окнам</h2>
          {schedule.actions.map(action => (
            <article key={action.key} className="rounded border border-outline-variant bg-surface-container-lowest p-4">
              <h3 className="font-label text-label-lg">{schedule.games.find(game => game.id === action.game)?.panel} · {schedule.games.find(game => game.id === action.game)?.slot} · {action.role}</h3>
              <p className="mt-2">{action.problem}</p>
              <p className="my-2 rounded bg-lavender p-3 font-body text-body-md">
                <strong>{action.aiAction ? 'Рекомендация ИИ' : 'Рекомендация по правилам'}</strong><br />
                {action.aiAction || action.fallback}
              </p>
              {action.options.length > 0 && <details><summary className="cursor-pointer text-primary font-label">Кандидаты и тексты обращений</summary>
              {[...action.options].sort((a, b) => Number(b.key === action.aiOption) - Number(a.key === action.aiOption)).map(option => <div key={option.key} className="mt-3 border-t border-outline-variant pt-3">
                <p className="font-label">{option.name ? `${option.name} · ${option.email}` : option.email}{action.aiOption === option.key && <span className="ml-2 text-primary">Рекомендует ИИ</span>}</p>
                <p className="text-body-sm text-on-surface-variant">{option.basis}</p>
                {option.reason && <p className="my-1 rounded bg-lavender p-2">Совет ИИ · {option.reason}</p>}
                <p className="my-2">{option.text}</p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={() => navigator.clipboard.writeText(option.text).then(
                    () => undefined, () => window.prompt('Скопируйте сообщение', option.text)
                  )} className="text-primary underline">Скопировать сообщение</button>
                  <button type="button" disabled={busy} className="text-primary underline"
                    onClick={() => markContact(currentComp.id, action.key, option.key, action.choice === option.key)}>
                    {action.choice === option.key ? 'Убрать отметку для связи' : 'Отметить для связи'}
                  </button>
                </div>
              </div>)}
              </details>}
            </article>
          ))}
        </section>
      )}
        <section
          className={`rounded-md border p-4 flex flex-col gap-3 ${
            draftState === 'approved'
              ? 'bg-success-container/40 border-success/30'
              : 'bg-lavender/50 border-primary/25'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <span
                className={`material-symbols-outlined text-title-lg shrink-0 ${
                  draftState === 'approved' ? 'text-success' : 'text-primary'
                }`}
                aria-hidden="true"
              >
                {draftState === 'approved' ? 'task_alt' : 'auto_awesome'}
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-title text-title-md text-on-surface">
                    {draftState === 'approved'
                      ? 'Распределение судей утверждено'
                      : 'Черновик распределения судейских коллегий'}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-sm font-label text-label-sm ${
                      draftState === 'approved'
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {draftState === 'approved' ? 'Утверждено' : 'Черновик (ожидает утверждения)'}
                  </span>
                </div>
                <p className="mt-1 font-body text-body-sm text-on-surface-variant">
                  Назначено судей: <strong className="tabular-nums">{activeAssigned.length}</strong> •
                  Вакантных позиций: <strong className="tabular-nums">{unfilledPositions.length}</strong> •
                  Предупреждений о доступности/заменах:{' '}
                  <strong className="tabular-nums">{conflictCount}</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAiExplanation((prev) => !prev)}
              className="font-label text-label-md text-primary hover:underline shrink-0"
            >
              {showAiExplanation
                ? 'Скрыть критерии автоподбора'
                : 'Как работает черновик автоподбора'}
            </button>
          </div>

          {showAiExplanation && (
            <div className="pt-3 border-t border-outline-variant/60 font-body text-body-sm text-on-surface-variant">
              Алгоритм начинает с игр, где меньше доступных одобренных судей. При подборе учитывает
              рейтинг и текущую нагрузку. Один судья не может получить пересекающиеся назначения.
              Резерв подбирается после основного состава. Для соседних окон сначала запрашивают согласие судьи.
            </div>
          )}
        </section>

        <section className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedSlotFilter}
              onChange={(e) => setSelectedSlotFilter(e.target.value)}
              aria-label="Фильтр по временному слоту"
              className="h-10 px-3 rounded border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="all">Все временные слоты</option>
              {slotOptions.map((slot) => (
                <option key={slot} value={slot}>
                  Слот {slot}
                </option>
              ))}
            </select>

            <select
              value={selectedPanelFilter}
              onChange={(e) => setSelectedPanelFilter(e.target.value as 'all' | JudgePanel)}
              aria-label="Фильтр по коллегии"
              className="h-10 px-3 rounded border border-outline-variant bg-surface-container-lowest font-label text-label-md text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="all">Все судейские коллегии</option>
              {currentComp.panels.map((panel) => (
                <option key={panel} value={panel}>
                  {panel}
                </option>
              ))}
            </select>
          </div>
        </section>

        <div className="flex flex-col gap-6">
          {visibleSlots.map((slotLabel) => (
            <section
              key={slotLabel}
              className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-surface-container-low border-b border-outline-variant flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="material-symbols-outlined text-primary text-title-md" aria-hidden="true">
                    schedule
                  </span>
                  <h3 className="font-mono text-title-md font-semibold text-on-surface tabular-nums">
                    Слот {slotLabel}
                  </h3>
                </div>
                <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  Назначено в слоте:{' '}
                  {
                    scopedAssignments.filter(
                      (a) => a.slot === slotLabel && !a.isUnfilledSlot
                    ).length
                  }
                </span>
              </div>

              <div className="divide-y divide-outline-variant/80">
                {visiblePanels.map((panel) => {
                  const items = scopedAssignments.filter(
                    (a) => a.slot === slotLabel && a.panel === panel
                  );
                  if (items.length === 0) return null;
                  const requiredPerPanel = items.length;
                  const filledItems = items.filter((a) => !a.isUnfilledSlot);
                  const unfilledItems = items.filter((a) => a.isUnfilledSlot);

                  return (
                    <div key={`${slotLabel}-${panel}`} className="p-5 flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="font-title text-title-md text-on-surface">{panel}</span>
                          <span
                            className={`px-2 py-0.5 rounded-sm font-label text-label-sm tabular-nums ${
                              filledItems.length >= requiredPerPanel
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {filledItems.length} / {requiredPerPanel} судей
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => setAssignModalTarget({ panel, slot: slotLabel })}
                          className="px-3 py-1.5 rounded border border-outline-variant hover:border-primary text-primary font-label text-label-md inline-flex items-center gap-1.5 transition-colors duration-state-change"
                        >
                          <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                            person_add
                          </span>
                          <span>Назначить судью</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {filledItems.map((judge) => (
                          <div
                            key={judge.id}
                            className={`p-4 rounded border flex flex-col justify-between gap-3 ${
                              judge.conflictTone === 'warning' ||
                              judge.confirmationStatus === 'Отказ'
                                ? 'border-warning/60 bg-warning-container/20'
                                : 'border-outline-variant bg-surface-container-low/40'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-label text-label-lg text-on-surface">
                                    {judge.name}
                                  </span>
                                  {judge.manuallyAssigned && <span className="rounded bg-lavender px-2 py-0.5 text-label-sm text-primary">Назначен вручную</span>}
                                  {judge.isAiRecommended && (
                                    <span className="px-2 py-0.5 rounded-sm bg-lavender text-on-lavender font-label text-label-sm">
                                      Черновик ИИ
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 font-body text-body-sm text-on-surface-variant">
                                  {judge.meta}
                                </div>
                              </div>

                              <span
                                className={`px-2 py-0.5 rounded-sm font-label text-label-sm shrink-0 ${
                                  judge.confirmationStatus === 'Подтверждено'
                                    ? 'bg-success-container text-on-success-container'
                                    : judge.confirmationStatus === 'Отказ'
                                      ? 'bg-error-container text-on-error-container'
                                      : 'bg-surface-container text-on-surface-variant'
                                }`}
                              >
                                {judge.confirmationStatus}
                              </span>
                            </div>

                            {judge.conflictTone === 'warning' && (
                              <div className="text-body-sm font-body text-on-warning-container flex items-center gap-1.5">
                                <span
                                  className="material-symbols-outlined text-body-md text-warning shrink-0"
                                  aria-hidden="true"
                                >
                                  warning
                                </span>
                                <span>{judge.conflictLabel}</span>
                              </div>
                            )}

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-outline-variant/60">
                              <span className="font-body text-label-sm text-on-surface-variant">
                                Статус: {judge.assignmentStatus}
                              </span>
                              <button
                                type="button"
                                onClick={() => openJudgeDetails(judge.id)}
                                className="font-label text-label-md text-primary hover:underline"
                              >
                                Изменить / Заменить
                              </button>
                            </div>
                          </div>
                        ))}

                        {unfilledItems.map((emptySeat) => (
                          <div
                            key={emptySeat.id}
                            className="p-4 rounded border border-dashed border-error/60 bg-error-container/20 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="font-label text-label-lg text-error">
                                Вакантная позиция (не заполнено)
                              </div>
                              <div className="mt-0.5 font-body text-body-sm text-on-surface-variant">
                                Требуется назначить судью в коллегию «{panel}»
                              </div>
                            </div>
                            <div className="flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setAssignModalTarget({
                                    assignmentId: emptySeat.id,
                                    panel,
                                    slot: slotLabel,
                                  })
                                }
                                className="px-3 py-1.5 rounded bg-primary hover:bg-primary-container text-on-primary font-label text-label-md transition-colors duration-state-change"
                              >
                                Назначить судью
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>

      {assignModalTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/45 p-4"
          onClick={() => setAssignModalTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-surface-container-lowest border border-outline-variant rounded-md shadow-xl overflow-hidden flex flex-col max-h-[85vh]"
          >
            <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
              <div>
                <h2 id="assign-modal-title" className="font-title text-title-lg text-on-surface">
                  Назначить судью
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {assignModalTarget.panel} • Слот {assignModalTarget.slot}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignModalTarget(null)}
                aria-label="Закрыть окно"
                className="p-1.5 rounded text-on-surface-variant hover:bg-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex flex-col gap-3">
              {scopedCandidates.length === 0 ? (
                <p className="font-body text-body-md text-on-surface-variant">
                  Для этого соревнования нет свободных кандидатов в резерве.
                </p>
              ) : (
                scopedCandidates.map((cand) => {
                  const fitsSlot = cand.availableSlots.includes(assignModalTarget.slot);
                  return (
                    <div
                      key={cand.id}
                      className="p-4 rounded border border-outline-variant bg-surface-container-low/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-label text-label-lg text-on-surface">
                            {cand.name}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-sm font-label text-label-sm ${
                              fitsSlot
                                ? 'bg-success-container text-on-success-container'
                                : 'bg-warning-container text-on-warning-container'
                            }`}
                          >
                            {fitsSlot ? 'Доступен в этом слоте' : 'Вне выбранного слота'}
                          </span>
                        </div>
                        <p className="mt-1 font-body text-body-sm text-on-surface-variant">
                          {cand.detailLine}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (assignModalTarget.assignmentId) {
                            assignCandidateToAssignment(assignModalTarget.assignmentId, cand.id);
                          } else {
                            assignCandidateToPanelSlot(
                              currentComp.id,
                              assignModalTarget.panel,
                              assignModalTarget.slot,
                              cand.id
                            );
                          }
                          setAssignModalTarget(null);
                        }}
                        className="px-3.5 py-2 rounded bg-primary hover:bg-primary-container text-on-primary font-label text-label-md shrink-0 transition-colors duration-state-change"
                      >
                        Назначить
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </OrganizerShell>
  );
}
