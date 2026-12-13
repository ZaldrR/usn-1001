import { ParticipantShell } from '../components/ParticipantShell';
import { useApp } from '../context/AppContext';

export function MyApplicationsScreen() {
  const { participantApplications, navigate, openApplicationDetail } = useApp();

  return (
    <ParticipantShell activeNav="my-applications">
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10 flex flex-col gap-8">
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <h1 className="font-headline text-headline-lg text-on-surface">Мои заявки</h1>
            <p className="font-body text-body-md text-on-surface-variant text-pretty">
              Все ваши отправленные заявки на участие в соревнованиях USN. Нажмите на заявку,
              чтобы открыть детали или подтвердить назначенное расписание судьи.
            </p>
          </div>
          {participantApplications.length > 0 && (
            <button
              type="button"
              onClick={() => navigate('competitions')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors duration-state-change self-start md:self-auto whitespace-nowrap shrink-0"
            >
              <span className="font-label text-label-lg">Посмотреть соревнования</span>
            </button>
          )}
        </section>

        {/* Empty State vs Submitted Applications List */}
        {participantApplications.length === 0 ? (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-10 md:p-12 text-center flex flex-col items-center gap-5">
            <div className="w-14 h-14 rounded-full bg-lavender text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-headline-lg" aria-hidden="true">
                assignment
              </span>
            </div>
            <div className="flex flex-col gap-1.5 max-w-md">
              <h2 className="font-headline text-headline-md text-on-surface">
                У вас пока нет заявок
              </h2>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                Выберите соревнование в каталоге, чтобы зарегистрироваться в роли игрока,
                секунданта, судьи или зрителя.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('competitions')}
              className="px-6 py-3 rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg transition-colors duration-state-change"
            >
              Посмотреть соревнования
            </button>
          </section>
        ) : (
          <section className="flex flex-col gap-4">
            {participantApplications.map((app) => (
              <article
                key={app.id}
                onClick={() => openApplicationDetail(app.id)}
                className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:border-primary transition-colors duration-state-change cursor-pointer"
              >
                <div className="flex flex-col gap-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {app.status === 'На рассмотрении' && (
                      <span className="inline-flex items-center px-3 py-1 rounded-full bg-lavender text-on-lavender font-label text-label-md">
                        На рассмотрении
                      </span>
                    )}
                    {app.status === 'Принята' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container font-label text-label-md">
                        <span className="w-1.5 h-1.5 rounded-full bg-success" aria-hidden="true" />
                        Принята
                      </span>
                    )}
                    {app.status === 'Отклонена' && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-error-container text-on-error-container font-label text-label-md">
                        <span className="w-1.5 h-1.5 rounded-full bg-error" aria-hidden="true" />
                        Отклонена
                      </span>
                    )}

                    {app.status === 'Отменена' && <span className="rounded-full bg-surface-container px-3 py-1 font-label text-label-md">Отменена</span>}
                    <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                      Роль: <strong className="text-on-surface">{app.role}</strong> · Подана{' '}
                      {app.submittedAt}
                    </span>
                  </div>

                  <h2 className="font-title text-title-lg text-on-surface">
                    {app.competitionTitle}
                  </h2>

                  {app.judgeSchedule && (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Расписание судьи:{' '}
                      <strong className="text-on-surface">
                        {app.judgeSchedule.confirmationStatus}
                      </strong>{' '}
                      · {app.judgeSchedule.assignedTime}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openApplicationDetail(app.id);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors duration-state-change whitespace-nowrap"
                  >
                    <span className="font-label text-label-lg">Открыть заявку</span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
      </main>
    </ParticipantShell>
  );
}
