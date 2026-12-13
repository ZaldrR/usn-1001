import { useState } from 'react';
import { ParticipantShell } from '../components/ParticipantShell';
import { useApp } from '../context/AppContext';

export function ApplicationDetailScreen() {
  const {
    participantApplications,
    selectedApplicationId,
    competitions,
    navigate,
    withdrawParticipantApplication,
    respondToJudgeSchedule,
    startRegistration,
  } = useApp();

  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  const app =
    participantApplications.find((a) => a.id === selectedApplicationId) ??
    participantApplications[0];

  if (!app) {
    return (
      <ParticipantShell activeNav="my-applications">
        <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col items-center gap-4 text-center">
          <h1 className="font-headline text-headline-md text-on-surface">Заявка не найдена</h1>
          <button
            type="button"
            onClick={() => navigate('my-applications')}
            className="px-5 py-2.5 rounded bg-primary-container text-on-primary-container font-label text-label-lg"
          >
            Вернуться к моим заявкам
          </button>
        </main>
      </ParticipantShell>
    );
  }

  const comp = competitions.find((c) => c.id === app.competitionId);

  return (
    <ParticipantShell activeNav="my-applications">
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10 flex flex-col gap-8">
        {/* Breadcrumb */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-body-sm text-on-surface-variant">
            <button
              type="button"
              onClick={() => navigate('my-applications')}
              className="text-primary hover:underline font-label text-label-md"
            >
              Мои заявки
            </button>
            <span aria-hidden="true">→</span>
            <span className="truncate">{app.competitionShortTitle}</span>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline text-headline-lg text-on-surface text-balance">
                {app.competitionTitle}
              </h1>
              <p className="font-body text-body-md text-on-surface-variant tabular-nums">
                Роль: {app.role} · Подана {app.submittedAt}
                {comp ? ` · ${comp.dates}` : ''}
              </p>
            </div>

            {app.status === 'На рассмотрении' && (
              <span className="inline-flex items-center px-3.5 py-1.5 rounded-full bg-lavender text-on-lavender font-label text-label-md self-start md:self-auto shrink-0">
                На рассмотрении
              </span>
            )}
            {app.status === 'Принята' && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-success-container text-on-success-container font-label text-label-md self-start md:self-auto shrink-0">
                <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                Принята
              </span>
            )}
            {app.status === 'Отклонена' && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-error-container text-on-error-container font-label text-label-md self-start md:self-auto shrink-0">
                <span className="w-2 h-2 rounded-full bg-error" aria-hidden="true" />
                Отклонена
              </span>
            )}
          </div>
        </div>

        {/* Judge Assigned Schedule (ONLY inside a specific judge application, strictly minimal & private) */}
        {(app.judgeSchedules ?? []).map(assignment => (
          <section key={assignment.key} className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-outline-variant">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-primary">
                  Назначенное расписание судейства
                </span>
                <h2 className="font-headline text-headline-md text-on-surface">
                  {app.competitionTitle}
                </h2>
              </div>

              {assignment.confirmationStatus === 'Ожидает подтверждения' && (
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-md self-start sm:self-auto shrink-0">
                  <span className="w-2 h-2 rounded-full bg-warning" aria-hidden="true" />
                  Ожидает подтверждения
                </span>
              )}
              {assignment.confirmationStatus === 'Подтверждено' && (
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-success-container text-on-success-container font-label text-label-md self-start sm:self-auto shrink-0">
                  <span className="w-2 h-2 rounded-full bg-success" aria-hidden="true" />
                  Подтверждено
                </span>
              )}
              {assignment.confirmationStatus === 'Отказ' && (
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-error-container text-on-error-container font-label text-label-md self-start sm:self-auto shrink-0">
                  <span className="w-2 h-2 rounded-full bg-error" aria-hidden="true" />
                  Отказ от участия
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-lg bg-surface-container-low flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Назначенное время
                </span>
                <span className="font-mono text-title-md text-on-surface tabular-nums">
                  {assignment.assignedTime}
                </span>
              </div>

              <div className="p-4 rounded-lg bg-surface-container-low flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Судейская коллегия
                </span>
                <span className="font-title text-title-md text-on-surface">
                  {assignment.panel}
                </span>
              </div>

              {assignment.location && (
                <div className="p-4 rounded-lg bg-surface-container-low flex flex-col gap-1">
                  <span className="font-label text-label-md text-on-surface-variant">
                    Место проведения
                  </span>
                  <span className="font-body text-body-md text-on-surface">
                    {assignment.location}
                  </span>
                </div>
              )}
            </div>

            {assignment.confirmationStatus === 'Ожидает подтверждения' ? (
              <div className="bg-lavender border border-outline-variant rounded-lg p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="font-body text-body-md text-on-lavender text-pretty">
                  Подтвердите ваше участие в указанное время или сообщите, если не сможете судить.
                </p>
                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => respondToJudgeSchedule(app.id, 'Подтверждено', assignment.key)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg transition-colors duration-state-change whitespace-nowrap"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      check_circle
                    </span>
                    <span>Подтвердить участие</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => respondToJudgeSchedule(app.id, 'Отказ', assignment.key)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-error-container/40 font-label text-label-lg transition-colors duration-state-change whitespace-nowrap"
                  >
                    <span
                      className="material-symbols-outlined text-title-md text-error"
                      aria-hidden="true"
                    >
                      cancel
                    </span>
                    <span>Не могу участвовать</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
                <span className="font-body text-body-sm text-on-surface-variant">
                  {assignment.confirmationStatus === 'Подтверждено'
                    ? 'Вы подтвердили участие в судействе.'
                    : 'Вы отказались от участия в судействе.'}
                </span>
                {assignment.confirmationStatus === 'Подтверждено' ? (
                  <button
                    type="button"
                    onClick={() => respondToJudgeSchedule(app.id, 'Отказ', assignment.key)}
                    className="px-4 py-2 rounded border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-md"
                  >
                    Отменить подтверждение
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => respondToJudgeSchedule(app.id, 'Подтверждено', assignment.key)}
                    className="px-4 py-2 rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md"
                  >
                    Подтвердить участие
                  </button>
                )}
              </div>
            )}
          </section>
        ))}

        {/* Отправленная заявка */}
        <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-outline-variant">
            <h2 className="font-title text-title-lg text-on-surface">Данные заявки</h2>
            {app.status === 'На рассмотрении' && (
              <div className="flex items-center gap-2.5">
                {app.deadlineOpen && <button type="button"
                  onClick={() => startRegistration(app.competitionId, app.id)}
                  className="rounded border border-outline-variant px-4 py-2 font-label text-primary">Редактировать</button>}
                <button
                  type="button"
                  onClick={() => setConfirmWithdraw(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded border border-outline-variant text-error hover:bg-error-container/30 font-label text-label-md"
                >
                  <span>Отозвать заявку</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Участник</span>
              <span className="font-body text-body-md text-on-surface">
                {app.profileSnapshot.lastName} {app.profileSnapshot.firstName}{' '}
                {app.profileSnapshot.middleName}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Контакты</span>
              <span className="font-body text-body-md text-on-surface tabular-nums">
                {app.profileSnapshot.email} · {app.profileSnapshot.phone}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">Город и клуб</span>
              <span className="font-body text-body-md text-on-surface">
                {app.profileSnapshot.country}, {app.profileSnapshot.city} ·{' '}
                {app.profileSnapshot.club}
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-md text-on-surface-variant">
                Должность и компания
              </span>
              <span className="font-body text-body-md text-on-surface">
                {app.profileSnapshot.position} · {app.profileSnapshot.company}
              </span>
            </div>

            {app.role === 'Судья' && (
              <div className="flex flex-col gap-1 md:col-span-2">
                <span className="font-label text-label-md text-on-surface-variant">
                  Указанные при регистрации слоты
                </span>
                <span className="font-mono text-mono-md text-on-surface tabular-nums">
                  {app.slots.length > 0 ? app.slots.join(', ') : 'Слоты не выбраны'}
                </span>
              </div>
            )}

            {app.partnerName && (
              <div className="flex flex-col gap-1 md:col-span-2">
                <span className="font-label text-label-md text-on-surface-variant">Напарник</span>
                <span className="font-body text-body-md text-on-surface">{app.partnerName}</span>
              </div>
            )}

            {app.playerToSecond && (
              <div className="flex flex-col gap-1 md:col-span-2">
                <span className="font-label text-label-md text-on-surface-variant">
                  Игрок для секундирования
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {app.playerToSecond}
                </span>
              </div>
            )}

            {app.additionalInfo && (
              <div className="flex flex-col gap-1 md:col-span-2">
                <span className="font-label text-label-md text-on-surface-variant">
                  Дополнительная информация
                </span>
                <span className="font-body text-body-md text-on-surface">
                  {app.additionalInfo}
                </span>
              </div>
            )}

            {app.statusNote && (
              <div className="flex flex-col gap-1 md:col-span-2 pt-3 border-t border-outline-variant">
                <span className="font-label text-label-md text-on-surface-variant">
                  Комментарий по статусу
                </span>
                <span className="font-body text-body-md text-on-surface">{app.statusNote}</span>
              </div>
            )}
          </div>
        </section>
      </main>

      {confirmWithdraw && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-surface-container-lowest border border-outline-variant rounded-xl max-w-md w-full p-6 flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-on-surface">Отозвать заявку?</h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Заявка на «{app.competitionShortTitle}» будет удалена. При необходимости вы сможете
              подать новую до закрытия регистрации.
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmWithdraw(false)}
                className="px-4 py-2 rounded border border-outline-variant text-on-surface font-label text-label-md"
              >
                Отмена
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmWithdraw(false);
                  withdrawParticipantApplication(app.id);
                }}
                className="px-4 py-2 rounded bg-error text-on-error font-label text-label-md"
              >
                Отозвать
              </button>
            </div>
          </div>
        </div>
      )}
    </ParticipantShell>
  );
}
