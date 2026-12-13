import { BrandLogoIcon } from '../components/BrandLogoIcon';
import { useApp } from '../context/AppContext';

export function OrganizerCompetitionsScreen() {
  const {
    competitions,
    organizerName,
    organizerApplications,
    judgeAssignments,
    openOrganizerCompetition,
    logout,
  } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <header className="sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <BrandLogoIcon size="sm" />
            <div className="flex items-center gap-2">
              <span className="font-title text-title-md text-on-surface whitespace-nowrap">
                USN • Организатор
              </span>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded-sm bg-lavender text-on-lavender font-label text-label-sm">
                Управление турнирами
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-indigo-deep text-on-primary flex items-center justify-center font-label text-label-md shrink-0">
                {organizerName.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
              </div>
              <div className="hidden sm:flex flex-col text-left">
                <span className="font-label text-label-md text-on-surface leading-tight">
                  {organizerName}
                </span>
                <span className="font-body text-label-sm text-on-surface-variant leading-tight">
                  Организатор
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-label text-label-md transition-colors duration-state-change whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                logout
              </span>
              <span>Выйти</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-headline-lg text-on-surface">Соревнования</h1>
          <p className="font-body text-body-lg text-on-surface-variant max-w-2xl">
            Выберите соревнование для работы с заявками участников, судейскими слотами,
            распределением коллегий и отслеживанием подтверждений.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {competitions.map((comp) => {
            const scopedApps = organizerApplications.filter(
              (a) => a.competitionId === comp.id
            );
            const pendingCount = scopedApps.filter((a) => a.status === 'На рассмотрении').length;
            const acceptedCount = scopedApps.filter((a) => a.status === 'Принята').length;

            const scopedJudges = judgeAssignments.filter(
              (j) => j.competitionId === comp.id && !j.isUnfilledSlot
            );
            const confirmedJudges = scopedJudges.filter(
              (j) => j.confirmationStatus === 'Подтверждено'
            ).length;
            const declinedOrUnfilled = judgeAssignments.filter(
              (j) =>
                j.competitionId === comp.id &&
                (j.isUnfilledSlot || j.confirmationStatus === 'Отказ')
            ).length;

            return (
              <article
                key={comp.id}
                onClick={() => openOrganizerCompetition(comp.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openOrganizerCompetition(comp.id);
                  }
                }}
                className="bg-surface-container-lowest border border-outline-variant rounded-md p-6 flex flex-col justify-between gap-5 hover:border-primary/60 hover:shadow-sm transition-all duration-state-change cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-1 rounded-sm bg-secondary-container text-on-secondary-container font-label text-label-md">
                      {comp.formatLabel}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-sm font-label text-label-md ${
                        comp.isOpen
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-surface-container text-on-surface-variant'
                      }`}
                    >
                      {comp.statusLabel}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-title text-title-lg text-on-surface">{comp.title}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-body text-body-sm text-on-surface-variant">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          calendar_today
                        </span>
                        <span className="tabular-nums">{comp.dates}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                          location_on
                        </span>
                        <span>{comp.location}</span>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 py-3 border-y border-outline-variant/80">
                  <div>
                    <div className="font-label text-label-sm text-on-surface-variant">
                      Всего заявок
                    </div>
                    <div className="mt-0.5 font-title text-title-lg text-on-surface tabular-nums">
                      {scopedApps.length}
                    </div>
                    <div className="font-body text-label-sm text-on-surface-variant tabular-nums">
                      Принято: {acceptedCount}
                    </div>
                  </div>

                  <div>
                    <div className="font-label text-label-sm text-on-surface-variant">
                      На проверке
                    </div>
                    <div
                      className={`mt-0.5 font-title text-title-lg tabular-nums ${
                        pendingCount > 0 ? 'text-warning' : 'text-on-surface'
                      }`}
                    >
                      {pendingCount}
                    </div>
                    <div className="font-body text-label-sm text-on-surface-variant">
                      {pendingCount > 0 ? 'Требуют решения' : 'Все проверены'}
                    </div>
                  </div>

                  <div>
                    <div className="font-label text-label-sm text-on-surface-variant">
                      Судьи
                    </div>
                    <div className="mt-0.5 font-title text-title-lg text-on-surface tabular-nums">
                      {confirmedJudges} / {scopedJudges.length}
                    </div>
                    <div
                      className={`font-body text-label-sm tabular-nums ${
                        declinedOrUnfilled > 0 ? 'text-error' : 'text-on-surface-variant'
                      }`}
                    >
                      {declinedOrUnfilled > 0
                        ? `Проблемных: ${declinedOrUnfilled}`
                        : 'Подтверждены'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="font-body text-body-sm text-on-surface-variant">
                    {comp.deadlineText}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary">
                    <span>Открыть соревнование</span>
                    <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                      arrow_forward
                    </span>
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
}
