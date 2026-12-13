import { ParticipantShell } from '../components/ParticipantShell';
import { useApp } from '../context/AppContext';

export function CompetitionDetailScreen() {
  const {
    competitions,
    selectedCompetitionId,
    participantApplications,
    navigate,
    startRegistration,
    openApplicationDetail,
  } = useApp();

  const comp =
    competitions.find((c) => c.id === selectedCompetitionId) ?? competitions[0];
  const existingApp = participantApplications.find(
    (a) => a.competitionId === comp.id
  );

  const canApply = comp.isOpen && (!existingApp ||
    (comp.roles.some(role => role.role === 'Секундант') && ['Игрок', 'Секундант'].includes(existingApp.role)));
  const getBadgeStyle = (tone: 'neutral' | 'secondary' | 'warning') => {
    if (tone === 'secondary') return 'bg-secondary-container text-on-secondary-container';
    if (tone === 'warning') return 'bg-warning-container text-on-warning-container';
    return 'bg-surface-container-low text-on-surface-variant';
  };

  return (
    <ParticipantShell activeNav="competitions">
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10 flex flex-col gap-8">
        {/* Back link & Hero Summary */}
        <div className="flex flex-col gap-4">
          <button
            type="button"
            onClick={() => navigate('competitions')}
            className="inline-flex items-center gap-1.5 text-primary hover:underline self-start"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span className="font-label text-label-lg">Все соревнования</span>
          </button>

          <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 md:p-8 flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-label text-label-md text-secondary">
                  Формат: {comp.formatLabel}
                </span>
                <span aria-hidden="true" className="text-outline">
                  ·
                </span>
                {comp.isOpen ? (
                  <span className="font-label text-label-md text-success">
                    {comp.statusLabel}
                  </span>
                ) : (
                  <span className="font-label text-label-md text-on-surface-variant">
                    {comp.statusLabel}
                  </span>
                )}
              </div>

              {canApply && (
                <button
                  type="button"
                  onClick={() => startRegistration(comp.id)}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change whitespace-nowrap shrink-0"
                >
                  <span className="font-label text-label-lg">Подать заявку на участие</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    arrow_forward
                  </span>
                </button>
              )}
            </div>

            <div className="flex flex-col gap-3 max-w-3xl">
              <h1 className="font-headline text-headline-lg text-on-surface text-balance">
                {comp.title}
              </h1>
              <p className="font-body text-body-lg text-on-surface-variant text-pretty">
                {comp.fullDescription}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-outline-variant">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Даты проведения
                </span>
                <span className="font-title text-title-md text-on-surface tabular-nums">
                  {comp.dates}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Время поединков
                </span>
                <span className="font-mono text-title-md text-on-surface tabular-nums">
                  {comp.timeRange}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Место проведения
                </span>
                <span className="font-title text-title-md text-on-surface">{comp.location}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-md text-on-surface-variant">
                  Дедлайн подачи заявок
                </span>
                <span className="font-title text-title-md text-primary tabular-nums">
                  {comp.deadlineShort}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Already Registered Status Banner */}
        {existingApp && (
          <section
            className={`border border-outline-variant rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              existingApp.status === 'Принята'
                ? 'bg-success-container text-on-success-container'
                : existingApp.status === 'Отклонена'
                  ? 'bg-error-container text-on-error-container'
                  : 'bg-lavender text-on-lavender'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <span className="material-symbols-outlined text-headline-md mt-0.5 shrink-0" aria-hidden="true">
                {existingApp.status === 'Отклонена' ? 'info' : 'check_circle'}
              </span>
              <div className="flex flex-col gap-1">
                <h2 className="font-title text-title-lg">
                  {existingApp.status === 'Отклонена'
                    ? 'Ваша заявка на этот турнир отклонена'
                    : 'Вы зарегистрированы на это соревнование'}
                </h2>
                <p className="font-body text-body-md">
                  Выбранная роль: <strong>{existingApp.role}</strong> · Дата подачи:{' '}
                  <span className="tabular-nums">{existingApp.submittedAt}</span> · Текущий статус:{' '}
                  <strong>{existingApp.status}</strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openApplicationDetail(existingApp.id)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-surface-container-lowest border border-outline-variant text-on-surface hover:bg-surface-container-low font-label text-label-lg whitespace-nowrap shrink-0"
            >
              <span>Перейти к моей заявке</span>
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </section>
        )}

        {/* Closed Banner when not registered */}
        {!existingApp && !comp.isOpen && (
          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-6 flex items-center gap-3.5">
            <span className="material-symbols-outlined text-on-surface-variant text-headline-md shrink-0">
              lock
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="font-title text-title-md text-on-surface">
                Приём заявок на этот турнир завершён
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Регистрация закрыта, формирование составов и судейских коллегий завершено.
              </p>
            </div>
          </section>
        )}

        {/* Available Roles Information (only when open) */}
        {comp.roles.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div className="flex flex-col gap-1">
                <h2 className="font-headline text-headline-md text-on-surface">
                  Доступные роли на турнире
                </h2>
                <p className="font-body text-body-md text-on-surface-variant">
                  Выберите роль на первом шаге регистрации.
                </p>
              </div>
              {canApply && (
                <button
                  type="button"
                  onClick={() => startRegistration(comp.id)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change whitespace-nowrap self-start sm:self-auto"
                >
                  <span className="font-label text-label-lg">Начать регистрацию</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              {comp.roles.map((roleOpt) => (
                <article
                  key={roleOpt.id}
                  className="bg-surface-container-lowest border border-outline-variant rounded-lg p-6 flex flex-col gap-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-md bg-lavender text-primary flex items-center justify-center shrink-0">
                      <span className="material-symbols-outlined" aria-hidden="true">
                        {roleOpt.icon}
                      </span>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full font-label text-label-md tabular-nums ${getBadgeStyle(
                        roleOpt.badgeTone
                      )}`}
                    >
                      {roleOpt.badgeText}
                    </span>
                  </div>
                  <h3 className="font-title text-title-lg text-on-surface">{roleOpt.role}</h3>
                  <p className="font-body text-body-md text-on-surface-variant text-pretty">
                    {roleOpt.description}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </ParticipantShell>
  );
}
