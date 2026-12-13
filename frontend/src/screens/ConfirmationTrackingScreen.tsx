import { useState } from 'react';
import { OrganizerShell } from '../components/OrganizerShell';
import { useApp } from '../context/AppContext';

export function ConfirmationTrackingScreen() {
  const {
    competitions,
    selectedOrganizerCompId,
    judgeAssignments,
    sendIndividualReminder,
    sendBulkReminders,
    openJudgeDetails,
  } = useApp();

  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const currentComp =
    competitions.find((c) => c.id === selectedOrganizerCompId) ?? competitions[0];

  const assignedJudges = judgeAssignments.filter(
    (j) => j.competitionId === currentComp.id && !j.isUnfilledSlot && j.offered
  );

  const pendingJudges = assignedJudges.filter(
    (j) => j.confirmationStatus === 'Ожидает подтверждения'
  );
  const confirmedJudges = assignedJudges.filter(
    (j) => j.confirmationStatus === 'Подтверждено'
  );
  const declinedJudges = assignedJudges.filter((j) => j.confirmationStatus === 'Отказ');

  const getStatusBadge = (status: string) => {
    if (status === 'Подтверждено') {
      return 'bg-success-container text-on-success-container';
    }
    if (status === 'Отказ') {
      return 'bg-error-container text-on-error-container';
    }
    return 'bg-warning-container text-on-warning-container';
  };

  return (
    <OrganizerShell
      activeNav="confirmations"
      pageTitle="Подтверждения"
      headerRight={
        <button
          type="button"
          disabled={pendingJudges.length === 0}
          onClick={() => setConfirmBulkOpen(true)}
          className="h-10 px-4 rounded bg-primary hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed text-on-primary font-label text-label-lg inline-flex items-center gap-2 transition-colors duration-state-change"
        >
          <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
            notifications_active
          </span>
          <span>Напомнить всем ({pendingJudges.length})</span>
        </button>
      }
    >
      <div className="flex flex-col gap-6">
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface-variant">
              Ожидает подтверждения
            </span>
            <span className="font-display text-headline-lg text-warning tabular-nums">
              {pendingJudges.length}
            </span>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface-variant">
              Подтверждено
            </span>
            <span className="font-display text-headline-lg text-success tabular-nums">
              {confirmedJudges.length}
            </span>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-5 flex flex-col gap-1">
            <span className="font-label text-label-md text-on-surface-variant">Отказ</span>
            <span className="font-display text-headline-lg text-error tabular-nums">
              {declinedJudges.length}
            </span>
          </div>
        </section>

        <section className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
          {assignedJudges.length === 0 ? (
            <div className="p-10 text-center font-body text-body-md text-on-surface-variant">
              Для этого соревнования пока нет назначенных судей.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low/60 font-label text-label-md text-on-surface-variant">
                    <th className="py-3 px-4">Судья</th>
                    <th className="py-3 px-4">Назначенное время</th>
                    <th className="py-3 px-4">Судейская коллегия</th>
                    <th className="py-3 px-4">Статус</th>
                    <th className="py-3 px-4 text-right">Действие</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/70">
                  {assignedJudges.map((judge) => (
                    <tr key={judge.id} className="hover:bg-surface-container-low/40">
                      <td className="py-3.5 px-4">
                        <div className="font-label text-label-lg text-on-surface">
                          {judge.name}
                        </div>
                        <div className="font-body text-body-sm text-on-surface-variant">
                          {judge.meta}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-mono-md text-on-surface tabular-nums whitespace-nowrap">
                        {judge.slot}
                      </td>

                      <td className="py-3.5 px-4 font-body text-body-md text-on-surface">
                        {judge.panel}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`px-2.5 py-1 rounded-sm font-label text-label-md whitespace-nowrap ${getStatusBadge(
                              judge.confirmationStatus
                            )}`}
                          >
                            {judge.confirmationStatus}
                          </span>
                          {judge.reminderSentAt &&
                            judge.confirmationStatus === 'Ожидает подтверждения' && (
                              <span className="font-body text-label-sm text-on-surface-variant">
                                {judge.reminderSentAt}
                              </span>
                            )}
                          {judge.confirmationNote && (
                            <span className="font-body text-label-sm text-on-surface-variant">
                              {judge.confirmationNote}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {judge.confirmationStatus === 'Ожидает подтверждения' ? (
                          <button
                            type="button"
                            onClick={() => sendIndividualReminder(judge.id)}
                            className="px-3.5 py-1.5 rounded border border-primary text-primary hover:bg-lavender/50 font-label text-label-md transition-colors duration-state-change"
                          >
                            Напомнить
                          </button>
                        ) : judge.confirmationStatus === 'Отказ' ? (
                          <button
                            type="button"
                            onClick={() => openJudgeDetails(judge.id)}
                            className="px-3.5 py-1.5 rounded border border-error/40 text-error hover:bg-error-container/50 font-label text-label-md transition-colors duration-state-change"
                          >
                            Подобрать замену
                          </button>
                        ) : (
                          <span className="font-body text-body-sm text-on-surface-variant">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {confirmBulkOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/45 p-4"
          onClick={() => setConfirmBulkOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bulk-reminder-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-md shadow-xl p-6 flex flex-col gap-4"
          >
            <h2 id="bulk-reminder-title" className="font-title text-title-lg text-on-surface">
              Массовое напоминание
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Отправить напоминание судьям, которые ещё не подтвердили расписание?
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">
              Получателей со статусом «Ожидает подтверждения»:{' '}
              <strong className="text-on-surface tabular-nums">{pendingJudges.length}</strong>.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmBulkOpen(false)}
                className="h-10 px-4 rounded border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  sendBulkReminders(currentComp.id);
                  setConfirmBulkOpen(false);
                }}
                className="h-10 px-4 rounded bg-primary hover:bg-primary-container text-on-primary font-label text-label-lg transition-colors duration-state-change"
              >
                Отправить напоминание
              </button>
            </div>
          </div>
        </div>
      )}
    </OrganizerShell>
  );
}
